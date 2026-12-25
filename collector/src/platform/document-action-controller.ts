import type {
  InvoiceMetadataEvidence,
  ReplayPhase,
  ReplayPhaseAttempt,
  ReplayPhaseResult,
  ReplayTrace,
  UnseenPart,
} from "../../../src/core/types";
import { UNSEEN_PARTS } from "../../../src/core/types";
import {
  AuthExpired,
  AuthFailure,
  DocumentActionFailed,
  DocumentPermissionRequired,
  DomActionFailed,
  type DocumentActionFailureKind,
} from "../../../src/core/errors";
import { exactPublicHttpsOriginPattern } from "../../../src/core/origin-policy";
import {
  replayFailureTrace,
  replayTraceWithPhase as withReplayFailure,
} from "../../../src/core/replay-trace";
import { isSignInAddress, isUnsafeAddress, UNSAFE_ADDRESS_WORDS } from "./semantic-action-observer";
import { traceCommitTimeout, traceStep } from "./step-trace";
import { acquireForegroundTabVisibility } from "./tab-visibility";
import { SemanticActionObserver } from "./semantic-action-observer";
import discoveryPageObserverScript from "./discovery-page-observer?script&iife";
import { DISCOVERY_DOM_POLICY } from "./discovery-dom-policy";
import { parseReplayTrace } from "./discovery-diagnostic";

export interface SemanticDocumentActionReference {
  actionId: string;
  vendorInvoiceId: string;
  evidence: InvoiceMetadataEvidence[];
}

export interface SemanticEnumerationResult {
  directDocuments: Array<{ url: string; evidence: InvoiceMetadataEvidence[] }>;
  actions: SemanticDocumentActionReference[];
  observedItems: number;
  resolvedItems: number;
  unresolvedItems: number;
  unstableItems: number;
  ambiguousItems: number;
  truncated: boolean;
  navigationSteps: number;
  sectionObserved: boolean;
  replay: ReplayTrace;
}

type CapturedNativeDocument = {
  url: string;
  evidence: InvoiceMetadataEvidence[];
};

export class ReplayPhaseFailed extends DocumentActionFailed {
  constructor(kind: DocumentActionFailureKind, readonly replay: ReplayTrace) {
    super(kind);
    this.name = "ReplayPhaseFailed";
  }
}

export type SemanticResolutionResult =
  | { kind: "url"; url: string }
  | { kind: "inline_pdf"; dataUrl: string };

export interface SemanticActionRelocation {
  continuationActions: number;
  documentSelector: string;
  allowScroll: boolean;
  labelPattern: string;
}

type SemanticPageOperation =
  | { kind: "enumerate"; maximumActions: number }
  | { kind: "resolve"; actionId: string };

type SemanticPageResult =
  | ({ ok: true; kind: "enumeration" } & SemanticEnumerationResult)
  | { ok: true; kind: "url"; url: string }
  | { ok: true; kind: "inline_pdf"; dataUrl: string }
  | {
      ok: false;
      replay: ReplayTrace;
      code:
        | "auth_expired"
        | "blocked_or_challenged"
        | "unstable_action_identity"
        | "document_action_ambiguous"
        | "document_action_timeout"
        | "action_failed";
    };

export type DomAdvanceResult =
  | { kind: "navigate"; url: string }
  | { kind: "advanced" }
  | { kind: "failed" }
  | { kind: "exhausted"; unseen?: UnseenPart[] };

/**
 * One owner for every click-capable Collector page operation.
 *
 * Browser request observation and a response-header blocker are armed only
 * around the exact disposable tab operation. Attachment responses are stopped
 * before Chrome can create a global DownloadItem; post-creation cancellation is
 * forbidden because DownloadItem does not identify its originating tab.
 */
export class DocumentActionController {
  constructor(
    private readonly allowedOrigins: ReadonlySet<string>,
    private readonly vendorId: string,
    private readonly onDocumentAction: () => void = () => undefined,
    private readonly onPageOwnedDownloadObservation: (attempted: boolean) => void = () => undefined,
  ) {}

  async registerPageObserver(origin: string): Promise<{ dispose(tabId?: number): Promise<void> }> {
    if (!this.allowedOrigins.has(origin)) {
      throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
    }
    const registration = new SemanticPageObserverRegistration(origin);
    if (!await registration.start()) {
      throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
    }
    return registration;
  }

  async enumerateOnTab(
    tabId: number,
    maximumActions: number,
    semanticPolicy: typeof DISCOVERY_DOM_POLICY,
    runDeadline: number | null,
  ): Promise<SemanticEnumerationResult> {
    try {
      return await this.runGuardedOnTab(tabId, "document_action_side_effect", async () => {
        const [injection] = await withinDeadline(chrome.scripting.executeScript({
          target: { tabId },
          world: "MAIN",
          func: runSemanticDocumentOperationInPage,
          args: [
            { kind: "enumerate", maximumActions } satisfies SemanticPageOperation,
            [...this.allowedOrigins],
            semanticPolicy,
            runDeadline,
          ],
        }), runDeadline);
        const result = parseSemanticEnumeration(injection?.result, this.allowedOrigins);
        if (result.ambiguousItems > 0) {
          throw new ReplayPhaseFailed("document_action_ambiguous", withReplayFailure(
            result.replay, "identity_validation", "ambiguous",
          ));
        }
        if (result.unstableItems > 0) {
          throw new ReplayPhaseFailed("unstable_action_identity", withReplayFailure(
            result.replay, "identity_validation", "ambiguous",
          ));
        }
        if (result.observedItems === 0 && !result.sectionObserved && result.replay.firstFailure) {
          throw new ReplayPhaseFailed("document_action_ambiguous", result.replay);
        }
        return result;
      }, recoverSemanticEnumeration, { blockUnsafeAddresses: true });
    } catch (error) {
      if (error instanceof ReplayPhaseFailed) throw error;
      if (error instanceof DocumentActionFailed) {
        const phase = await readCurrentReplayPhase(tabId) ?? "document_enumeration";
        const result: ReplayPhaseResult = error.kind === "document_action_timeout"
          ? "time_cap"
          : error.kind === "document_action_side_effect" ? "mutation_blocked"
            : error.kind === "document_action_ambiguous" || error.kind === "unstable_action_identity"
              ? "ambiguous" : "not_present";
        throw new ReplayPhaseFailed(error.kind, replayFailureTrace("semantic_dom", phase, result));
      }
      throw error;
    } finally {
      await clearCurrentReplayPhase(tabId);
    }
  }

  async resolve(
    pageUrl: string,
    actionId: string,
    semanticPolicy: typeof DISCOVERY_DOM_POLICY,
    signal?: AbortSignal,
    relocation?: SemanticActionRelocation,
  ): Promise<SemanticResolutionResult> {
    throwIfDocumentActionAborted(signal);
    const page = new URL(pageUrl);
    if (!this.allowedOrigins.has(page.origin)) {
      throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
    }
    const pageObserver = new SemanticPageObserverRegistration(page.origin);
    if (!await pageObserver.start()) {
      throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
    }
    let tabId: number | undefined;
    let releaseForeground = async (): Promise<void> => undefined;
    try {
      traceStep("document_reopen");
      const shell = await chrome.tabs.create({ url: "about:blank", active: false });
      if (shell.id == null) throw new DomActionFailed("could not open the supplier billing page", this.vendorId);
      tabId = shell.id;
      releaseForeground = await acquireForegroundTabVisibility(tabId);
      const navigationDeadline = Date.now() + 20_000;
      await withinDeadline(
        chrome.tabs.update(tabId, { url: page.toString(), active: true }),
        navigationDeadline,
      );
      await waitForSupplierTabCommit(tabId, page.toString(), navigationDeadline);
      throwIfDocumentActionAborted(signal);
      if (relocation?.continuationActions) {
        // The list often arrives after the page. Without its rows there is
        // nothing to page or scroll, and that would look like the end. Wait
        // for them the way the first pass did.
        await this.enumerateOnTab(tabId, 1, semanticPolicy, Date.now() + 10_000);
        throwIfDocumentActionAborted(signal);
      }
      for (let index = 0; index < (relocation?.continuationActions ?? 0); index += 1) {
        throwIfDocumentActionAborted(signal);
        const advance = await this.advanceOnTab(
          tabId,
          relocation!.documentSelector,
          relocation!.allowScroll,
          relocation!.labelPattern,
          5_000,
          Date.now() + 6_000,
        );
        if (advance.kind === "failed" || advance.kind === "exhausted") {
          throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
        }
        if (advance.kind === "navigate") {
          const next = new URL(advance.url);
          if (next.origin !== page.origin) {
            throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
          }
          const updateDeadline = Date.now() + 8_000;
          await withinDeadline(chrome.tabs.update(tabId, { url: next.toString(), active: true }), updateDeadline);
          await waitForSupplierTabCommit(tabId, next.toString(), updateDeadline);
        }
        throwIfDocumentActionAborted(signal);
      }
      throwIfDocumentActionAborted(signal);
      return await this.resolveOnTab(tabId, actionId, semanticPolicy, signal);
    } finally {
      await releaseForeground();
      await pageObserver.dispose(tabId);
      if (tabId !== undefined) await chrome.tabs.remove(tabId).catch(() => undefined);
    }
  }

  async resolveOnTab(
    tabId: number,
    actionId: string,
    semanticPolicy: typeof DISCOVERY_DOM_POLICY,
    signal?: AbortSignal,
  ): Promise<SemanticResolutionResult> {
    throwIfDocumentActionAborted(signal);
    return this.runGuardedOnTab(tabId, "browser_download_unsupported", async () => {
      throwIfDocumentActionAborted(signal);
      // This is the single metric boundary for document-producing page
      // activation. It contains no URL, selector, row data, or invoice data.
      traceStep("document_activate");
      try { this.onDocumentAction(); } catch { /* observability cannot change acquisition */ }
      const actionDeadline = Date.now() + 30_000;
      const [injection] = await withinDeadline(chrome.scripting.executeScript({
        target: { tabId },
        world: "MAIN",
        func: runSemanticDocumentOperationInPage,
        args: [
          { kind: "resolve", actionId } satisfies SemanticPageOperation,
          [...this.allowedOrigins],
          semanticPolicy,
          actionDeadline,
        ],
      }), actionDeadline);
      throwIfDocumentActionAborted(signal);
      return this.parseSemanticResolution(injection?.result);
    }, recoverSemanticResolution, { blockUnsafeAddresses: true });
  }

  async advanceOnTab(
    tabId: number,
    documentSelector: string,
    allowScroll: boolean,
    labelPattern: string,
    changeTimeoutMs: number,
    runDeadline: number | null,
  ): Promise<DomAdvanceResult> {
    return this.runGuardedOnTab(tabId, "document_action_side_effect", async () => {
      const [injection] = await withinDeadline(chrome.scripting.executeScript({
        target: { tabId },
        world: "MAIN",
        func: advanceDomPageInPage,
        args: [documentSelector, allowScroll, labelPattern, changeTimeoutMs, DISCOVERY_DOM_POLICY.pageFrameSelector],
      }), runDeadline);
      return parseDomAdvanceResult(injection?.result);
    }, undefined, { blockUnsafeAddresses: true });
  }

  /**
   * Discovery may reveal inert account/settings UI through its existing page
   * probe. This wrapper gives that operation the same download containment
   * invariant without allowing browser metadata to become candidate proof.
   */
  async runDiscoveryProbe<T>(
    tabId: number,
    operation: () => Promise<T>,
    options: { blockMutations?: boolean } = {},
  ): Promise<T> {
    if (!await setPageDocumentActionScope(tabId, true)) {
      throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
    }
    let releaseMutationGuard: (() => Promise<void>) | undefined;
    try {
      if (options.blockMutations) {
        releaseMutationGuard = await installUnsafeAddressGuard(tabId);
      }
      return await this.runGuardedOnTab(tabId, "document_action_side_effect", operation);
    } finally {
      await releaseMutationGuard?.().catch(() => undefined);
      await setPageDocumentActionScope(tabId, false);
    }
  }

  private async runGuardedOnTab<T>(
    tabId: number,
    downloadFailure: "document_action_side_effect" | "browser_download_unsupported",
    operation: () => Promise<T>,
    recoverNativeDownload?: (
      value: T | undefined,
      documents: CapturedNativeDocument[],
      failure: unknown,
    ) => T | undefined,
    options: { blockUnsafeAddresses?: boolean } = {},
  ): Promise<T> {
    const observer = new SemanticActionObserver(this.allowedOrigins);
    let releaseNativeDownloadGuard: (() => Promise<void>) | undefined;
    try {
      traceStep("download_guard");
      releaseNativeDownloadGuard = await installNativeDownloadGuard(tabId);
    } catch {
      throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
    }
    let releaseUnsafeAddressGuard: (() => Promise<void>) | undefined;
    try {
      if (options.blockUnsafeAddresses) {
        const address = (await chrome.tabs.get(tabId)).url;
        const page = address ? new URL(address) : undefined;
        releaseUnsafeAddressGuard = await installUnsafeAddressGuard(tabId, page?.protocol === "https:" ? page.origin : undefined);
      }
    } catch {
      await releaseNativeDownloadGuard().catch(() => undefined);
      throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
    }
    if (!observer.start(tabId)) {
      await releaseUnsafeAddressGuard?.().catch(() => undefined);
      await releaseNativeDownloadGuard().catch(() => undefined);
      throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
    }
    observer.beginAction();
    let value: T | undefined;
    let failure: unknown;
    try {
      value = await operation();
    } catch (error) {
      failure = error;
    } finally {
      await new Promise((resolve) => setTimeout(resolve, 100));
      observer.endAction();
    }
    const nativeDownloadAttempted = observer.snapshotNativeDownloadAttempted();
    const nativeDocuments = nativeDownloadAttempted ? capturedNativeDocuments(observer) : [];
    const recovered = nativeDownloadAttempted
      ? recoverNativeDownload?.(value, nativeDocuments, failure)
      : undefined;
    const uncontainedDownload = nativeDownloadAttempted && recovered === undefined;
    try { this.onPageOwnedDownloadObservation(uncontainedDownload); } catch { /* observability cannot change acquisition */ }
    const blockedAddress = observer.snapshotBlockedAddress();
    observer.stop();
    traceStep("download_guard_release");
    try {
      await releaseUnsafeAddressGuard?.();
      await releaseNativeDownloadGuard();
    } catch {
      throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
    }
    if (options.blockUnsafeAddresses && blockedAddress === "sign_in") throw new AuthExpired(this.vendorId);
    // A blocked write means that this was the wrong button. A blocked read, such
    // as a counter, only matters when no document came.
    const opened = recovered !== undefined || (!failure && (value as { ok?: boolean } | undefined)?.ok !== false);
    if (options.blockUnsafeAddresses && (blockedAddress === "write" || (blockedAddress === "read" && !opened))) {
      traceStep("unsafe_address_blocked");
      throw new DocumentActionFailed("document_action_side_effect", this.vendorId);
    }
    if (uncontainedDownload) {
      throw new DocumentActionFailed(downloadFailure, this.vendorId);
    }
    if (recovered !== undefined) return recovered;
    if (failure) {
      if (failure instanceof DeadlineExceeded) {
        throw new DocumentActionFailed("document_action_timeout", this.vendorId);
      }
      throw failure;
    }
    return value as T;
  }

  private parseSemanticResolution(value: unknown): SemanticResolutionResult {
    const parsed = parseSemanticPageResult(value);
    if (!parsed.ok) throw semanticPageError(parsed.code, this.vendorId);
    if (parsed.kind === "url") {
      let url: URL;
      try { url = new URL(parsed.url); } catch {
        throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
      }
      if (url.protocol !== "https:" || url.username || url.password) {
        throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
      }
      // The page was kept from opening this address, so it may not be fetched either.
      if (isSignInAddress(parsed.url)) throw new AuthExpired(this.vendorId);
      if (isUnsafeAddress(parsed.url)) throw new DocumentActionFailed("document_action_side_effect", this.vendorId);
      if (!this.allowedOrigins.has(url.origin)) {
        throw new DocumentPermissionRequired(
          "semantic_action",
          [exactPublicHttpsOriginPattern(url.origin)],
          this.vendorId,
        );
      }
      url.hash = "";
      return { kind: "url", url: url.toString() };
    }
    if (parsed.kind === "inline_pdf") return { kind: "inline_pdf", dataUrl: parsed.dataUrl };
    throw new DocumentActionFailed("document_action_ambiguous", this.vendorId);
  }
}

function capturedNativeDocuments(observer: SemanticActionObserver): CapturedNativeDocument[] {
  const named = observer.snapshotDocumentObservations();
  if (named.length) return named;
  const urls = observer.snapshotDocuments();
  return urls.length === 1 ? [{ url: urls[0], evidence: [] }] : [];
}

function recoverSemanticEnumeration(
  value: SemanticEnumerationResult | undefined,
  documents: CapturedNativeDocument[],
  failure: unknown,
): SemanticEnumerationResult | undefined {
  if (!documents.length || failure instanceof ReplayPhaseFailed) return undefined;
  const base = value ?? {
    directDocuments: [],
    actions: [],
    observedItems: 0,
    resolvedItems: 0,
    unresolvedItems: 0,
    unstableItems: 0,
    ambiguousItems: 0,
    truncated: false,
    navigationSteps: 0,
    sectionObserved: true,
    replay: replayFailureTrace("semantic_dom", "document_enumeration", "complete"),
  };
  const known = new Set(base.directDocuments.map((document) => document.url));
  const additions = documents.filter((document) => !known.has(document.url));
  return {
    ...base,
    directDocuments: [...base.directDocuments, ...additions],
    observedItems: base.observedItems + additions.length,
    resolvedItems: base.resolvedItems + additions.length,
  };
}

function recoverSemanticResolution(
  value: SemanticResolutionResult | undefined,
  documents: CapturedNativeDocument[],
): SemanticResolutionResult | undefined {
  if (value) return value;
  return documents.length === 1 ? { kind: "url", url: documents[0].url } : undefined;
}

async function readCurrentReplayPhase(tabId: number): Promise<ReplayPhase | undefined> {
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      func: (): string | undefined => (window as Window & {
        __ratatoskReplayPhaseV1?: { phase?: string };
      }).__ratatoskReplayPhaseV1?.phase,
    });
    const phase = injection?.result;
    return phase === "menu_reveal" || phase === "settings_select" || phase === "billing_select" ||
      phase === "invoice_section_select" || phase === "document_enumeration"
      ? phase
      : undefined;
  } catch {
    return undefined;
  }
}

async function clearCurrentReplayPhase(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func: (): void => {
      delete (window as Window & { __ratatoskReplayPhaseV1?: unknown }).__ratatoskReplayPhaseV1;
    },
  }).catch(() => undefined);
}

function parseSemanticEnumeration(
  value: unknown,
  allowedOrigins: ReadonlySet<string>,
): SemanticEnumerationResult {
  const parsed = parseSemanticPageResult(value, allowedOrigins);
  if (!parsed.ok) {
    const error = semanticPageError(parsed.code);
    if (error instanceof DocumentActionFailed) throw new ReplayPhaseFailed(error.kind, parsed.replay);
    throw error;
  }
  if (parsed.kind !== "enumeration") throw new Error("semantic enumeration result is invalid");
  return {
    directDocuments: parsed.directDocuments,
    actions: parsed.actions,
    observedItems: parsed.observedItems,
    resolvedItems: parsed.resolvedItems,
    unresolvedItems: parsed.unresolvedItems,
    unstableItems: parsed.unstableItems,
    ambiguousItems: parsed.ambiguousItems,
    truncated: parsed.truncated,
    navigationSteps: parsed.navigationSteps,
    sectionObserved: parsed.sectionObserved,
    replay: parsed.replay,
  };
}

function parseSemanticPageResult(
  value: unknown,
  allowedOrigins?: ReadonlySet<string>,
): SemanticPageResult {
  const invalid = (): never => { throw new Error("semantic document action result is invalid"); };
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
  const raw = value as Record<string, unknown>;
  if (raw.ok === false) {
    const codes = new Set([
      "auth_expired",
      "blocked_or_challenged",
      "unstable_action_identity",
      "document_action_ambiguous",
      "document_action_timeout",
      "action_failed",
    ]);
    if (!codes.has(String(raw.code))) return invalid();
    const replay = parseReplayTrace(raw.replay as ReplayTrace);
    return { ok: false, code: raw.code as Extract<SemanticPageResult, { ok: false }>["code"], replay };
  }
  if (raw.ok !== true) return invalid();
  if (raw.kind === "url") {
    if (typeof raw.url !== "string" || raw.url.length > 2_048) return invalid();
    return { ok: true, kind: "url", url: raw.url };
  }
  if (raw.kind === "inline_pdf") {
    if (
      typeof raw.dataUrl !== "string" ||
      raw.dataUrl.length > 12_000_000 ||
      !raw.dataUrl.startsWith("data:application/pdf;base64,JVBER")
    ) return invalid();
    return { ok: true, kind: "inline_pdf", dataUrl: raw.dataUrl };
  }
  if (raw.kind !== "enumeration") return invalid();
  const replay = parseReplayTrace(raw.replay as ReplayTrace);
  for (const field of [
    "observedItems",
    "resolvedItems",
    "unresolvedItems",
    "unstableItems",
    "ambiguousItems",
    "navigationSteps",
  ] as const) {
    if (!Number.isInteger(raw[field]) || Number(raw[field]) < 0 || Number(raw[field]) > 10_000) return invalid();
  }
  if (typeof raw.truncated !== "boolean" || typeof raw.sectionObserved !== "boolean") return invalid();
  if (!Array.isArray(raw.directDocuments) || raw.directDocuments.length > 500) return invalid();
  if (!Array.isArray(raw.actions) || raw.actions.length > 100) return invalid();
  if (!allowedOrigins) return invalid();
  const directDocuments = raw.directDocuments.map((item) => parseDirectDocument(item, allowedOrigins));
  const actions = raw.actions.map((item) => parseActionReference(item));
  if (new Set(actions.map((item) => item.actionId)).size !== actions.length) return invalid();
  if (new Set(actions.map((item) => item.vendorInvoiceId)).size !== actions.length) return invalid();
  return {
    ok: true,
    kind: "enumeration",
    directDocuments,
    actions,
    observedItems: Number(raw.observedItems),
    resolvedItems: Number(raw.resolvedItems),
    unresolvedItems: Number(raw.unresolvedItems),
    unstableItems: Number(raw.unstableItems),
    ambiguousItems: Number(raw.ambiguousItems),
    truncated: raw.truncated,
    navigationSteps: Number(raw.navigationSteps),
    sectionObserved: raw.sectionObserved,
    replay,
  };
}

function parseDirectDocument(
  raw: unknown,
  allowedOrigins: ReadonlySet<string>,
): { url: string; evidence: InvoiceMetadataEvidence[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("semantic document action result is invalid");
  const item = raw as Record<string, unknown>;
  if (typeof item.url !== "string" || item.url.length > 2_048 || !Array.isArray(item.evidence) || item.evidence.length > 8) {
    throw new Error("semantic document action result is invalid");
  }
  let url: URL;
  try { url = new URL(item.url); } catch { throw new Error("semantic document action result is invalid"); }
  if (
    url.protocol !== "https:" || url.username || url.password ||
    !allowedOrigins.has(url.origin)
  ) throw new Error("semantic document action result is invalid");
  url.hash = "";
  return { url: url.toString(), evidence: item.evidence.map(parseMetadataEvidence) };
}

function parseActionReference(raw: unknown): SemanticDocumentActionReference {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("semantic document action result is invalid");
  const item = raw as Record<string, unknown>;
  if (
    typeof item.actionId !== "string" || !/^[a-f0-9]{32}$/.test(item.actionId) ||
    typeof item.vendorInvoiceId !== "string" || !/^semantic-[a-f0-9]{32}$/.test(item.vendorInvoiceId) ||
    !Array.isArray(item.evidence) || item.evidence.length > 8
  ) throw new Error("semantic document action result is invalid");
  return {
    actionId: item.actionId,
    vendorInvoiceId: item.vendorInvoiceId,
    evidence: item.evidence.map(parseMetadataEvidence),
  };
}

function parseMetadataEvidence(raw: unknown): InvoiceMetadataEvidence {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("semantic document action result is invalid");
  const value = raw as Record<string, unknown>;
  if (
    value.source !== "dom-row" || value.confidence !== "high"
  ) throw new Error("semantic document action result is invalid");
  const result: InvoiceMetadataEvidence = { source: "dom-row", confidence: "high" };
  for (const field of ["invoiceNumber", "issuedAt", "total", "currency"] as const) {
    const candidate = value[field];
    if (candidate === undefined) continue;
    if (typeof candidate !== "string" || candidate.length > 240) {
      throw new Error("semantic document action result is invalid");
    }
    result[field] = candidate;
  }
  return result;
}

function semanticPageError(
  code: Extract<SemanticPageResult, { ok: false }>["code"],
  vendorId?: string,
): Error {
  if (code === "auth_expired") return new AuthExpired(vendorId);
  if (code === "blocked_or_challenged") return new AuthFailure("blocked_or_challenged", vendorId);
  if (code === "action_failed") return new DomActionFailed("supplier invoice action failed", vendorId);
  return new DocumentActionFailed(code, vendorId);
}

/** Without this list, Chrome leaves page loads and page-changing forms out of a rule. */
const ALL_RESOURCE_TYPES = [
  "main_frame", "sub_frame", "stylesheet", "script", "image", "font", "object", "xmlhttprequest", "ping",
  "csp_report", "media", "websocket", "webtransport", "webbundle", "other",
] as const;

const NATIVE_DOWNLOAD_RESOURCE_TYPES = [
  "main_frame",
  "sub_frame",
  "object",
  "other",
] as const;

export async function removeStaleNativeDownloadGuards(): Promise<void> {
  const api = chrome.declarativeNetRequest;
  if (!api?.getSessionRules || !api.updateSessionRules) return;
  const rules = await api.getSessionRules();
  const removeRuleIds = rules.filter((rule) => isNativeDownloadGuardRule(rule) || isDiscoveryMutationGuardRule(rule)).map((rule) => rule.id);
  if (removeRuleIds.length) await api.updateSessionRules({ removeRuleIds });
}

function isDiscoveryMutationGuardRule(rule: chrome.declarativeNetRequest.Rule): boolean {
  return (rule.priority ?? 1) >= 2 && rule.condition.tabIds?.length === 1 && rule.id >= 1_000_000;
}

/**
 * With a token origin, the page's own script may renew the sign-in there: a POST
 * whose path holds "oauth" and ends in exactly "token". It ranks above the block
 * on "oauth" and below every other word, and it may not be redirected.
 */
async function installUnsafeAddressGuard(tabId: number, tokenOrigin?: string): Promise<() => Promise<void>> {
  if (!Number.isSafeInteger(tabId) || tabId < 1) throw new Error("invalid guarded tab");
  // ponytail: Chrome tab ids may exceed DNR's signed rule-id range. The active
  // discovery width is two; move to a leased id registry only if modulo slots
  // ever collide in observed Chrome sessions.
  const firstRuleId = 1_000_000 + (tabId % 400_000) * 32;
  // The in-page guard can distinguish a read-only GraphQL POST from a mutation.
  // DNR cannot inspect request bodies, so a blanket method rule would block the
  // very billing reads semantic navigation is trying to reveal. Keep DNR as the
  // route backstop and let the page guard own method semantics.
  const rules = UNSAFE_ADDRESS_WORDS.map((word, index) => ({
    id: firstRuleId + index,
    priority: word === "oauth" ? 2 : 4,
    action: { type: "block" },
    condition: { tabIds: [tabId], urlFilter: `*${word}*`, resourceTypes: ALL_RESOURCE_TYPES } as Record<string, unknown>,
  }));
  if (tokenOrigin) {
    const renewal = {
      tabIds: [tabId],
      regexFilter: `^${tokenOrigin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/[^?#]*oauth[^?#]*/token(\\?.*)?$`,
      requestMethods: ["post"],
      resourceTypes: ["xmlhttprequest"],
      initiatorDomains: [new URL(tokenOrigin).hostname],
    };
    rules.push(
      { id: firstRuleId + rules.length, priority: 3, action: { type: "allow" }, condition: renewal },
      { id: firstRuleId + rules.length + 1, priority: 4, action: { type: "block" }, condition: { ...renewal, responseHeaders: [{ header: "location" }] } },
    );
  }
  const ruleIds = rules.map((rule) => rule.id);
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: ruleIds,
    addRules: rules as unknown as chrome.declarativeNetRequest.Rule[],
  });
  let released = false;
  return async () => {
    if (released) return;
    released = true;
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: ruleIds });
  };
}

function isNativeDownloadGuardRule(rule: chrome.declarativeNetRequest.Rule): boolean {
  const condition = rule.condition as chrome.declarativeNetRequest.Rule["condition"] & {
    responseHeaders?: Array<{ header?: string; values?: string[] }>;
  };
  return (
    rule.action.type === ("block" as chrome.declarativeNetRequest.RuleActionType) &&
    rule.priority === 1 &&
    condition.urlFilter === "|https" &&
    condition.tabIds?.length === 1 &&
    condition.tabIds[0] === rule.id &&
    condition.responseHeaders?.some((header) =>
      header.header === "content-disposition" &&
      header.values?.length === 1 &&
      header.values[0] === "*attachment*"
    ) === true
  );
}

async function installNativeDownloadGuard(tabId: number): Promise<() => Promise<void>> {
  if (!Number.isSafeInteger(tabId) || tabId < 1) throw new Error("invalid action tab");
  // This extension owns no other session rules. Using the exact tab id makes
  // concurrent guards collision-free, while remove+add atomically replaces a
  // stale rule left by a terminated service worker.
  const ruleId = tabId;
  const rule = {
    id: ruleId,
    priority: 1,
    action: { type: "block" },
    condition: {
      tabIds: [tabId],
      urlFilter: "|https",
      resourceTypes: NATIVE_DOWNLOAD_RESOURCE_TYPES,
      responseHeaders: [
        { header: "content-disposition", values: ["*attachment*"] },
        { header: "content-type", values: [
          "*application/octet-stream*",
          "*application/force-download*",
          "*application/x-download*",
        ] },
      ],
    },
  };
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [ruleId],
    // @types/chrome 0.0.x predates Chrome 128 responseHeaders conditions.
    // The manifest's minimum Chrome version and package tests enforce that
    // this documented RuleCondition shape is available at runtime.
    addRules: [rule as unknown as chrome.declarativeNetRequest.Rule],
  });
  let released = false;
  return async () => {
    if (released) return;
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [ruleId] });
    released = true;
  };
}

async function setPageDocumentActionScope(tabId: number, active: boolean): Promise<boolean> {
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      func: (enabled: boolean): boolean => {
        const observer = (window as Window & {
          __ratatoskDiscoveryObserverV1?: {
            beginDocumentAction?: () => void;
            endDocumentAction?: () => void;
          };
        }).__ratatoskDiscoveryObserverV1;
        const operation = enabled
          ? observer?.beginDocumentAction
          : observer?.endDocumentAction;
        if (typeof operation !== "function") return false;
        operation.call(observer);
        return true;
      },
      args: [active],
    });
    return injection?.result === true;
  } catch {
    return false;
  }
}

class SemanticPageObserverRegistration {
  private readonly id = `ratatosk_semantic_${crypto.randomUUID().replaceAll("-", "")}`;
  private registered = false;

  constructor(private readonly origin: string) {}

  async start(): Promise<boolean> {
    try {
      await chrome.scripting.registerContentScripts([{
        id: this.id,
        matches: [`${this.origin}/*`],
        js: [discoveryPageObserverScript],
        runAt: "document_start",
        world: "MAIN",
        allFrames: false,
        persistAcrossSessions: false,
      }]);
      this.registered = true;
      return true;
    } catch {
      return false;
    }
  }

  async dispose(tabId?: number): Promise<void> {
    if (!this.registered) return;
    this.registered = false;
    if (tabId !== undefined) {
      await chrome.scripting.executeScript({
        target: { tabId },
        world: "MAIN",
        func: () => {
          const observer = (window as Window & {
            __ratatoskDiscoveryObserverV1?: { stop?: () => void };
          }).__ratatoskDiscoveryObserverV1;
          observer?.stop?.();
        },
      }).catch(() => undefined);
    }
    await chrome.scripting.unregisterContentScripts({ ids: [this.id] }).catch(() => undefined);
  }
}

class DeadlineExceeded extends Error {}

function throwIfDocumentActionAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("document action aborted", "AbortError");
}

async function withinDeadline<T>(promise: Promise<T>, deadline: number | null): Promise<T> {
  if (deadline === null) return promise;
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new DeadlineExceeded();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new DeadlineExceeded()), remaining);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function waitForSupplierTabCommit(tabId: number, requestedUrl: string, deadline: number): Promise<void> {
  const expectedOrigin = new URL(requestedUrl).origin;
  while (Date.now() < deadline) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.url) {
      try {
        if (new URL(tab.url).origin === expectedOrigin && tab.status === "complete") return;
      } catch {
        // Keep waiting for the requested public page.
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await traceCommitTimeout(tabId, expectedOrigin);
  throw new DeadlineExceeded();
}

/**
 * Self-contained MAIN-world operation. The same identity and safety policy is
 * used for read-only enumeration and the later exact action re-location.
 */
export async function runSemanticDocumentOperationInPage(
  operation: SemanticPageOperation,
  allowedOrigins: string[],
  semanticPolicy: typeof DISCOVERY_DOM_POLICY,
  runDeadline: number | null,
): Promise<SemanticPageResult> {
  const explicitAction = new RegExp(semanticPolicy.explicitActionPattern, "i");
  const invoiceDocumentContext = new RegExp(semanticPolicy.invoiceDocumentContextPattern, "i");
  const unrelatedDocument = new RegExp(semanticPolicy.unrelatedDocumentPattern, "i");
  const otherDocument = new RegExp(semanticPolicy.otherDocumentPattern, "iu");
  const onlyAction = new RegExp(semanticPolicy.onlyActionPattern, "iu");
  const documentIcon = new RegExp(semanticPolicy.documentIconPattern, "i");
  const invoiceContext = new RegExp(semanticPolicy.invoiceContextPattern, "i");
  const invoiceRow = new RegExp(semanticPolicy.invoiceRowPattern, "i");
  const actionColumn = new RegExp(semanticPolicy.actionColumnPattern, "i");
  const documentNumberHeader = new RegExp(semanticPolicy.documentNumberPattern, "i");
  const unsafe = new RegExp(semanticPolicy.unsafeLabelPattern, "i");
  const unsafePath = new RegExp(semanticPolicy.unsafePathPattern, "i");
  const invoiceSectionLabel = new RegExp(semanticPolicy.invoiceSectionPattern, "i");
  const semanticNavigation = new RegExp(semanticPolicy.semanticNavigationPattern, "i");
  const semanticNavigationTrigger = new RegExp(semanticPolicy.semanticNavigationTriggerPattern, "i");
  const profileNavigation = new RegExp(semanticPolicy.profileNavigationPattern, "i");
  const settingsNavigation = new RegExp(semanticPolicy.settingsNavigationPattern, "i");
  const billingNavigation = new RegExp(semanticPolicy.billingNavigationPattern, "i");
  const allowed = new Set(allowedOrigins.slice(0, 9));
  const deadline = Math.min(Date.now() + 30_000, runDeadline ?? Number.POSITIVE_INFINITY);
  const replayPhases: ReplayPhaseAttempt[] = [];
  const replayWindow = window as Window & { __ratatoskReplayPhaseV1?: { phase: ReplayPhase } };
  const beginReplayPhase = (phase: ReplayPhase): number => {
    replayWindow.__ratatoskReplayPhaseV1 = { phase };
    return Date.now();
  };
  const finishReplayPhase = (phase: ReplayPhase, result: ReplayPhaseResult, startedAt: number): void => {
    const attempt = { phase, result, durationMs: Math.max(0, Math.min(60_000, Date.now() - startedAt)) };
    const existing = replayPhases.findIndex((item) => item.phase === phase);
    if (existing >= 0) replayPhases[existing] = attempt;
    else replayPhases.push(attempt);
  };
  const replayTrace = (): ReplayTrace => {
    const firstFailure = replayPhases.find((item) => item.result !== "complete");
    return {
      planKind: "semantic_dom",
      phases: replayPhases,
      ...(firstFailure ? { firstFailure: { phase: firstFailure.phase, result: firstFailure.result } } : {}),
    };
  };
  const normalize = (value: string | null | undefined, maximum = 500): string =>
    (value ?? "").replace(/\s+/g, " ").trim().slice(0, maximum);
  const visible = (element: HTMLElement): boolean => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" &&
      style.visibility !== "collapse" && Number(style.opacity) !== 0 &&
      rect.width > 0 && rect.height > 0 &&
      !element.hasAttribute("disabled") && element.getAttribute("aria-disabled") !== "true";
  };
  const accessibleLabelSources = (element: Element, maximum = 160): string[] => {
    const labelledBy = (element.getAttribute("aria-labelledby") || "")
      .split(/\s+/).filter(Boolean).slice(0, 4)
      .map((id) => document.getElementById(id)?.textContent)
      .filter((value): value is string => Boolean(value));
    const associated = [
      element.closest("label")?.textContent,
      ...(element.id
        ? Array.from(document.querySelectorAll<HTMLLabelElement>("label[for]"))
          .filter((label) => label.htmlFor === element.id).slice(0, 4).map((label) => label.textContent)
        : []),
    ].filter((value): value is string => Boolean(value));
    const sources: Record<(typeof semanticPolicy.accessibleNameOrder)[number], string | null | undefined> = {
      "aria-labelledby": labelledBy.join(" "),
      "aria-label": element.getAttribute("aria-label"),
      "associated-label": associated.join(" "),
      title: element.getAttribute("title"),
      alt: element.getAttribute("alt"),
      value: element.getAttribute("value"),
      "visible-text": element.textContent,
    };
    return semanticPolicy.accessibleNameOrder
      .map((source) => normalize(sources[source], maximum))
      .filter(Boolean);
  };
  const labelOf = (element: Element): string => {
    const icon = element.querySelector("svg,[icon],[name],[data-lucide]");
    return normalize([
      ...accessibleLabelSources(element, 320),
      element.getAttribute("data-test"),
      element.getAttribute("data-testid"),
      element.getAttribute("data-lucide"),
      icon?.getAttribute("class"),
      icon?.getAttribute("data-lucide"),
      icon?.getAttribute("icon"),
      icon?.getAttribute("name"),
      element.getAttribute("class"),
    ].filter(Boolean).join(" "), 320);
  };
  const rowOf = (element: Element): Element | null => element.closest(semanticPolicy.rowSelector);
  const contextRootOf = (row: Element): Element | null => {
    const table = row.closest(semanticPolicy.tableSelector);
    if (table) return table;
    let root = row.parentElement;
    for (let depth = 0; root && depth < 5; depth += 1, root = root.parentElement) {
      if (root.querySelector(semanticPolicy.headerRowSelector)) return root;
    }
    return null;
  };
  const rowContextOf = (element: Element): string => normalize(
    rowOf(element)?.textContent ?? element.closest(semanticPolicy.contextSelector)?.textContent,
  );
  const columnContextOf = (element: Element): string => {
    const cell = element.closest(semanticPolicy.cellSelector);
    const row = rowOf(element);
    const table = row ? contextRootOf(row) : null;
    if (!cell || !row || !table) return "";
    const cells = Array.from(row.querySelectorAll(semanticPolicy.cellSelector));
    const index = cells.indexOf(cell);
    if (index < 0) return "";
    for (const headerRow of Array.from(table.querySelectorAll(semanticPolicy.headerRowSelector)).slice(0, 5)) {
      const headers = Array.from(headerRow.querySelectorAll(semanticPolicy.headerCellSelector));
      const text = normalize(headers[index]?.textContent, 120);
      if (text) return text;
    }
    return "";
  };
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
  const tableContextOf = (element: Element): string => normalize(
    Array.from(element.closest(semanticPolicy.tableSelector)?.querySelectorAll(
      'thead th,[role="columnheader"]',
    ) || []).slice(0, 20).map((header) => header.textContent).join(" "),
  );
  const pageContext = (): string => normalize(`${document.title} ${
    Array.from(document.querySelectorAll("h1,h2,h3,caption"))
      .slice(0, 12).map((element) => element.textContent).join(" ")
  }`, 240);
  // The same rule as in runDomStepsInPage, which Chrome serializes on its own.
  // A document belongs to one invoice when its own row or card shows it: two of
  // number, date and amount, or one of them beside the word invoice. A heading
  // over the page says nothing about a guide or a price list on it.
  const signs = {
    date: new RegExp(semanticPolicy.datePattern, "giu"),
    amount: new RegExp(semanticPolicy.amountPattern, "giu"),
    number: new RegExp(semanticPolicy.numberPattern, "giu"),
  };
  const belongsToOneInvoice = (element: Element, label: string, others: Element[]): boolean => {
    const row = element.closest(semanticPolicy.rowSelector);
    let area = row ?? element;
    for (let up = element.parentElement, depth = 0; !row && up && depth < 8 && !up.matches("body,main,form"); up = up.parentElement, depth += 1) {
      const box = up;
      if (others.some((other) => other !== element && !element.contains(other) && !other.contains(element) && box.contains(other))) break;
      if (Array.from(box.querySelectorAll(semanticPolicy.rowSelector)).some((each) => !each.contains(element))) break;
      area = box;
    }
    let file = "";
    try { file = decodeURIComponent(new URL(element.getAttribute("href") ?? "", location.href).pathname.split("/").at(-1) ?? ""); } catch { /* no usable file name */ }
    const headers = Array.from(row?.closest(semanticPolicy.tableSelector)?.querySelectorAll('th,[role="columnheader"]') ?? [])
      .slice(0, 20).map((header) => header.textContent ?? "").join(" ");
    const texts = [...Array.from(area.querySelectorAll("*")).filter((each) => !each.children.length), area]
      .slice(0, 200).map((each) => each.textContent ?? "");
    let rest = `${texts.join(" | ").slice(0, 4_000)} | ${label} | ${file}`;
    const named = invoiceDocumentContext.test(`${label} ${file} ${(area.textContent ?? "").slice(0, 1_000)} ${headers}`);
    let found = 0;
    for (const sign of [signs.date, signs.amount, signs.number]) {
      const without = rest.replace(sign, (match) => sign === signs.number && /^(?:19|20)\d\d$/.test(match) ? match : " | ");
      if (without !== rest) found += 1;
      rest = without;
    }
    return found >= 2 || (found === 1 && named);
  };
  // The same rule as for links: a row's best label wins over other files in it.
  const bestInRow = (controls: HTMLElement[]): HTMLElement[] => {
    const rank = (element: Element): number => {
      const label = accessibleLabelSources(element, 320).join(" ");
      return invoiceDocumentContext.test(label) ? 2 : onlyAction.test(label) ? 1 : 0;
    };
    const best = new Map<Element, number>();
    for (const control of controls) {
      const row = rowOf(control);
      if (row) best.set(row, Math.max(best.get(row) ?? 0, rank(control)));
    }
    return controls.filter((control) => rank(control) >= (best.get(rowOf(control)!) ?? 0));
  };
  const explicitControls = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(semanticPolicy.controlSelector))
    .filter((element) => explicitAction.test(labelOf(element)));
  const downloadControls = (): HTMLElement[] => bestInRow(Array.from(document.querySelectorAll<HTMLElement>(
    semanticPolicy.controlSelector,
  )).filter((element) => {
    const label = labelOf(element);
    const visibleLabel = `${accessibleLabelSources(element, 320).join(" ")} ${element.getAttribute("href") ?? ""}`;
    if (!label || unsafe.test(label) || unrelatedDocument.test(visibleLabel) || element.closest("form") || !visible(element)) return false;
    if (otherDocument.test(`${label} | ${columnOf(element)}`)) return false;
    const row = rowContextOf(element);
    const table = tableContextOf(element);
    const page = element.closest(semanticPolicy.pageFrameSelector) ? "" : pageContext();
    const explicit = explicitAction.test(label) &&
      invoiceDocumentContext.test(`${label} ${row} ${table} ${page}`);
    const contextualIcon = documentIcon.test(label) &&
      actionColumn.test(columnContextOf(element)) &&
      (invoiceRow.test(row) || invoiceContext.test(table)) &&
      invoiceContext.test(`${table} ${page}`);
    if (!explicit && !contextualIcon) return false;
    return belongsToOneInvoice(element, label, explicitControls());
  }));
  const actionObserver = (): {
    snapshotActionDocuments?: () => Promise<string[]>;
    beginDocumentAction?: () => void;
    endDocumentAction?: () => void;
  } | undefined => (window as Window & {
    __ratatoskDiscoveryObserverV1?: {
      snapshotActionDocuments?: () => Promise<string[]>;
      beginDocumentAction?: () => void;
      endDocumentAction?: () => void;
    };
  }).__ratatoskDiscoveryObserverV1;
  const safeNavigationClick = (control: HTMLElement): void => {
    const observer = actionObserver();
    observer?.beginDocumentAction?.();
    try { control.click(); } finally { observer?.endDocumentAction?.(); }
  };
  const navigationLabelsOf = (element: Element): string[] => accessibleLabelSources(element, 120);
  const safeNavigationHref = (element: HTMLElement): boolean => {
    const raw = element.getAttribute("href");
    if (!raw) return true;
    try {
      const url = new URL(raw, location.href);
      return url.protocol === "https:" && url.origin === location.origin &&
        !url.username && !url.password && !unsafePath.test(url.pathname);
    } catch {
      return false;
    }
  };
  const navigationControls = (tier: RegExp, root: ParentNode = document): HTMLElement[] => Array.from(
    root.querySelectorAll<HTMLElement>('button,[role="button"],[role="menuitem"],[role="tab"],a'),
  ).filter((element) => {
    const labels = navigationLabelsOf(element);
    return Boolean(
      labels.length && !labels.some((label) => unsafe.test(label)) &&
      labels.some((label) => semanticNavigation.test(label) && tier.test(label)) &&
      safeNavigationHref(element) && !element.closest("form") && visible(element)
    );
  });
  const navigationControl = (tier: RegExp, root: ParentNode = document): HTMLElement | undefined =>
    navigationControls(tier, root)[0];
  const menuTriggers = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(
    'button,[role="button"],[aria-haspopup="menu"],[aria-haspopup="true"]',
  )).filter((element) => {
    const labels = navigationLabelsOf(element);
    const declaredMenu = element.getAttribute("aria-haspopup") === "menu" || element.getAttribute("aria-haspopup") === "true";
    const semanticTrigger = semanticNavigationTrigger.test(labelOf(element));
    return (declaredMenu || semanticTrigger) && !labels.some((label) => unsafe.test(label)) &&
      !element.closest("form,[role=menu]") && visible(element);
  }).sort((left, right) => {
    const score = (element: HTMLElement): number => {
      const material = labelOf(element);
      return (semanticNavigationTrigger.test(material) ? 100 : 0) +
        (/(?:workspace|organization|company|team)/i.test(material) ? 50 : 0) +
        (element.closest('nav,header,[role="navigation"]') ? 20 : 0) +
        (element.hasAttribute("aria-controls") ? 5 : 0);
    };
    return score(right) - score(left);
  }).slice(0, 4);
  const settingsAfterMenu = (
    trigger: HTMLElement,
    settingsVisibleBeforeClick: ReadonlySet<HTMLElement>,
  ): HTMLElement | undefined => {
    const controlledId = trigger.getAttribute("aria-controls");
    const controlled = controlledId ? document.getElementById(controlledId) : null;
    const roots = controlled && visible(controlled)
      ? [controlled]
      : Array.from(document.querySelectorAll<HTMLElement>('[role="menu"]')).filter(visible);
    for (const root of roots.slice(0, 4)) {
      const settings = navigationControl(settingsNavigation, root);
      if (settings) return settings;
    }
    // Some applications portal a menu into a generic overlay without a menu
    // role or aria-controls. Accept only a Settings control that became visible
    // after this exact trigger click, preserving causal proof without requiring
    // a framework-specific container selector.
    return navigationControls(settingsNavigation)
      .find((settings) => !settingsVisibleBeforeClick.has(settings));
  };
  let navigationSteps = 0;
  const revealBillingSurface = async (): Promise<void> => {
    if (downloadControls().length > 0) return;
    const startedAt = beginReplayPhase("menu_reveal");
    let menuRevealed = false;
    let settingsSelected = false;
    let billingSelected = false;
    try {
      let settings: HTMLElement | undefined;
      let triggers = menuTriggers();
      const directProfile = navigationControl(profileNavigation);
      if (!triggers.length && directProfile) triggers = [directProfile];
      const triggerDeadline = Math.min(deadline, Date.now() + semanticPolicy.navigationTriggerMountMs);
      while (!triggers.length && Date.now() < triggerDeadline) {
        if (downloadControls().length) return;
        await new Promise((resolve) => setTimeout(resolve, 100));
        triggers = menuTriggers();
      }
      for (const trigger of triggers) {
        if (Date.now() >= deadline || navigationSteps >= 4) return;
        const settingsVisibleBeforeClick = new Set(navigationControls(settingsNavigation));
        safeNavigationClick(trigger);
        menuRevealed = true;
        navigationSteps += 1;
        const menuDeadline = Math.min(deadline, Date.now() + 600);
        let emptyMenuObservedAt: number | undefined;
        while (!settings && Date.now() < menuDeadline) {
          settings = settingsAfterMenu(trigger, settingsVisibleBeforeClick);
          if (settings) break;
          const visibleMenu = Array.from(document.querySelectorAll<HTMLElement>('[role="menu"]')).some(visible);
          if (visibleMenu) emptyMenuObservedAt ??= Date.now();
          if (emptyMenuObservedAt !== undefined && Date.now() - emptyMenuObservedAt >= 100) break;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        if (settings) break;
        (document.activeElement ?? document).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      }
      if (settings && navigationSteps < 6) {
        const settingsStartedAt = beginReplayPhase("settings_select");
        safeNavigationClick(settings);
        settingsSelected = true;
        finishReplayPhase("settings_select", "complete", settingsStartedAt);
        navigationSteps += 1;
        const billingStartedAt = beginReplayPhase("billing_select");
        const billingDeadline = Math.min(deadline, Date.now() + 1_500);
        let billing = navigationControl(billingNavigation);
        while (!billing && Date.now() < billingDeadline) {
          if (downloadControls().length) {
            billingSelected = true;
            finishReplayPhase("billing_select", "complete", billingStartedAt);
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, 100));
          billing = navigationControl(billingNavigation);
        }
        if (billing && navigationSteps < 6) {
          safeNavigationClick(billing);
          billingSelected = true;
          finishReplayPhase("billing_select", "complete", billingStartedAt);
          navigationSteps += 1;
          return;
        }
        finishReplayPhase("billing_select", Date.now() >= deadline ? "time_cap" : "not_present", billingStartedAt);
      }
      const tiers = [profileNavigation, settingsNavigation, billingNavigation];
      let mounting = true;
      for (const [index, tier] of tiers.entries()) {
        if (Date.now() >= deadline || navigationSteps >= 3) return;
        const tierStartedAt = beginReplayPhase(index === 0 ? "menu_reveal" : index === 1 ? "settings_select" : "billing_select");
        const tierDeadline = mounting ? Math.min(deadline, Date.now() + 3_000) : 0;
        let control = navigationControl(tier);
        while (!control && Date.now() < tierDeadline) {
          if (downloadControls().length) return;
          await new Promise((resolve) => setTimeout(resolve, 100));
          control = navigationControl(tier);
        }
        mounting = Boolean(control);
        if (!control) {
          finishReplayPhase(index === 0 ? "menu_reveal" : index === 1 ? "settings_select" : "billing_select",
            Date.now() >= deadline ? "time_cap" : "not_present", tierStartedAt);
          continue;
        }
        safeNavigationClick(control);
        if (index === 0) menuRevealed = true;
        if (index === 1) settingsSelected = true;
        if (index === 2) billingSelected = true;
        finishReplayPhase(index === 0 ? "menu_reveal" : index === 1 ? "settings_select" : "billing_select", "complete", tierStartedAt);
        navigationSteps += 1;
      }
    } finally {
      const stopped = Date.now() >= deadline ? "time_cap" : "not_present";
      if (!replayPhases.some((item) => item.phase === "menu_reveal")) finishReplayPhase("menu_reveal", menuRevealed ? "complete" : stopped, startedAt);
      if (menuRevealed && !replayPhases.some((item) => item.phase === "settings_select")) {
        finishReplayPhase("settings_select", settingsSelected ? "complete" : stopped, startedAt);
      }
      if (settingsSelected && !replayPhases.some((item) => item.phase === "billing_select")) {
        finishReplayPhase("billing_select", billingSelected ? "complete" : stopped, startedAt);
      }
    }
  };
  let sectionObserved = false;
  const revealInvoiceSection = async (): Promise<void> => {
    if (downloadControls().length > 0) return;
    const startedAt = beginReplayPhase("invoice_section_select");
    const section = Array.from(document.querySelectorAll<HTMLElement>(
      semanticPolicy.sectionSelector,
    )).find((element) => {
      const labels = accessibleLabelSources(element, 120);
      if (!labels.some((label) => invoiceSectionLabel.test(label)) || labels.some((label) => unsafe.test(label)) || element.closest("form") || !visible(element)) {
        return false;
      }
      if (element instanceof HTMLAnchorElement && element.href) {
        try {
          const target = new URL(element.href, location.href);
          if (target.origin !== location.origin || unsafePath.test(target.pathname)) return false;
        } catch {
          return false;
        }
      }
      return true;
    });
    if (!section) {
      finishReplayPhase("invoice_section_select", Date.now() >= deadline ? "time_cap" : "not_present", startedAt);
      return;
    }
    sectionObserved = true;
    if (section.getAttribute("aria-selected") !== "true") safeNavigationClick(section);
    finishReplayPhase("invoice_section_select", "complete", startedAt);
  };
  const waitForControls = async (): Promise<HTMLElement[]> => {
    await revealBillingSurface();
    await revealInvoiceSection();
    const startedAt = beginReplayPhase("document_enumeration");
    let controls = downloadControls();
    let stableCount = -1;
    let stableSince = Date.now();
    const waitDeadline = Math.min(deadline, Date.now() + 8_000);
    while (Date.now() < waitDeadline) {
      if (controls.length !== stableCount) {
        stableCount = controls.length;
        stableSince = Date.now();
      } else if (controls.length && Date.now() - stableSince >= semanticPolicy.stableMs) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (!sectionObserved) await revealInvoiceSection();
      controls = downloadControls();
    }
    finishReplayPhase("document_enumeration", controls.length ? "complete" : Date.now() >= deadline ? "time_cap" : "not_present", startedAt);
    return controls;
  };
  const rowInvoiceToken = (row: Element): string | undefined =>
    // Cells without a space between them read as one word: "2026INV-10023$30".
    // The joined text goes first, so an invoice collected earlier keeps its identity.
    invoiceTokenIn(row.textContent) ??
      invoiceTokenIn(Array.from(row.querySelectorAll("*")).filter((each) => !each.children.length).map((each) => each.textContent ?? "").join(" | "));
  /** The box around one control, on pages whose rows have no row element. */
  const boxOf = (element: Element): Element | null => {
    let box: Element | null = null;
    for (let up = element.parentElement, depth = 0; up && depth < 8 && !up.matches("body,main,form"); up = up.parentElement, depth += 1) {
      const around = up;
      if (controls.some((other) => other !== element && around.contains(other))) break;
      box = around;
    }
    return box;
  };
  const invoiceTokenIn = (text: string | null): string | undefined => {
    const tokens = normalize(text, 500).match(/\b[A-Z][A-Z0-9-]{5,79}\b/gi) ?? [];
    const stable = [...new Set(tokens.filter((token) =>
      /[A-Z]/i.test(token) && (token.match(/\d/g)?.length ?? 0) >= 3 &&
      !/(?:token|secret|signature|bearer|eyJ[A-Za-z0-9_-]{20,})/i.test(token)
    ))];
    return stable.length === 1 ? stable[0] : undefined;
  };
  const metadataForElement = (element: Element): InvoiceMetadataEvidence[] => {
    const row = rowOf(element);
    if (!row) return [];
    const table = contextRootOf(row);
    const cells = Array.from(row.querySelectorAll(semanticPolicy.cellSelector));
    if (!cells.length) return [];
    const headers: string[] = [];
    if (table) {
      for (const headerRow of Array.from(table.querySelectorAll(semanticPolicy.headerRowSelector)).slice(0, 5)) {
        const found = Array.from(headerRow.querySelectorAll(semanticPolicy.headerCellSelector));
        if (found.length >= cells.length) {
          for (let index = 0; index < cells.length; index += 1) headers[index] = normalize(found[index]?.textContent, 120);
          break;
        }
      }
    }
    for (let index = 0; index < cells.length; index += 1) {
      headers[index] ||= normalize(
        cells[index].getAttribute("aria-label") ||
        cells[index].getAttribute("data-label") ||
        cells[index].getAttribute("data-title"),
        120,
      );
    }
    const claim: InvoiceMetadataEvidence = { source: "dom-row", confidence: "high" };
    for (let index = 0; index < cells.length; index += 1) {
      const header = headers[index].toLowerCase();
      const cell = cells[index];
      const text = normalize(cell.textContent, 240);
      if (!header || !text) continue;
      if (
        !claim.invoiceNumber &&
        documentNumberHeader.test(header)
      ) claim.invoiceNumber = text;
      else if (
        !claim.issuedAt && !/(?:due|paid|period|service|subscription|renew)/i.test(header) &&
        /(?:invoice|receipt|issue|issued|created)?\s*date/i.test(header)
      ) claim.issuedAt = structuredDate(cell, text);
      else if (!claim.total && /^(?:total|amount|gross|invoice amount|amount paid|paid)$/i.test(header)) {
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
    claim.invoiceNumber ||= rowInvoiceToken(row);
    return Object.keys(claim).length > 2 ? [claim] : [];
  };
  const stableMaterial = (element: Element, evidence: InvoiceMetadataEvidence[]): string | undefined => {
    const row = rowOf(element) ?? boxOf(element);
    if (!row) return undefined;
    const stableAttributes = (candidate: Element): string[] => [
      "data-invoice-id",
      "data-receipt-id",
      "data-document-id",
      "data-row-id",
    ].flatMap((name) => {
      const value = normalize(candidate.getAttribute(name), 160);
      return value && !/(?:token|secret|signature|bearer|eyJ[A-Za-z0-9_-]{20,})/i.test(value)
        ? [`${name}=${value}`]
        : [];
    });
    const attributes = [...stableAttributes(row), ...stableAttributes(element)];
    const explicitAttribute = attributes[0];
    const invoiceNumber = evidence.find((claim) => claim.invoiceNumber)?.invoiceNumber ?? rowInvoiceToken(row);
    const datedAmount = evidence.find((claim) =>
      claim.issuedAt && claim.total && claim.currency);
    // Action labels and row position can change between schedules. They may
    // admit a control but cannot identify its invoice. A single invoice-shaped
    // token inside an invoice row is accepted when a virtualized grid separates
    // its header from its cells; multiple plausible tokens remain ambiguous.
    // Use the strongest available identity alone so optional lower-priority
    // evidence cannot make the digest drift between schedules.
    // Collisions are rejected below rather than disambiguated by position.
    if (explicitAttribute) return explicitAttribute;
    if (invoiceNumber) return `invoice=${normalize(invoiceNumber, 160)}`;
    if (datedAmount) {
      return `date=${datedAmount.issuedAt}\u0001total=${datedAmount.total}\u0001currency=${datedAmount.currency}`;
    }
    return undefined;
  };
  const digest = async (value: string): Promise<string> => {
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
    return [...bytes.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  };
  const directUrl = (element: HTMLElement): string | undefined => {
    const raw = element.getAttribute("data-href") || element.getAttribute("data-url") ||
      (element instanceof HTMLAnchorElement ? element.href : "");
    if (!raw) return undefined;
    try {
      const url = new URL(raw, location.href);
      if (
        url.protocol !== "https:" || url.username || url.password ||
        !allowed.has(url.origin)
      ) return undefined;
      url.hash = "";
      return url.toString();
    } catch {
      return undefined;
    }
  };
  const capturePdfBlob = async (blob: Blob): Promise<string | undefined> => {
    if (blob.size === 0 || blob.size > 8 * 1024 * 1024) return undefined;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return undefined;
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 32_768) {
      binary += String.fromCharCode(...bytes.subarray(offset, Math.min(bytes.length, offset + 32_768)));
    }
    return `data:application/pdf;base64,${btoa(binary)}`;
  };
  const controls = await waitForControls();
  if (Date.now() >= deadline) return { ok: false, code: "document_action_timeout", replay: replayTrace() };
  if (looksLoggedOut()) return { ok: false, code: "auth_expired", replay: replayTrace() };
  if (looksChallenged()) return { ok: false, code: "blocked_or_challenged", replay: replayTrace() };

  const candidates: Array<{
    control: HTMLElement;
    actionId?: string;
    vendorInvoiceId?: string;
    url?: string;
    evidence: InvoiceMetadataEvidence[];
  }> = [];
  for (const control of controls.slice(0, 500)) {
    const evidence = metadataForElement(control);
    const url = directUrl(control);
    if (url) {
      candidates.push({ control, url, evidence });
      continue;
    }
    const material = stableMaterial(control, evidence);
    if (!material) {
      candidates.push({ control, evidence });
      continue;
    }
    const actionId = await digest(material);
    candidates.push({
      control,
      actionId,
      vendorInvoiceId: `semantic-${actionId}`,
      evidence,
    });
  }

  const counts = new Map<string, number>();
  for (const candidate of candidates) {
    if (candidate.actionId) counts.set(candidate.actionId, (counts.get(candidate.actionId) ?? 0) + 1);
  }
  if (operation.kind === "enumerate") {
    const directDocuments = candidates.flatMap((candidate) =>
      candidate.url ? [{ url: candidate.url, evidence: candidate.evidence }] : []);
    const stableActions = candidates.filter((candidate) =>
      candidate.actionId && candidate.vendorInvoiceId && counts.get(candidate.actionId) === 1);
    const actions = stableActions.slice(0, Math.max(1, Math.min(12, operation.maximumActions))).map((candidate) => ({
      actionId: candidate.actionId!,
      vendorInvoiceId: candidate.vendorInvoiceId!,
      evidence: candidate.evidence,
    }));
    const unstableItems = candidates.filter((candidate) =>
      !candidate.url && !candidate.actionId).length;
    const ambiguousItems = candidates.filter((candidate) =>
      candidate.actionId && (counts.get(candidate.actionId) ?? 0) > 1).length;
    const unresolvedItems = candidates.length - directDocuments.length - actions.length;
    return {
      ok: true,
      kind: "enumeration",
      directDocuments,
      actions,
      observedItems: candidates.length || (sectionObserved ? 1 : 0),
      resolvedItems: directDocuments.length + actions.length,
      unresolvedItems: Math.max(0, unresolvedItems),
      unstableItems,
      ambiguousItems,
      truncated: stableActions.length > actions.length,
      navigationSteps,
      sectionObserved,
      replay: replayTrace(),
    };
  }

  const matches = candidates.filter((candidate) => candidate.actionId === operation.actionId);
  if (matches.length !== 1) {
    return { ok: false, code: matches.length ? "document_action_ambiguous" : "unstable_action_identity", replay: replayTrace() };
  }
  const candidate = matches[0];
  if (candidate.control instanceof HTMLAnchorElement && candidate.control.href) {
    let target: URL;
    try { target = new URL(candidate.control.href, location.href); } catch {
      return { ok: false, code: "action_failed", replay: replayTrace() };
    }
    if (target.protocol === "blob:" && target.origin === location.origin) {
      const captured = await window.fetch(target.toString())
        .then((response) => response.blob())
        .then((blob) => capturePdfBlob(blob))
        .catch(() => undefined);
      return captured
        ? { ok: true, kind: "inline_pdf", dataUrl: captured }
        : { ok: false, code: "action_failed", replay: replayTrace() };
    }
  }
  if (
    candidate.url || !visible(candidate.control) || candidate.control.closest("form") ||
    unsafe.test(labelOf(candidate.control))
  ) return { ok: false, code: "document_action_ambiguous", replay: replayTrace() };
  const observer = actionObserver();
  if (
    typeof observer?.beginDocumentAction !== "function" ||
    typeof observer.snapshotActionDocuments !== "function" ||
    typeof observer.endDocumentAction !== "function"
  ) return { ok: false, code: "action_failed", replay: replayTrace() };
  observer.beginDocumentAction();
  try {
    candidate.control.click();
    const actionDeadline = Math.min(deadline, Date.now() + 2_500);
    let documents: string[] = [];
    while (Date.now() < actionDeadline) {
      documents = await Promise.race([
        Promise.resolve(observer.snapshotActionDocuments()),
        new Promise<string[]>((resolve) => setTimeout(() => resolve([]), 800)),
      ]);
      if (documents.length) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    documents = await Promise.resolve(observer.snapshotActionDocuments());
    const unique = [...new Set(documents)].slice(0, 3);
    if (unique.length !== 1) {
      return { ok: false, code: unique.length > 1 ? "document_action_ambiguous" : "document_action_timeout", replay: replayTrace() };
    }
    const value = unique[0];
    if (value.startsWith("data:application/pdf;base64,JVBER")) {
      return { ok: true, kind: "inline_pdf", dataUrl: value };
    }
    let url: URL;
    try { url = new URL(value); } catch { return { ok: false, code: "action_failed", replay: replayTrace() }; }
    if (url.protocol !== "https:" || url.username || url.password) return { ok: false, code: "action_failed", replay: replayTrace() };
    url.hash = "";
    return { ok: true, kind: "url", url: url.toString() };
  } catch {
    return { ok: false, code: "action_failed", replay: replayTrace() };
  } finally {
    observer.endDocumentAction();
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
      return !element.hidden && element.getAttribute("aria-hidden") !== "true" &&
        style.display !== "none" && style.visibility !== "hidden" &&
        Number(style.opacity) !== 0 && bounds.width >= 2 && bounds.height >= 2;
    });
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
    return undefined;
  }

  function validCalendarDate(year: number, month: number, day: number): string | undefined {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      year < 2000 || year > 2100 || date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day
    ) return undefined;
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  function displayedAmount(text: string): { total: string; currency?: string } | undefined {
    const explicitCode = text.match(/\b[A-Za-z]{3}\b/)?.[0]?.toUpperCase();
    const symbolCurrency = text.includes("€") ? "EUR" : text.includes("£") ? "GBP" : undefined;
    const currency = explicitCode && /^[A-Z]{3}$/.test(explicitCode) ? explicitCode : symbolCurrency;
    let numeric = text.replace(/\b[A-Za-z]{3}\b/g, "").replace(/[€£$¥]/g, "")
      .replace(/[\s\u00a0']/g, "").trim();
    if (!/^-?[\d.,]+$/.test(numeric)) return undefined;
    const comma = numeric.lastIndexOf(",");
    const dot = numeric.lastIndexOf(".");
    if (comma >= 0 && dot >= 0) {
      const decimal = comma > dot ? "," : ".";
      numeric = numeric.replace(decimal === "," ? /\./g : /,/g, "").replace(decimal, ".");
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

/** Self-contained continuation operation; it is called only through the
 * controller's action-scoped side-effect guard. */
export async function advanceDomPageInPage(
  documentSelector: string,
  allowScroll: boolean,
  labelPattern: string,
  changeTimeoutMs: number,
  pageFrameSelector: string,
): Promise<DomAdvanceResult> {
  const label = new RegExp(labelPattern, "i");
  const documentElements = Array.from(document.querySelectorAll(documentSelector)).slice(0, 500);
  const fingerprint = (): string => {
    const elements = Array.from(document.querySelectorAll(documentSelector)).slice(0, 500);
    const roots = [...new Set(elements.map((element) =>
      element.closest('tr,[role="row"],li,[role="listitem"],article') ?? element))];
    return [
      `${location.pathname}${location.search}`,
      ...roots.map((root) => (root.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 320)).sort(),
    ].join("\n");
  };
  const before = fingerprint();
  const documentNext = document.querySelector<HTMLLinkElement>('link[rel~="next"][href]');
  if (documentNext?.href) return { kind: "navigate", url: documentNext.href };
  const visible = (element: Element): element is HTMLElement => {
    if (!(element instanceof HTMLElement) || element.closest("form")) return false;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
  };
  const isContinuation = (element: Element): boolean => {
    if (!visible(element) || element.hasAttribute("disabled") || element.getAttribute("aria-disabled") === "true") return false;
    const text = (element.getAttribute("aria-label") || element.textContent || "").replace(/\s+/g, " ").trim();
    if (element.getAttribute("rel")?.split(/\s+/).includes("next") || label.test(text)) return true;
    // "1 2 3 ›": an arrow is a next page only as a link beside page numbers.
    if (!(element instanceof HTMLAnchorElement) || !/^[›»→>]$/.test(text)) return false;
    let pager = element.parentElement;
    for (let depth = 0; pager && depth < 3; depth += 1, pager = pager.parentElement) {
      if (Array.from(pager.querySelectorAll("a,span,button")).some((each) => /^\d{1,3}$/.test((each.textContent ?? "").trim()))) return true;
    }
    return false;
  };
  // The pager usually sits beside the list, not in it. Widen from the documents
  // outwards, so the control nearest to them wins over another "Next" on the page.
  let control: Element | undefined;
  let regions = [...new Set(documentElements.map((element) =>
    element.closest('table,[role="table"],[role="list"],section,main') ?? element.parentElement)
    .filter((element): element is Element => Boolean(element)))];
  if (!regions.length) regions = [document.documentElement];
  while (regions.length && !control) {
    control = regions.flatMap((region) => Array.from(region.querySelectorAll('a,button,[role="button"]'))).find(isContinuation);
    regions = [...new Set(regions.map((region) => region.parentElement).filter((element): element is HTMLElement => Boolean(element)))];
  }
  if (control instanceof HTMLAnchorElement) {
    const raw = control.getAttribute("href");
    if (raw && raw !== "#") {
      try {
        const next = new URL(raw, location.href);
        if (next.protocol !== "https:") return { kind: "failed" };
        return { kind: "navigate", url: next.toString() };
      } catch {
        return { kind: "failed" };
      }
    }
  }
  if (control instanceof HTMLElement) {
    control.click();
    return (await waitForDocumentChange(before)) ? { kind: "advanced" } : { kind: "failed" };
  }
  if (allowScroll) {
    // Long lists often scroll inside their own box and hold only the rows in view.
    const boxes = new Set<Element>();
    for (const element of documentElements) {
      for (let box = element.parentElement; box && box !== document.body && box !== document.documentElement; box = box.parentElement) {
        if (box.scrollHeight > box.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(box).overflowY)) boxes.add(box);
      }
    }
    for (const box of boxes) {
      while (box.scrollTop + box.clientHeight < box.scrollHeight - 2) {
        const from = box.scrollTop;
        box.scrollTop = from + Math.max(40, box.clientHeight * 0.8);
        if (box.scrollTop === from) break;
        if (await waitForDocumentChange(before, 400)) return { kind: "advanced" };
      }
    }
  }
  if (!allowScroll) return exhausted();
  if (document.documentElement.scrollHeight <= window.innerHeight + 20) {
    // Nothing to scroll yet. The page may still be fetching the rows that fill the window.
    return (await waitForDocumentChange(before, 1_000)) ? { kind: "advanced" } : exhausted();
  }
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "auto" });
  return (await waitForDocumentChange(before)) ? { kind: "advanced" } : exhausted();

  /** The path ended. Name what the page offers beside it. */
  function exhausted(): DomAdvanceResult {
    const unseen = new Set<UnseenPart>();
    const isYear = (text: string) => /^(?:19|20)\d\d$/.test(text);
    for (const picker of Array.from(document.querySelectorAll('select,[role="combobox"],[aria-haspopup="listbox"]')).slice(0, 40)) {
      if (!visible(picker) || picker.closest(pageFrameSelector)) continue;
      const options = picker instanceof HTMLSelectElement ? Array.from(picker.options) : [];
      if (picker instanceof HTMLSelectElement && options.length < 2) continue;
      const chosen = picker instanceof HTMLSelectElement ? picker.options[picker.selectedIndex] : undefined;
      // The widest choice is already on the page.
      if (chosen && /^(?:all|any|\*)$/i.test(chosen.value)) continue;
      const texts = options.length ? options.map((option) => option.text.trim()) : [(picker.textContent ?? "").trim()];
      const name = `${picker.getAttribute("aria-label") ?? ""} ${picker.getAttribute("name") ?? ""} ${picker.id}`;
      if (texts.every(isYear)) unseen.add("year");
      else if (/account|organi[sz]ation|workspace|company|team|konto|företag|kunde/i.test(name)) unseen.add("account");
      else if (/date|period|month|quarter|range|datum|dato|päivä|fecha/i.test(name) || texts.some((text) => /\d/.test(text))) unseen.add("period");
      else unseen.add("filter");
    }
    // A closed section named by its year holds rows that were never on the page.
    for (const section of Array.from(document.querySelectorAll('[aria-expanded="false"],details:not([open]) > summary')).slice(0, 100)) {
      if (visible(section) && !section.closest(pageFrameSelector) && isYear((section.textContent ?? "").trim())) unseen.add("year");
    }
    // "1-10 of 23", in any language. A year there is a date, not a count.
    const counted = /(\d+)\s*[-\u2013]\s*(\d+)\s+\p{L}+\s+(\d+)/gu;
    for (const match of (document.body?.innerText ?? "").slice(0, 20_000).matchAll(counted)) {
      const [from, to, total] = match.slice(1).map(Number);
      if (from <= to && to < total && !(total >= 1990 && total <= 2100)) unseen.add("total");
    }
    return { kind: "exhausted", ...(unseen.size ? { unseen: [...unseen] } : {}) };
  }

  function waitForDocumentChange(previous: string, limitMs = changeTimeoutMs): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      let quietTimer: ReturnType<typeof setTimeout> | undefined;
      const finish = (changed: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (quietTimer) clearTimeout(quietTimer);
        observer.disconnect();
        resolve(changed);
      };
      const observer = new MutationObserver(() => {
        if (fingerprint() === previous) return;
        if (quietTimer) clearTimeout(quietTimer);
        quietTimer = setTimeout(() => finish(fingerprint() !== previous), 200);
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        characterData: true,
        attributeFilter: ["href", "data-href", "data-url", "aria-busy"],
      });
      const timer = setTimeout(
        () => finish(fingerprint() !== previous),
        Math.max(250, Math.min(5_000, limitMs)),
      );
    });
  }
}

export function parseDomAdvanceResult(value: unknown): DomAdvanceResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("supplier continuation result is invalid");
  }
  const raw = value as Record<string, unknown>;
  if (raw.kind === "advanced" || raw.kind === "failed") return { kind: raw.kind };
  if (raw.kind === "exhausted") {
    const unseen = Array.isArray(raw.unseen) ? UNSEEN_PARTS.filter((part) => (raw.unseen as unknown[]).includes(part)) : [];
    return { kind: "exhausted", ...(unseen.length ? { unseen } : {}) };
  }
  if (raw.kind === "navigate" && typeof raw.url === "string" && raw.url.length <= 1_200) {
    let url: URL;
    try { url = new URL(raw.url); } catch { throw new Error("supplier continuation result is invalid"); }
    if (url.protocol === "https:" && !url.username && !url.password) return { kind: "navigate", url: url.toString() };
  }
  throw new Error("supplier continuation result is invalid");
}
