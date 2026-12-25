import type {
  UnseenPart,
  DomContinuationSpec,
  DomStep,
  InvoiceMetadataEvidence,
  ReplayPhaseAttempt,
  ReplayTrace,
  VendorRecipe,
} from "../../../src/core/types";
import type {
  DomDocumentObservation,
  DomDocumentAction,
  DomDriver,
  DomDriverRunResult,
} from "../../../src/core/strategies/dom";
import {
  AuthExpired,
  AuthFailure,
  DocumentActionFailed,
  DocumentPermissionRequired,
  DomActionFailed,
  SelectorMiss,
  UnexpectedResponse,
} from "../../../src/core/errors";
import { readDocumentBytes } from "../../../src/core/document-size";
import { replayTraceWithPrefix as withReplayPrefix } from "../../../src/core/replay-trace";
import { exactPublicHttpsOriginPattern } from "../../../src/core/origin-policy";
import { PageFetcher } from "./page-fetch";
import { createRetrievalProof } from "../../../src/core/retrieval";
import {
  DOM_CONTINUATION_LABEL_PATTERN,
  normalizeDomContinuation,
  safeContinuationUrl,
} from "./dom-continuation";
import {
  DISCOVERY_DOM_POLICY,
  isSafeSemanticInvoiceSection,
} from "./discovery-dom-policy";
import { traceCommitTimeout, traceDocumentFailure, traceStep } from "./step-trace";
import { acquireForegroundTabVisibility, type ReleaseForegroundTab } from "./tab-visibility";
import {
  DocumentActionController,
  ReplayPhaseFailed,
  type SemanticDocumentActionReference,
  type SemanticResolutionResult,
} from "./document-action-controller";
export { parseDomAdvanceResult } from "./document-action-controller";

type DomRunErrorCode = "auth_expired" | "blocked_or_challenged" | "selector_miss" | "action_failed";
type DomPageRetrievalEvidence = { observedItems: number; resolvedItems: number; unresolvedItems: number };
type PageDomRunResult =
  | {
      ok: true;
      collected: Record<string, string[]>;
      documents?: DomDocumentObservation[];
      actions?: SemanticDocumentActionReference[];
      retrieval: DomPageRetrievalEvidence;
      replay?: ReplayTrace;
      timedOut?: boolean;
      actionCapReached?: boolean;
      /** Rows that may hold an invoice, left out because the evidence was not clear. */
      unclearRows?: boolean;
    }
  | { ok: false; code: DomRunErrorCode; error: string };
const INLINE_PDF_PREFIX = "data:application/pdf;base64,";
const MAX_INLINE_PDF_BYTES = 8 * 1024 * 1024;
const MAX_INLINE_PDF_TOTAL_BYTES = 24 * 1024 * 1024;
const INLINE_DOCUMENT_ORIGIN = "https://inline.ratatosk.invalid";
export function isSafeInvoiceSectionLabel(value: string): boolean {
  return isSafeSemanticInvoiceSection(value);
}

/**
 * Execute the closed DOM-step vocabulary in a real supplier tab.
 *
 * Discovered recipes and packaged recipes use the same action-free listing
 * vocabulary. Returned values are untrusted, bounded, and converted to
 * absolute HTTPS URLs before crossing the boundary.
 */
export class BrowserDomDriver implements DomDriver {
  private readonly allowedOrigins: ReadonlySet<string>;
  private readonly actionController: DocumentActionController;
  private readonly semanticActions = new Map<string, {
    pageUrl: string;
    actionId: string;
    tabId: number;
    continuationActions: number;
    documentSelector: string;
    allowScroll: boolean;
  }>();
  private readonly retainedSemanticTabs = new Map<number, {
    observer?: { dispose(tabId?: number): Promise<void> };
  }>();
  /** Run-namespaced owners keep earlier scope results available until each URL
   * is consumed, without sharing one run's byte/document budget with another. */
  private readonly inlineDocumentOwners = new Map<string, InlineDocumentStore>();
  private unsafeButton: DocumentActionFailed | undefined;
  private semanticResolutionChain = Promise.resolve();

  constructor(
    private readonly recipe: VendorRecipe,
    private readonly createInlineDocumentStore: () => InlineDocumentStore = () => new InlineDocumentStore(),
    onSemanticDocumentAction: () => void = () => undefined,
    onPageOwnedDownloadObservation: (attempted: boolean) => void = () => undefined,
    private readonly expiresAt?: number,
  ) {
    this.allowedOrigins = new Set(recipe.hosts.map((host) => new URL(host.slice(0, -2)).origin));
    this.actionController = new DocumentActionController(
      this.allowedOrigins,
      recipe.id,
      onSemanticDocumentAction,
      onPageOwnedDownloadObservation,
    );
  }

  async run(url: string, steps: DomStep[], continuation?: DomContinuationSpec): Promise<DomDriverRunResult> {
    const inlineDocuments = this.createInlineDocumentStore();
    const page = new URL(url);
    const usesSemanticActions = steps.some((step) => step.action === "extractSemanticDownloads");
    const policy = continuation ? normalizeDomContinuation(continuation) : undefined;
    const pageObserver = usesSemanticActions
      ? await this.actionController.registerPageObserver(page.origin)
      : undefined;
    let exactTab: { tabId: number; created: boolean } | undefined;
    let releaseForegroundTab: ReleaseForegroundTab = async () => undefined;
    const replayPrefix: ReplayPhaseAttempt[] = [];
    try {
      if (usesSemanticActions) {
        // Some browser applications defer or omit their billing UI when the
        // initial navigation happens in a background tab. Create a harmless
        // shell first, foreground it, and only then navigate to the supplier.
        // The document-start observer is already registered for that later
        // navigation.
        const shellStartedAt = Date.now();
        const shellDeadline = this.deadline(20_000);
        traceStep("tab_create");
        const shell = await withinRunDeadline(
          chrome.tabs.create({ url: "about:blank", active: false }),
          shellDeadline,
        );
        if (shell.id == null) throw new Error("could not open the supplier billing page");
        replayPrefix.push({ phase: "shell_create", result: "complete", durationMs: Date.now() - shellStartedAt });
        exactTab = { tabId: shell.id, created: true };
        traceStep("tab_foreground");
        releaseForegroundTab = await acquireForegroundTabVisibility(shell.id);

        // Navigation and action execution are independently bounded. Slow SPA
        // startup must not consume the semantic-control budget.
        const commitStartedAt = Date.now();
        const navigationDeadline = this.deadline(Math.max(20_000, policy?.timeoutMs ?? 0));
        traceStep("tab_navigate");
        await withinRunDeadline(
          chrome.tabs.update(shell.id, { url: page.toString(), active: true }),
          navigationDeadline,
        );
        // tabs.update can briefly return the completed about:blank document
        // even though the requested navigation has only just started. Require
        // the supplier document to commit before injecting any action code.
        traceStep("tab_commit");
        await waitForSupplierTabCommit(
          shell.id,
          page.toString(),
          remainingRunMs(navigationDeadline),
        );
        traceStep("tab_committed");
        replayPrefix.push({ phase: "supplier_commit", result: "complete", durationMs: Date.now() - commitStartedAt });
      } else {
        const navigationDeadline = this.deadline(Math.max(20_000, policy?.timeoutMs ?? 0));
        exactTab = await ensureExactTab(
          page,
          requiresDisposableDomTab(steps, continuation),
          navigationDeadline,
        );
      }
    } catch (error) {
      await releaseForegroundTab();
      await pageObserver?.dispose(exactTab?.tabId);
      if (exactTab?.created) await chrome.tabs.remove(exactTab.tabId).catch(() => undefined);
      throw error;
    }
    if (!exactTab) throw new Error("could not open the supplier billing page");
    const { tabId, created } = exactTab;
    const aggregate: Record<string, Set<string>> = {};
    const documentEvidence = new Map<string, InvoiceMetadataEvidence[]>();
    const semanticActions = new Map<string, DomDocumentAction>();
    const documentStep = steps.find((step) =>
      (step.action === "extractAll" && step.attr === "href") || step.action === "extractSemanticDownloads");
    const documentKey = documentStep?.action === "extractAll" || documentStep?.action === "extractSemanticDownloads"
      ? documentStep.as
      : undefined;
    if (documentKey) aggregate[documentKey] = new Set<string>();
    const documentSelector = documentStep?.action === "extractAll"
      ? documentStep.selector
      : 'a[href],a:not([href]),button,[role="button"],[role="menuitem"],input[type="button"],input[type="submit"],[data-href],[data-url]';
    const visited = new Set<string>([`${page.origin}${page.pathname}${page.search}`]);
    let pagesVisited = 0;
    let observedItems = 0;
    let resolvedItems = 0;
    let unresolvedItems = 0;
    let termination: "explicit_end" | "continuation_failed" | "repeated_state" | "action_cap" | "document_cap" | "time_cap" = "explicit_end";
    let unseen: UnseenPart[] | undefined;
    let unclearRows = false;
    let sizeAtEnd: number | undefined;
    let startedAt = Date.now();
    let runDeadline: number | null = null;
    let replay: ReplayTrace | undefined;
    try {
      startedAt = Date.now();
      runDeadline = policy ? this.deadline(policy.timeoutMs) : this.expiresAt ?? null;
      for (let action = 0; ; action += 1) {
        if (runDeadline !== null && Date.now() >= runDeadline) {
          termination = "time_cap";
          break;
        }
        pagesVisited += 1;
        let injection: chrome.scripting.InjectionResult<PageDomRunResult> | undefined;
        let result: PageDomRunResult;
        try {
          // Let the injected page return its completed structural proof before
          // the service-worker watchdog rejects the executeScript promise.
          const pageRunDeadline = runDeadline === null ? null : Math.max(Date.now(), runDeadline - 750);
          if (usesSemanticActions) {
            const semanticStep = steps.find((step) => step.action === "extractSemanticDownloads");
            if (!semanticStep || steps.some((step) => step.action !== "extractSemanticDownloads")) {
              throw new DomActionFailed("semantic enumeration cannot mix DOM step kinds", this.recipe.id);
            }
            traceStep("list_enumerate");
            const semantic = await this.actionController.enumerateOnTab(
              tabId,
              semanticStep.maxActions ?? 8,
              DISCOVERY_DOM_POLICY,
              pageRunDeadline,
            );
            result = {
              ok: true,
              collected: { [semanticStep.as]: semantic.directDocuments.map((document) => document.url) },
              documents: semantic.directDocuments,
              actions: semantic.actions,
              retrieval: {
                observedItems: semantic.observedItems,
                resolvedItems: semantic.resolvedItems,
                unresolvedItems: semantic.unresolvedItems,
              },
              replay: withReplayPrefix(semantic.replay, replayPrefix),
              ...(semantic.truncated ? { actionCapReached: true } : {}),
            };
          } else {
            traceStep("list_extract");
            [injection] = await withinRunDeadline(chrome.scripting.executeScript({
              target: { tabId },
              world: "ISOLATED",
              func: runDomStepsInPage,
              args: [steps, [...this.allowedOrigins], DISCOVERY_DOM_POLICY, pageRunDeadline, this.recipe.category === "discovered"],
            }), runDeadline);
            result = parseDomRunResult(injection?.result, this.allowedOrigins);
          }
        } catch (error) {
          if (error instanceof ReplayPhaseFailed) {
            throw new ReplayPhaseFailed(error.kind, withReplayPrefix(error.replay, replayPrefix));
          }
          if (error instanceof DomRunDeadlineExceeded) {
            termination = "time_cap";
            break;
          }
          if (error instanceof DocumentPermissionRequired) throw error;
          throw error;
        }
        if (!result.ok) throwDomRunError(result.code, this.recipe.id);
        if (result.replay) replay = result.replay;
        unclearRows ||= result.unclearRows === true;
        observedItems += result.retrieval.observedItems;
        resolvedItems += result.retrieval.resolvedItems;
        unresolvedItems += result.retrieval.unresolvedItems;
        const maximumDocuments = policy?.maxDocuments ?? 500;
        const materialized = await this.materializeInlineDocuments(inlineDocuments, result.collected, maximumDocuments);
        resolvedItems = Math.max(0, resolvedItems - materialized.rejected);
        unresolvedItems += materialized.rejected;
        mergeCollected(aggregate, materialized.collected, maximumDocuments);
        mergeDocumentObservations(documentEvidence, result.documents ?? [], maximumDocuments);
        if (usesSemanticActions && result.actions?.length) {
          const tab = await chrome.tabs.get(tabId);
          const actionPage = tab.url ? new URL(tab.url) : page;
          if (actionPage.origin !== page.origin) {
            throw new DomActionFailed("semantic action page left the approved origin", this.recipe.id);
          }
          for (const actionRef of result.actions) {
            // Load-more passes include the controls already seen above them.
            // The enumeration itself has already rejected identity collisions,
            // so the same stable action on a later pass is a duplicate, not an
            // ambiguity that should discard the remaining invoices.
            if (semanticActions.has(actionRef.vendorInvoiceId)) continue;
            const handle = crypto.randomUUID();
            this.semanticActions.set(handle, {
              pageUrl: page.toString(),
              actionId: actionRef.actionId,
              tabId,
              continuationActions: action,
              documentSelector,
              allowScroll: policy?.allowScroll ?? false,
            });
            semanticActions.set(actionRef.vendorInvoiceId, {
              vendorInvoiceId: actionRef.vendorInvoiceId,
              handle,
              evidence: actionRef.evidence,
            });
          }
        }
        if (result.timedOut) {
          termination = "time_cap";
          break;
        }
        if (result.actionCapReached) {
          termination = "action_cap";
          break;
        }

        if (!policy || !documentStep) break;
        if (sizeAtEnd !== undefined && collectedSize(aggregate) === sizeAtEnd) break;
        sizeAtEnd = undefined;
        if (action >= policy.maxActions) {
          termination = "action_cap";
          break;
        }
        if (Date.now() - startedAt >= policy.timeoutMs) {
          termination = "time_cap";
          break;
        }
        if (collectedSize(aggregate) >= policy.maxDocuments || inlineDocuments.exhausted) {
          termination = "document_cap";
          break;
        }

        try {
          traceStep("list_advance");
          const advance = await this.actionController.advanceOnTab(
            tabId,
            documentSelector,
            policy.allowScroll,
            DOM_CONTINUATION_LABEL_PATTERN,
            Math.max(0, Math.min(5_000, remainingRunMs(runDeadline))),
            runDeadline,
          );
          if (advance.kind === "exhausted") {
            unseen = advance.unseen;
            if (usesSemanticActions) break;
            // Rows can arrive between the reading and this answer, so read once more.
            sizeAtEnd = collectedSize(aggregate);
            continue;
          }
          if (advance.kind === "failed") {
            termination = "continuation_failed";
            break;
          }
          if (advance.kind === "navigate") {
            const next = safeContinuationUrl(advance.url, page.origin, page.pathname);
            if (!next || visited.has(next)) {
              termination = "repeated_state";
              break;
            }
            visited.add(next);
            const updated = await withinRunDeadline(chrome.tabs.update(tabId, { url: next, active: true }), runDeadline);
            if (updated?.status !== "complete") {
              await waitForTabComplete(tabId, Math.min(8_000, remainingRunMs(runDeadline)));
            }
          }
        } catch (error) {
          if (!(error instanceof DomRunDeadlineExceeded)) throw error;
          termination = "time_cap";
          break;
        }
      }
      return {
        collected: Object.fromEntries(Object.entries(aggregate).map(([key, values]) => [key, [...values]])),
        documents: [...documentEvidence].map(([url, evidence]) => ({ url, evidence })),
        actions: [...semanticActions.values()],
        retrieval: createRetrievalProof({
          termination,
          pagesVisited,
          observedItems,
          resolvedItems,
          unresolvedItems,
          unseen: unclearRows ? [...(unseen ?? []), "document"] : unseen,
        }),
        ...(replay ? { replay } : {}),
      };
    } finally {
      await releaseForegroundTab();
      if (created && usesSemanticActions && semanticActions.size > 0) {
        // Keep this one enumerated page alive until the engine has filtered
        // duplicates and resolved only the unseen invoices. Resolution can then
        // reuse the page instead of reopening the supplier once per document.
        this.retainedSemanticTabs.set(tabId, { observer: pageObserver });
      } else {
        await pageObserver?.dispose(tabId);
        if (created) await chrome.tabs.remove(tabId).catch(() => undefined);
      }
    }
  }

  async resolve(handle: string, signal?: AbortSignal): Promise<{ kind: "url"; url: string } | { kind: "bytes"; bytes: ArrayBuffer; contentType: string }> {
    const task = this.semanticResolutionChain.then(
      () => this.resolveSemanticAction(handle, signal),
      () => this.resolveSemanticAction(handle, signal),
    );
    this.semanticResolutionChain = task.then(() => undefined, () => undefined);
    return task;
  }

  private async resolveSemanticAction(handle: string, signal?: AbortSignal): Promise<{ kind: "url"; url: string } | { kind: "bytes"; bytes: ArrayBuffer; contentType: string }> {
    const action = this.semanticActions.get(handle);
    if (!action) throw new DomActionFailed("semantic document action is no longer available", this.recipe.id);
    this.semanticActions.delete(handle);
    if (this.unsafeButton) throw this.unsafeButton;
    if (this.retainedSemanticTabs.has(action.tabId)) {
      try {
        const tab = await chrome.tabs.get(action.tabId);
        if (tab.url && new URL(tab.url).origin === new URL(action.pageUrl).origin) {
          return this.materializeSemanticResolution(await this.actionController.resolveOnTab(
            action.tabId,
            action.actionId,
            DISCOVERY_DOM_POLICY,
            signal,
          ));
        }
      } catch (error) {
        if (error instanceof AuthExpired || error instanceof AuthFailure || error instanceof DocumentPermissionRequired) throw error;
        this.stopAfterUnsafeButton(error);
        traceDocumentFailure("document_retry", error);
        // A supplier may replace or navigate its retained page. The existing
        // bounded relocation path remains the safe fallback for that invoice.
      }
    }
    const resolved = await this.actionController.resolve(
      action.pageUrl,
      action.actionId,
      DISCOVERY_DOM_POLICY,
      signal,
      {
        continuationActions: action.continuationActions,
        documentSelector: action.documentSelector,
        allowScroll: action.allowScroll,
        labelPattern: DOM_CONTINUATION_LABEL_PATTERN,
      },
    ).catch((error: unknown) => {
      traceDocumentFailure("document_failed", error);
      this.stopAfterUnsafeButton(error);
      throw error;
    });
    return this.materializeSemanticResolution(resolved);
  }

  /** One button tried to change something. Press neither it again nor its like. */
  private stopAfterUnsafeButton(error: unknown): void {
    if (!(error instanceof DocumentActionFailed) || error.kind !== "document_action_side_effect") return;
    this.unsafeButton = error;
    throw error;
  }

  private async materializeSemanticResolution(resolved: SemanticResolutionResult): Promise<{ kind: "url"; url: string } | { kind: "bytes"; bytes: ArrayBuffer; contentType: string }> {
    if (resolved.kind === "url") return resolved;
    const materialized = await materializeInlinePdfDataUrl(resolved.dataUrl);
    if (!materialized) throw new DomActionFailed("semantic action returned an invalid document", this.recipe.id);
    return { kind: "bytes", bytes: materialized.bytes, contentType: "application/pdf" };
  }

  async dispose(): Promise<void> {
    this.semanticActions.clear();
    this.inlineDocumentOwners.clear();
    const retained = [...this.retainedSemanticTabs.entries()];
    this.retainedSemanticTabs.clear();
    await Promise.allSettled(retained.map(async ([tabId, value]) => {
      await value.observer?.dispose(tabId);
      await chrome.tabs.remove(tabId);
    }));
  }

  private deadline(maximumMs: number): number {
    return Math.min(Date.now() + maximumMs, this.expiresAt ?? Number.POSITIVE_INFINITY);
  }

  async download(url: string): Promise<{ bytes: ArrayBuffer; contentType: string }> {
    const owner = this.inlineDocumentOwners.get(url);
    const inline = owner?.take(url);
    if (inline) this.inlineDocumentOwners.delete(url);
    if (inline) return { bytes: inline.slice(0), contentType: "application/pdf" };
    const fetcher = new PageFetcher(this.recipe, { semanticActionDocuments: true });
    try {
      const response = await fetcher.fetch({ url }, {});
      if (!response.ok) {
        throw new UnexpectedResponse(
          response.status,
          "DOM document download failed",
          this.recipe.id,
          response.headers.get("content-type") ?? undefined,
        );
      }
      return {
        bytes: await readDocumentBytes(response, this.recipe.id),
        contentType: response.headers.get("content-type") ?? "",
      };
    } finally {
      await fetcher.dispose();
    }
  }

  private async materializeInlineDocuments(
    inlineDocuments: InlineDocumentStore,
    collected: Record<string, string[]>,
    maximumDocuments: number,
  ): Promise<{ collected: Record<string, string[]>; rejected: number }> {
    const materialized: Record<string, string[]> = {};
    let rejected = 0;
    for (const [key, values] of Object.entries(collected)) {
      const documents: string[] = [];
      for (const value of values) {
        if (!value.startsWith(INLINE_PDF_PREFIX)) {
          documents.push(value);
          continue;
        }
        const admitted = await inlineDocuments.add(value, maximumDocuments);
        if (admitted) {
          documents.push(admitted);
          this.inlineDocumentOwners.set(admitted, inlineDocuments);
        }
        else rejected += 1;
      }
      materialized[key] = documents;
    }
    return { collected: materialized, rejected };
  }
}

export function requiresDisposableDomTab(steps: readonly DomStep[], continuation: DomContinuationSpec | undefined): boolean {
  return continuation !== undefined || steps.some((step) => (
    step.action === "extractSemanticDownloads"
  ));
}

/** One bounded store per driver/vendor run. Per-page parsing still rejects an
 * oversized response; this store prevents continuation passes from accumulating
 * more retained PDF bytes than the service worker can safely hold. */
export class InlineDocumentStore {
  private readonly documents = new Map<string, ArrayBuffer>();
  private bytes = 0;
  private limitReached = false;

  constructor(
    private readonly maximumBytes = MAX_INLINE_PDF_TOTAL_BYTES,
    private readonly maximumDocuments = 500,
    private readonly namespace = crypto.randomUUID(),
  ) {}

  get retainedBytes(): number { return this.bytes; }
  get exhausted(): boolean { return this.limitReached; }

  get(url: string): ArrayBuffer | undefined {
    return this.documents.get(url)?.slice(0);
  }

  take(url: string): ArrayBuffer | undefined {
    const bytes = this.documents.get(url);
    if (!bytes) return undefined;
    this.documents.delete(url);
    this.bytes -= bytes.byteLength;
    return bytes.slice(0);
  }

  async add(value: string, runDocumentLimit = this.maximumDocuments): Promise<string | undefined> {
    const inline = await materializeInlinePdfDataUrl(value, this.namespace);
    if (!inline) return undefined;
    if (this.documents.has(inline.url)) return inline.url;
    const documentLimit = Math.max(0, Math.min(this.maximumDocuments, runDocumentLimit));
    if (
      this.documents.size >= documentLimit ||
      this.bytes + inline.bytes.byteLength > this.maximumBytes
    ) {
      this.limitReached = true;
      return undefined;
    }
    this.documents.set(inline.url, inline.bytes);
    this.bytes += inline.bytes.byteLength;
    return inline.url;
  }
}

export function parseDomRunResult(
  value: unknown,
  allowedOrigins: ReadonlySet<string>,
  allowActionDocumentOrigins = false,
): PageDomRunResult {
  const invalid = (): never => { throw new Error("supplier DOM result is invalid"); };
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
  const raw = value as Record<string, unknown>;
  if (raw.ok === false) {
    if (!["auth_expired", "blocked_or_challenged", "selector_miss", "action_failed"].includes(String(raw.code))) return invalid();
    return { ok: false, code: raw.code as DomRunErrorCode, error: "supplier page inspection failed" };
  }
  if (
    raw.ok !== true || !raw.collected || typeof raw.collected !== "object" || Array.isArray(raw.collected) ||
    !raw.retrieval || typeof raw.retrieval !== "object" || Array.isArray(raw.retrieval)
  ) return invalid();
  const rawRetrieval = raw.retrieval as Record<string, unknown>;
  if (
    !boundedDomCount(rawRetrieval.observedItems) || !boundedDomCount(rawRetrieval.resolvedItems) ||
    !boundedDomCount(rawRetrieval.unresolvedItems)
  ) return invalid();
  const entries = Object.entries(raw.collected as Record<string, unknown>);
  if (entries.length > 8) return invalid();
  const collected: Record<string, string[]> = {};
  const requiredOrigins = new Set<string>();
  let total = 0;
  let inlineBytes = 0;
  for (const [key, item] of entries) {
    if (!/^[A-Za-z_][A-Za-z0-9_-]{0,79}$/.test(key) || !Array.isArray(item) || item.length > 500) return invalid();
    const values: string[] = [];
    for (const candidate of item) {
      if (typeof candidate !== "string") return invalid();
      const inline = decodeInlinePdfDataUrl(candidate);
      if (inline) {
        inlineBytes += inline.byteLength;
        if (inlineBytes > MAX_INLINE_PDF_TOTAL_BYTES) return invalid();
        values.push(candidate);
        total++;
        if (total > 500) return invalid();
        continue;
      }
      if (candidate.length > 2_048) return invalid();
      let url: URL;
      try { url = new URL(candidate); } catch { return invalid(); }
      if (url.protocol !== "https:" || url.username || url.password) return invalid();
      if (!allowedOrigins.has(url.origin)) {
        if (!allowActionDocumentOrigins) return invalid();
        let origin: string;
        try { origin = exactPublicHttpsOriginPattern(url.origin); } catch { return invalid(); }
        requiredOrigins.add(origin);
        if (requiredOrigins.size > 4) return invalid();
        continue;
      }
      values.push(url.toString());
      total++;
      if (total > 500) return invalid();
    }
    collected[key] = [...new Set(values)];
  }
  const documents = parseDocumentObservations(raw.documents, collected, allowedOrigins);
  if (requiredOrigins.size) {
    throw new DocumentPermissionRequired("semantic_action", [...requiredOrigins]);
  }
  return {
    ok: true,
    collected,
    ...(documents.length ? { documents } : {}),
    ...(raw.timedOut === true ? { timedOut: true } : {}),
    ...(raw.unclearRows === true ? { unclearRows: true } : {}),
    retrieval: {
      observedItems: Number(rawRetrieval.observedItems),
      resolvedItems: Number(rawRetrieval.resolvedItems),
      unresolvedItems: Number(rawRetrieval.unresolvedItems),
    },
  };
}

function parseDocumentObservations(
  raw: unknown,
  collected: Record<string, string[]>,
  allowedOrigins: ReadonlySet<string>,
): DomDocumentObservation[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 500) throw new Error("supplier DOM result is invalid");
  const collectedUrls = new Set(Object.values(collected).flat());
  const result: DomDocumentObservation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("supplier DOM result is invalid");
    const observation = item as Record<string, unknown>;
    if (typeof observation.url !== "string" || !collectedUrls.has(observation.url)) continue;
    const inline = decodeInlinePdfDataUrl(observation.url);
    if (!inline) {
      let url: URL;
      try { url = new URL(observation.url); } catch { throw new Error("supplier DOM result is invalid"); }
      if (url.protocol !== "https:" || !allowedOrigins.has(url.origin)) continue;
    }
    if (!Array.isArray(observation.evidence) || observation.evidence.length > 8) {
      throw new Error("supplier DOM result is invalid");
    }
    const evidence = observation.evidence.map(parseMetadataEvidence);
    if (evidence.length) result.push({ url: observation.url, evidence });
  }
  return result;
}

function parseMetadataEvidence(raw: unknown): InvoiceMetadataEvidence {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("supplier DOM result is invalid");
  const value = raw as Record<string, unknown>;
  if (
    !["network", "embedded", "dom-row", "download-filename", "content-disposition", "document-url"].includes(String(value.source)) ||
    !["high", "medium", "low"].includes(String(value.confidence))
  ) throw new Error("supplier DOM result is invalid");
  const result: InvoiceMetadataEvidence = {
    source: value.source as InvoiceMetadataEvidence["source"],
    confidence: value.confidence as InvoiceMetadataEvidence["confidence"],
  };
  for (const field of ["invoiceNumber", "issuedAt", "total", "currency", "filename"] as const) {
    const candidate = value[field];
    if (candidate === undefined) continue;
    if (typeof candidate !== "string" || candidate.length > 240) throw new Error("supplier DOM result is invalid");
    result[field] = candidate;
  }
  return result;
}

function boundedDomCount(value: unknown): boolean {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 10_000;
}

/** Decode only a bounded, magic-checked PDF data URL produced by the semantic
 * action capture. Other data URLs remain invalid at the DOM trust boundary. */
export function decodeInlinePdfDataUrl(value: string): ArrayBuffer | undefined {
  if (!value.startsWith(INLINE_PDF_PREFIX)) return undefined;
  const encoded = value.slice(INLINE_PDF_PREFIX.length);
  if (!encoded || encoded.length > Math.ceil(MAX_INLINE_PDF_BYTES / 3) * 4 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    return undefined;
  }
  let binary: string;
  try { binary = atob(encoded); } catch { return undefined; }
  if (binary.length === 0 || binary.length > MAX_INLINE_PDF_BYTES || !binary.startsWith("%PDF")) return undefined;
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

export async function materializeInlinePdfDataUrl(
  value: string,
  namespace?: string,
): Promise<{ url: string; bytes: ArrayBuffer } | undefined> {
  const bytes = decodeInlinePdfDataUrl(value);
  if (!bytes) return undefined;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const id = [...digest.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const prefix = namespace ? `${encodeURIComponent(namespace)}/` : "";
  return { url: `${INLINE_DOCUMENT_ORIGIN}/${prefix}${id}.pdf`, bytes };
}
/** Self-contained function serialized into the supplier tab. */
export async function runDomStepsInPage(
  steps: DomStep[],
  allowedOrigins: string[],
  semanticPolicy: typeof DISCOVERY_DOM_POLICY,
  runDeadline: number | null,
  filterDiscoveredLinks = false,
): Promise<PageDomRunResult> {
  const collected: Record<string, string[]> = {};
  const documents: DomDocumentObservation[] = [];
  let observedItems = 0;
  let resolvedItems = 0;
  let unresolvedItems = 0;
  const documentNumberHeader = new RegExp(semanticPolicy.documentNumberPattern, "i");
  const invoiceDocumentContext = new RegExp(semanticPolicy.invoiceDocumentContextPattern, "i");
  const unrelatedDocument = new RegExp(semanticPolicy.unrelatedDocumentPattern, "i");
  const onlyAction = new RegExp(semanticPolicy.onlyActionPattern, "iu");
  // A document belongs to one invoice when its own row or card shows it: two of
  // number, date and amount, or one of them beside the word invoice. A heading
  // over the page says nothing about a guide or a price list on it.
  const signs = {
    date: new RegExp(semanticPolicy.datePattern, "giu"),
    amount: new RegExp(semanticPolicy.amountPattern, "giu"),
    number: new RegExp(semanticPolicy.numberPattern, "giu"),
  };
  const areaOf = (element: Element, others: Element[]): Element => {
    const row = element.closest(semanticPolicy.rowSelector);
    let area = row ?? element;
    for (let up = element.parentElement, depth = 0; !row && up && depth < 8 && !up.matches("body,main,form"); up = up.parentElement, depth += 1) {
      const box = up;
      if (others.some((other) => other !== element && !element.contains(other) && !other.contains(element) && box.contains(other))) break;
      if (Array.from(box.querySelectorAll(semanticPolicy.rowSelector)).some((each) => !each.contains(element))) break;
      area = box;
    }
    return area;
  };
  const textsIn = (area: Element): string[] => [...Array.from(area.querySelectorAll("*")).filter((each) => !each.children.length), area]
    .slice(0, 200).map((each) => each.textContent ?? "");
  const belongsToOneInvoice = (element: Element, label: string, others: Element[]): boolean => {
    const row = element.closest(semanticPolicy.rowSelector);
    const area = areaOf(element, others);
    let file = "";
    try { file = decodeURIComponent(new URL(element.getAttribute("href") ?? "", location.href).pathname.split("/").at(-1) ?? ""); } catch { /* no usable file name */ }
    const headers = Array.from(row?.closest(semanticPolicy.tableSelector)?.querySelectorAll('th,[role="columnheader"]') ?? [])
      .slice(0, 20).map((header) => header.textContent ?? "").join(" ");
    let rest = `${textsIn(area).join(" | ").slice(0, 4_000)} | ${label} | ${file}`;
    const named = invoiceDocumentContext.test(`${label} ${file} ${(area.textContent ?? "").slice(0, 1_000)} ${headers}`);
    let found = 0;
    for (const sign of [signs.date, signs.amount, signs.number]) {
      const without = rest.replace(sign, (match) => sign === signs.number && /^(?:19|20)\d\d$/.test(match) ? match : " | ");
      if (without !== rest) found += 1;
      rest = without;
    }
    return found >= 2 || (found === 1 && named);
  };
  // A link that does not say "download" needs more: its own row has to be about
  // an invoice by name and show a number or an amount. A date is not enough,
  // and a letter that only mentions an invoice is not one.
  const invoiceName = new RegExp(semanticPolicy.invoiceNamePattern, "iu");
  const otherDocument = new RegExp(semanticPolicy.otherDocumentPattern, "iu");
  /** The heading over a control's cell. A delivery note and an invoice in one row may differ by nothing else. */
  const columnOf = (element: Element): string => {
    const row = element.closest(semanticPolicy.rowSelector);
    const cells = Array.from(row?.children ?? []);
    const index = cells.findIndex((cell) => cell !== element && Array.from(cell.querySelectorAll("*")).includes(element));
    if (!row || index < 0) return "";
    const own = ["data-label", "data-title", "data-th"].map((name) => cells[index].getAttribute(name)).find(Boolean);
    if (own) return own.slice(0, 120);
    const headers = Array.from(row.closest(semanticPolicy.tableSelector)?.querySelectorAll('th,[role="columnheader"]') ?? []).slice(0, cells.length);
    return headers.length === cells.length ? (headers[index].textContent ?? "").slice(0, 120) : "";
  };
  let unclearRows = false;
  /** A row that shows a number or an amount and mentions an invoice, but not clearly as its own name. */
  const mayBeInvoiceRow = (area: Element): boolean => {
    const texts = textsIn(area);
    const text = texts.join(" | ").slice(0, 4_000);
    const rest = text.replace(signs.date, " | ");
    if (rest.search(signs.amount) < 0 && !Array.from(rest.matchAll(signs.number)).some(([match]) => !/^(?:19|20)\d\d$/.test(match))) return false;
    return texts.some((each) => invoiceName.test(each)) || (invoiceDocumentContext.test(text) && !otherDocument.test(text));
  };
  const actionWords = new RegExp(semanticPolicy.unsafeRowLinkPattern, "iu");
  const unsafeSegment = new RegExp(semanticPolicy.unsafeSegmentPattern, "i");
  /** The link's own words or its address ask to do something, not to show a document. */
  const actsOnInvoice = (element: Element, label: string, target: URL): boolean => {
    const icons = Array.from(element.querySelectorAll("[aria-label],[title],[alt]")).slice(0, 20)
      .flatMap((each) => ["aria-label", "title", "alt"].map((name) => each.getAttribute(name) ?? ""));
    if (actionWords.test([label, ...icons].join(" | "))) return true;
    let path: string;
    try { path = decodeURIComponent(target.pathname); } catch { return true; }
    // "payNow" is two words.
    return [path, ...Array.from(target.searchParams).flat()].some((part) => unsafeSegment.test(part.replace(/([a-z])([A-Z])/g, "$1-$2")));
  };
  const isInvoiceRowLink = (element: Element, label: string, target: URL, others: Element[]): boolean => {
    const address = target.toString().toLowerCase();
    if (target.origin !== location.origin || target.username || target.password ||
      (target.pathname === location.pathname && target.search === location.search) ||
      semanticPolicy.unsafeAddressWords.some((word) => address.includes(word)) ||
      element.closest(semanticPolicy.pageFrameSelector) || actsOnInvoice(element, label, target)) return false;
    const area = areaOf(element, others);
    const inRow = others.filter((other) => area.contains(other));
    const hrefs = new Set(inRow.map((other) => other.getAttribute("href")));
    if (hrefs.size > 1 && inRow.filter((other) => invoiceName.test(other.textContent ?? "")).some((other) => other !== element)) return false;
    if (hrefs.size > 1 && !invoiceName.test(element.textContent ?? "")) return false;
    const texts = textsIn(area);
    if (otherDocument.test(texts.join(" | "))) return false;
    const headers = Array.from(area.closest(semanticPolicy.tableSelector)?.querySelectorAll('th,[role="columnheader"]') ?? [])
      .slice(0, 20).map((header) => header.textContent ?? "");
    if (![...texts, ...headers].some((text) => text.split(/[|·•;,\n]/).some((piece) => invoiceName.test(piece)))) return false;
    const rest = texts.join(" | ").slice(0, 4_000).replace(signs.date, " | ");
    return rest.search(signs.amount) >= 0 || Array.from(rest.matchAll(signs.number)).some(([match]) => !/^(?:19|20)\d\d$/.test(match));
  };
  const result = (timedOut = false): PageDomRunResult => ({
    ok: true,
    collected,
    ...(documents.length ? { documents } : {}),
    retrieval: { observedItems, resolvedItems, unresolvedItems },
    ...(timedOut ? { timedOut: true } : {}),
    ...(unclearRows ? { unclearRows: true } : {}),
  });
  const waitFor = async (selector: string, timeoutMs: number): Promise<Element | null> => {
    const requestedDeadline = Date.now() + Math.min(10_000, Math.max(0, timeoutMs));
    const deadline = runDeadline === null ? requestedDeadline : Math.min(requestedDeadline, runDeadline);
    do {
      const found = document.querySelector(selector);
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 100));
    } while (Date.now() < deadline);
    return null;
  };

  try {
    for (const step of steps.slice(0, 20)) {
      if (runDeadline !== null && Date.now() >= runDeadline) return result(true);
      if (step.action === "waitFor") {
        if (!(await waitFor(step.selector, step.timeoutMs ?? 8_000))) {
          if (runDeadline !== null && Date.now() >= runDeadline) return result(true);
          if (looksLoggedOut()) return { ok: false, code: "auth_expired", error: "supplier session is logged out" };
          if (looksChallenged()) return { ok: false, code: "blocked_or_challenged", error: "supplier challenge blocked the invoice list" };
          return { ok: false, code: "selector_miss", error: "invoice elements did not appear" };
        }
      } else if (step.action === "extractAll") {
        const values = new Set<string>();
        const observed = new Set<string>();
        const headings = filterDiscoveredLinks
          ? Array.from(document.querySelectorAll("h1,h2,h3,caption")).slice(0, 12)
            .map((element) => element.textContent ?? "").join(" ").slice(0, 2_000)
          : "";
        const pageHasInvoiceContext = filterDiscoveredLinks && invoiceDocumentContext.test(`${document.title} ${headings}`);
        const labelOf = (element: Element): string => {
          const labelledBy = (element.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean).slice(0, 4)
            .map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
          return `${labelledBy} ${element.textContent ?? ""} ${element.getAttribute("aria-label") ?? ""} ${element.getAttribute("title") ?? ""}`.slice(0, 500);
        };
        // A row can hold the invoice and another file about it, such as a list
        // of calls. Its best label wins: one that names an invoice, then one
        // that only says "download", then any other.
        const rank = (element: Element): number => {
          const label = labelOf(element);
          return invoiceDocumentContext.test(label) ? 2 : onlyAction.test(label) ? 1 : 0;
        };
        const bestInRow = new Map<Element, number>();
        const elements = Array.from(document.querySelectorAll(step.selector)).slice(0, 500);
        const rowLinks = filterDiscoveredLinks && step.selector === semanticPolicy.rowLinkSelector;
        if (filterDiscoveredLinks && !rowLinks) for (const element of elements) {
          const row = element.closest(semanticPolicy.rowSelector);
          if (!row) continue;
          // A download button beside the link is the invoice too.
          const button = bestInRow.has(row) ? false : Array.from(row.querySelectorAll('button,[role="button"]')).slice(0, 20)
            .some((control) => onlyAction.test(labelOf(control)));
          bestInRow.set(row, Math.max(bestInRow.get(row) ?? 0, button ? 1 : 0, rank(element)));
        }
        const taken: Element[] = [];
        const refused: Element[] = [];
        for (const element of elements) {
          const raw = element.getAttribute(step.attr);
          if (!raw) continue;
          const row = filterDiscoveredLinks ? element.closest(semanticPolicy.rowSelector) : null;
          if (!rowLinks && row && rank(element) < bestInRow.get(row)!) continue;
          try {
            let absolute = new URL(raw, location.href);
            const hostedInvoice = absolute.pathname.match(/^\/i\/([^/]+)\/([^/]+)$/);
            if (rowLinks) {
              const known = isInvoiceRowLink(element, labelOf(element), absolute, elements);
              if (!element.closest(semanticPolicy.pageFrameSelector)) (known ? taken : refused).push(areaOf(element, elements));
              if (!known) continue;
            } else if (filterDiscoveredLinks && step.attr === "href") {
              const label = labelOf(element);
              const pathname = absolute.pathname;
              if (unrelatedDocument.test(`${pathname.split("/").at(-1) ?? ""} ${label}`) ||
                !((pageHasInvoiceContext && !element.closest(semanticPolicy.pageFrameSelector)) || invoiceDocumentContext.test(`${pathname} ${label}`) ||
                  (absolute.hostname === "invoice.stripe.com" && hostedInvoice))) continue;
              const file = pathname.split("/").at(-1)?.replace(/[-_.]+/g, " ") ?? "";
              const otherKind = otherDocument.test(`${label} | ${columnOf(element)} | ${file}`);
              if (otherKind && !element.closest(semanticPolicy.pageFrameSelector)) refused.push(areaOf(element, elements));
              if (otherKind || (!hostedInvoice && !belongsToOneInvoice(element, label, elements))) continue;
              taken.push(areaOf(element, elements));
            }
            observed.add(raw);
            if (absolute.hostname === "invoice.stripe.com" && hostedInvoice) {
              absolute = new URL(`https://pay.stripe.com/invoice/${hostedInvoice[1]}/${hostedInvoice[2]}/pdf${absolute.search}`);
            }
            if (absolute.protocol === "https:") {
              const documentUrl = absolute.toString();
              values.add(documentUrl);
              const evidence = metadataForElement(element);
              if (evidence.length) documents.push({ url: documentUrl, evidence });
            }
          } catch {
            // A matched but malformed link remains unresolved for completeness.
            observed.add(raw);
          }
        }
        unclearRows ||= refused.some((area) => !taken.some((other) => other === area || other.contains(area) || area.contains(other)) && mayBeInvoiceRow(area));
        observedItems += observed.size;
        resolvedItems += values.size;
        unresolvedItems += Math.max(0, observed.size - values.size);
        collected[step.as] = [...new Set([...(collected[step.as] ?? []), ...values])];
      } else {
        return { ok: false, code: "action_failed", error: "semantic document actions must be resolved transactionally" };
      }
    }
    return result(runDeadline !== null && Date.now() >= runDeadline);
  } catch {
    if (looksLoggedOut()) return { ok: false, code: "auth_expired", error: "supplier session is logged out" };
    if (looksChallenged()) return { ok: false, code: "blocked_or_challenged", error: "supplier challenge blocked invoice downloads" };
    return { ok: false, code: "action_failed", error: "supplier invoice action failed" };
  }

  function looksLoggedOut(): boolean {
    return Boolean(
      /(?:^|\/)(?:auth|login|log-in|signin|sign-in|sso)(?:\/|$)/i.test(location.pathname) ||
      document.querySelector('input[type="password"],input[autocomplete="current-password"]') ||
      document.querySelector('form[action*="login" i],form[action*="signin" i]'),
    );
  }

  function looksChallenged(): boolean {
    const candidates = Array.from(document.querySelectorAll(
      '[id*="challenge" i],[class*="challenge" i],iframe[src*="challenge" i],iframe[src*="captcha" i]',
    )).slice(0, 20);
    return candidates.some((candidate) => {
      const element = candidate as HTMLElement;
      const style = getComputedStyle(element);
      const bounds = element.getBoundingClientRect();
      return !element.hidden &&
        element.getAttribute("aria-hidden") !== "true" &&
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        style.visibility !== "collapse" &&
        Number(style.opacity) !== 0 &&
        bounds.width >= 2 &&
        bounds.height >= 2;
    });
  }

  function metadataForElement(element: Element): InvoiceMetadataEvidence[] {
    const row = element.closest(semanticPolicy.rowSelector);
    if (!row) return [];
    let table = row.closest(semanticPolicy.tableSelector);
    for (let root = row.parentElement, depth = 0; !table && root && depth < 5; depth += 1, root = root.parentElement) {
      if (root.querySelector(semanticPolicy.headerRowSelector)) table = root;
    }
    const cells = Array.from(row.querySelectorAll(semanticPolicy.cellSelector));
    if (!cells.length) return [];
    const headers: string[] = [];
    if (table) {
      for (const headerRow of Array.from(table.querySelectorAll(semanticPolicy.headerRowSelector)).slice(0, 5)) {
        const found = Array.from(headerRow.querySelectorAll(semanticPolicy.headerCellSelector));
        if (found.length >= cells.length) {
          for (let index = 0; index < cells.length; index += 1) {
            headers[index] = (found[index]?.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
          }
          break;
        }
      }
    }
    for (let index = 0; index < cells.length; index += 1) {
      headers[index] ||= (
        cells[index].getAttribute("aria-label") ||
        cells[index].getAttribute("data-label") ||
        cells[index].getAttribute("data-title") ||
        ""
      ).replace(/\s+/g, " ").trim().slice(0, 120);
    }
    const claim: InvoiceMetadataEvidence = { source: "dom-row", confidence: "high" };
    for (let index = 0; index < cells.length; index += 1) {
      const header = headers[index]?.toLowerCase() ?? "";
      if (!header) continue;
      const cell = cells[index];
      const text = (cell.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 240);
      if (!text) continue;
      if (
        !claim.invoiceNumber &&
        documentNumberHeader.test(header)
      ) {
        claim.invoiceNumber = text;
      } else if (
        !claim.issuedAt &&
        !/(?:due|paid|period|service|subscription|renew)/i.test(header) &&
        /(?:invoice|receipt|issue|issued|created)?\s*date/i.test(header)
      ) {
        claim.issuedAt = structuredDate(cell, text);
      } else if (!claim.total && /^(?:total|amount|gross|invoice amount|amount paid|paid)$/i.test(header)) {
        const parsed = displayedAmount(text);
        if (parsed) {
          claim.total = parsed.total;
          if (parsed.currency) claim.currency = parsed.currency;
        }
      } else if (!claim.currency && /^(?:currency|ccy)$/i.test(header)) {
        const code = text.match(/\b[A-Za-z]{3}\b/)?.[0];
        if (code) claim.currency = code.toUpperCase();
      }
    }
    return Object.keys(claim).length > 2 ? [claim] : [];
  }

  function structuredDate(cell: Element, text: string): string | undefined {
    const raw = cell.querySelector("time[datetime]")?.getAttribute("datetime") || text;
    const iso = raw.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (iso) return validCalendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    const dayFirst = raw.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/);
    if (dayFirst) {
      const first = Number(dayFirst[1]);
      const second = Number(dayFirst[2]);
      if (first > 12) return validCalendarDate(Number(dayFirst[3]), second, first);
      if (second > 12) return validCalendarDate(Number(dayFirst[3]), first, second);
      return undefined;
    }
    if (!/[A-Za-z]{3,}/.test(raw)) return undefined;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return undefined;
    return validCalendarDate(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
  }

  function validCalendarDate(year: number, month: number, day: number): string | undefined {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      year < 2000 || year > 2100 ||
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) return undefined;
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  function displayedAmount(text: string): { total: string; currency?: string } | undefined {
    const explicitCode = text.match(/\b[A-Za-z]{3}\b/)?.[0]?.toUpperCase();
    const symbolCurrency = text.includes("€") ? "EUR" : text.includes("£") ? "GBP" : undefined;
    const currency = explicitCode && /^[A-Z]{3}$/.test(explicitCode) ? explicitCode : symbolCurrency;
    let numeric = text
      .replace(/\b[A-Za-z]{3}\b/g, "")
      .replace(/[€£$¥]/g, "")
      .replace(/[\s\u00a0']/g, "")
      .trim();
    if (!/^-?[\d.,]+$/.test(numeric)) return undefined;
    const comma = numeric.lastIndexOf(",");
    const dot = numeric.lastIndexOf(".");
    if (comma >= 0 && dot >= 0) {
      const decimal = comma > dot ? "," : ".";
      const thousands = decimal === "," ? /\./g : /,/g;
      numeric = numeric.replace(thousands, "").replace(decimal, ".");
    } else if (comma >= 0 || dot >= 0) {
      const separator = comma >= 0 ? "," : ".";
      const pieces = numeric.split(separator);
      if (pieces.length > 2) {
        if (!pieces.slice(1).every((piece) => piece.length === 3)) return undefined;
        numeric = pieces.join("");
      } else {
        const decimals = pieces[1]?.length ?? 0;
        if (decimals === 1 || decimals === 2) numeric = `${pieces[0]}.${pieces[1]}`;
        else if (decimals === 3) return undefined;
      }
    }
    if (!/^-?\d{1,18}(?:\.\d{1,6})?$/.test(numeric)) return undefined;
    return { total: numeric, ...(currency ? { currency } : {}) };
  }

}


function mergeCollected(target: Record<string, Set<string>>, source: Record<string, string[]>, maximum: number): void {
  for (const [key, values] of Object.entries(source)) {
    const bucket = (target[key] ??= new Set<string>());
    for (const value of values) {
      if (bucket.size >= maximum) break;
      bucket.add(value);
    }
  }
}

function mergeDocumentObservations(
  target: Map<string, InvoiceMetadataEvidence[]>,
  source: readonly DomDocumentObservation[],
  maximum: number,
): void {
  for (const observation of source) {
    if (!target.has(observation.url) && target.size >= maximum) break;
    const combined = [...(target.get(observation.url) ?? []), ...observation.evidence];
    target.set(observation.url, combined.filter((item, index, all) =>
      index === all.findIndex((candidate) => JSON.stringify(candidate) === JSON.stringify(item))
    ).slice(0, 32));
  }
}

function collectedSize(collected: Record<string, Set<string>>): number {
  return Math.max(0, ...Object.values(collected).map((values) => values.size));
}

function throwDomRunError(code: DomRunErrorCode, vendorId: string): never {
  if (code === "auth_expired") throw new AuthExpired(vendorId);
  if (code === "blocked_or_challenged") throw new AuthFailure("blocked_or_challenged", vendorId);
  if (code === "action_failed") throw new DomActionFailed("invoice action did not produce a document", vendorId);
  throw new SelectorMiss("invoice elements did not appear", vendorId);
}

class DomRunDeadlineExceeded extends Error {}

function remainingRunMs(deadline: number | null): number {
  return deadline === null ? 20_000 : Math.max(0, deadline - Date.now());
}

function withinRunDeadline<T>(operation: Promise<T>, deadline: number | null): Promise<T> {
  if (deadline === null) return operation;
  const remaining = remainingRunMs(deadline);
  if (remaining <= 0) return Promise.reject(new DomRunDeadlineExceeded("DOM run deadline exceeded"));
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new DomRunDeadlineExceeded("DOM run deadline exceeded")), remaining);
    operation.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

async function ensureExactTab(
  target: URL,
  forceTemporary = false,
  runDeadline: number | null = null,
): Promise<{ tabId: number; created: boolean }> {
  const tabs = forceTemporary
    ? []
    : await withinRunDeadline(chrome.tabs.query({ url: `${target.origin}/*` }), runDeadline);
  const expected = `${target.origin}${target.pathname}${target.search}`;
  const existing = tabs.find((tab) => {
    if (tab.id == null || !tab.url) return false;
    try {
      const current = new URL(tab.url);
      return `${current.origin}${current.pathname}${current.search}` === expected;
    } catch {
      return false;
    }
  });
  if (existing?.id != null) {
    if (existing.status !== "complete") await waitForTabComplete(existing.id, remainingRunMs(runDeadline));
    return { tabId: existing.id, created: false };
  }

  const tab = await withinRunDeadline(chrome.tabs.create({ url: target.toString(), active: false }), runDeadline);
  if (tab.id == null) throw new Error("could not open the supplier billing page");
  try {
    await waitForTabComplete(tab.id, remainingRunMs(runDeadline));
  } catch (error) {
    await chrome.tabs.remove(tab.id).catch(() => undefined);
    throw error;
  }
  return { tabId: tab.id, created: true };
}

function waitForTabComplete(tabId: number, timeoutMs = 20_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (error?: Error) => {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      error ? reject(error) : resolve();
    };
    const timer = setTimeout(() => done(new DomRunDeadlineExceeded("supplier page load timed out")), Math.max(0, timeoutMs));
    const onUpdated = (updatedId: number, info: chrome.tabs.OnUpdatedInfo) => {
      if (updatedId === tabId && info.status === "complete") done();
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    void chrome.tabs.get(tabId).then((tab) => {
      if (tab.status === "complete") done();
    }).catch(() => undefined);
  });
}

/**
 * Wait for a freshly created shell tab to commit the requested supplier page.
 *
 * The tab starts on about:blank, so only this run's navigation can put it on
 * the supplier origin. Single-page applications commonly rewrite the address
 * bar while keeping the requested surface mounted, so a completed document on
 * the requested origin is the commit signal. Any other origin is not.
 */
export function waitForSupplierTabCommit(
  tabId: number,
  expectedUrl: string,
  timeoutMs = 20_000,
): Promise<void> {
  const expected = new URL(expectedUrl);
  const matches = (tab: chrome.tabs.Tab): boolean => {
    if (tab.status !== "complete" || !tab.url) return false;
    try {
      return new URL(tab.url).origin === expected.origin;
    } catch {
      return false;
    }
  };

  return new Promise((resolve, reject) => {
    let settled = false;
    let checking = false;
    let changedMeanwhile = false;
    const done = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      error ? reject(error) : resolve();
    };
    const check = async () => {
      if (settled) return;
      if (checking) {
        // The answer on its way may be older than this change, and the change
        // to "complete" is the last one Chrome reports.
        changedMeanwhile = true;
        return;
      }
      checking = true;
      changedMeanwhile = false;
      try {
        if (matches(await chrome.tabs.get(tabId))) done();
      } catch {
        // A later update may still commit the requested supplier document.
      } finally {
        checking = false;
        if (changedMeanwhile) void check();
      }
    };
    const timer = setTimeout(
      () => {
        void traceCommitTimeout(tabId, expected.origin);
        done(new DomRunDeadlineExceeded("supplier page navigation timed out"));
      },
      Math.max(0, timeoutMs),
    );
    const onUpdated = (updatedId: number) => {
      if (updatedId === tabId) void check();
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    void check();
  });
}
