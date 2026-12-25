/**
 * Service-worker entry point — the extension's only long-lived wiring.
 *
 * It does no business logic itself; it routes browser events to the collector
 * and the persistent side panel:
 *   - onInstalled / onStartup → make sure the sync alarm exists
 *   - onAlarm                 → run every connected vendor
 *   - onMessage               → handle popup commands
 *   - notifications.onClicked → open the vendor login on a "reconnect" nudge
 */
import { isLifecycleRunnable } from "../../../src/vendors/lifecycle";
import { recordBlockedRun, runDiscoveredCandidate } from "./collector";
import { getScheduleInfo, isSyncAlarm, setSyncSchedule } from "./scheduler";
import { requestSync } from "./sync-coordinator";
import { hasHostPermissions, missingHostPermissions, revokeHostPermissions, vendorPermissionOrigins } from "./permissions";
import { notifyReconnect, openLoginFor } from "./notifications";
import {
  addIgdrasilDestination,
  clearSeenForSource,
  clearLedgerForVendor,
  getConnections,
  getDestination,
  getDestinations,
  getLedger,
  hasAnyDestination,
  igdrasilDestinationId,
  removeConnection,
  setConnectionDestination,
  setLocalDestination,
  upsertConnection,
  type DestinationId,
} from "./storage";
import {
  clearHostToken,
  connectedCompanyIds,
  initializeHostTokenStorage,
  setHostToken,
} from "./auth";
import { migrateLegacyDestination } from "./destination-migration";
import {
  igdrasilRefusal,
  igdrasilRefusalLabel,
  igdrasilRequestType,
  parseIgdrasilAppRequest,
  IGDRASIL_CONNECT_PROTOCOL,
  type IgdrasilAppResponse,
  type IgdrasilConnectedCompany,
} from "../../../src/ingest/igdrasil-protocol";
import { clearFilesystemDeliveryJournalForSource } from "./filesystem-sink";
import { clearPendingConnect, getPendingConnect, setPendingConnect } from "./pending-connect";
import { clearRememberedRoutes, listRememberedRoutes, recordRouteMiss, rememberSupplierRoute } from "./discovery-route-memory";
import { configureSidePanelAction } from "./side-panel";
import {
  consumeIgdrasilConnectIntent,
  createIgdrasilConnectIntent,
  validateIgdrasilConnectIntent,
} from "./igdrasil-connect-intent";
import type { FeedbackReview, LiveAcceptanceSnapshot, Message, Response, SourceView } from "./messaging";
import pkg from "../../../package.json";
import { buildCollectorDiagnostic, type CollectorDiagnostic } from "./diagnostics";
import {
  createFeedbackReport, deliverPendingFeedback, discardPendingFeedback, feedbackStatus,
  normalizeFeedbackNote, pendingFeedback, pendingFeedbackDecision, queueFeedback, sanitizeFeedbackReport,
  type FeedbackKind, type FeedbackReport,
} from "./feedback";
import { buildCollectionIssueReport, buildDiscoveryIssueReport } from "./issue-report";
import type { DiscoveryDiagnosticV1 } from "./discovery-diagnostic";
import { discoverSupplierInTab, removeStaleDiscoveryObserverRegistration, SupplierDiscoveryError } from "./discovery";
import type { ExplorationCheckpoint, ExplorationMode } from "./discovery-explorer";
import {
  beginSupplierDiscovery,
  beginSupplierDiscoveryConnect,
  cancelSupplierDiscovery,
  checkpointSupplierDiscovery,
  clearSupplierDiscovery,
  completeSupplierDiscovery,
  continueSupplierDiscovery,
  DISCOVERY_FAILURE_MESSAGES,
  failSupplierDiscovery,
  getPendingSupplierDiscoveryConnect,
  getPendingSupplierDiscoveryDiagnostic,
  getSupplierDiscoveryDiagnostic,
  getSupplierDiscoveryStatus,
  markSupplierDiscoveryScanning,
  restoreSupplierDiscoveryPreview,
  requireSupplierDiscoveryDocumentOrigins,
  setSupplierDiscoveryPreview,
} from "./discovery-state";
import {
  assertDiscoveredSupplierCapacity,
  DiscoveredSupplierCapacityError,
  getDiscoveredSupplier,
  removeDiscoveredSupplier,
  upsertDiscoveredSupplier,
} from "./discovered-suppliers";
import { listCollectorSources, resolveCollectorSource } from "./source-catalog";
import { COLLECTOR_RUNTIME_IDENTITY, formatCollectorRuntimeIdentity } from "./collector-runtime-identity";
import { operationalOutcomeLabel } from "../../../src/core/errors";
import { replayPlanKindForRecipe, requiredCandidateOrigins, safeEntryUrl } from "../../../src/core/discovery";
import { isPublicHostname } from "../../../src/core/origin-policy";
import { collectFirstWorkingCandidate } from "./discovery-candidates";
import { withCandidateVerification } from "./discovery-diagnostic";
import { canContinueSupplierDiscovery } from "./discovery-continuation";
import { CollectionRunCoordinator } from "../../../src/core/concurrency";
import { isIgdrasilApiBase } from "../../../src/ingest/igdrasil-sink";
import { disconnectIgdrasil } from "./igdrasil-disconnect";
import { removeStaleNativeDownloadGuards } from "./document-action-controller";
import { parseLiveAcceptanceSnapshot } from "../../../src/core/live-acceptance";

console.info(`[collector] ready ${formatCollectorRuntimeIdentity()}`);
void initializeHostTokenStorage().catch((error: unknown) => {
  // Credential operations fail closed until Chrome confirms this access level.
  console.error("[collector] credential storage hardening failed", error instanceof Error ? error.name : "error");
});
void removeStaleNativeDownloadGuards().catch((error: unknown) => {
  console.error("[collector] native download guard recovery failed", error instanceof Error ? error.name : "error");
});
// One-time and idempotent. A profile that cannot be migrated keeps its
// connections and shows a destination that needs reconnecting; it must never
// take the worker down with it.
void migrateLegacyDestination()
  .then((result) => {
    if (result.migrated) {
      console.info(`[collector] migrated ${result.boundVendorIds.length} supplier binding(s) to the destination map`);
    }
  })
  .catch((error: unknown) => {
    console.error("[collector] destination migration failed", error instanceof Error ? error.name : "error");
  });

const collectionRuns = new CollectionRunCoordinator();

chrome.runtime.onInstalled.addListener(() => {
  void resumeScheduledSync().catch((error) => {
    console.error("[collector] schedule initialization failed", error instanceof Error ? error.name : "unknown");
  });
  void removeStaleDiscoveryObserverRegistration();
  void configureSidePanelAction();
});
chrome.runtime.onStartup.addListener(() => {
  void resumeScheduledSync().catch((error) => {
    console.error("[collector] startup sync recovery failed", error instanceof Error ? error.name : "unknown");
  });
  void removeStaleDiscoveryObserverRegistration();
  void configureSidePanelAction();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (isSyncAlarm(alarm.name)) void resumeScheduledSync().catch((error) => {
    console.error("[collector] scheduled sync failed", error instanceof Error ? error.name : "unknown");
  });
});

async function resumeScheduledSync(): Promise<void> {
  await collectionRuns.runScheduled(() => requestSync({ trigger: "startup" }));
}

void resumeScheduledSync().catch((error) => {
  console.error("[collector] worker sync recovery failed", error instanceof Error ? error.name : "unknown");
});

chrome.notifications.onClicked.addListener((id) => {
  if (id.startsWith("reconnect:")) {
    void resolveCollectorSource(id.slice("reconnect:".length)).then((source) => {
      if (source) openLoginFor(source.recipe);
    });
  }
});

// Finish a fresh, validated handoff in the worker so connection setup does not
// depend on any extension-page JavaScript context surviving the browser-owned
// permission dialog. The side panel itself remains visible throughout.
chrome.permissions.onAdded.addListener((permissions) => {
  if (permissions.origins?.length) {
    void (async () => {
      const completed = await completePendingConnect(permissions.origins!);
      const discovered = await completePendingDiscoveryPermission(permissions.origins!);
      if (completed || discovered) console.info("[collector] permission handoff completed");
    })().catch((error) => {
      console.error("[collector] pending vendor connection failed", error);
    });
  }
});

chrome.runtime.onMessage.addListener(
  (message: Message | unknown, sender, sendResponse) => {
    // Connect handshake relayed by the bridge content script on the Igdrasil origin.
    if (igdrasilRequestType(message)) {
      handleAppRequest(message, sender)
        .then(sendResponse)
        // A thrown error must not leak internals into a page-visible string.
        .catch(() => sendResponse(igdrasilRefusal("invalid_request")));
      return true;
    }
    // Consumer commands are accepted only from an extension page (the popup),
    // never from a content script running in a web tab.
    if (!isTrustedExtensionPage(sender)) {
      sendResponse({ ok: false, error: "untrusted sender" } satisfies Response);
      return false;
    }
    handle(message as Message)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err) } satisfies Response));
    return true; // keep the channel open for the async response
  },
);

function isTrustedExtensionPage(sender: chrome.runtime.MessageSender): boolean {
  const ownOrigin = `chrome-extension://${chrome.runtime.id}/`;
  return sender.id === chrome.runtime.id && typeof sender.url === "string" && sender.url.startsWith(ownOrigin);
}

// --- Connect handshake (relayed by the bridge content script) ----------------
// The bridge (`connect-bridge.ts`) runs only on the Igdrasil origin; we STILL
// re-validate here that the message came from OUR content script on an
// allow-listed origin before touching a token — defense in depth.
const ALLOWED_CONNECT_ORIGINS = new Set(["https://accounting.igdrasil.se"]);

/**
 * Every page-supplied message is narrowed field by field before it is used.
 *
 * The v1 predicate checked `.type` and then asserted the whole union, so the
 * compiler believed attacker-supplied page data was `string`; the runtime
 * `typeof` checks that made that safe were convention, not enforcement. A
 * payload that does not narrow is refused with `invalid_request` — which is
 * also how a v1-shaped connect (session JWT, no state) is turned away.
 */
async function handleAppRequest(
  message: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<IgdrasilAppResponse> {
  // It must be OUR own content script, running on an allow-listed page origin.
  if (sender.id !== chrome.runtime.id) return igdrasilRefusal("origin_not_allowed");
  if (!sender.origin || !ALLOWED_CONNECT_ORIGINS.has(sender.origin)) return igdrasilRefusal("origin_not_allowed");

  const request = parseIgdrasilAppRequest(message);
  if (!request) return igdrasilRefusal("invalid_request");

  switch (request.type) {
    case "igdrasil:prepare": {
      const intent = await createIgdrasilConnectIntent();
      return { ok: true, protocol: IGDRASIL_CONNECT_PROTOCOL, state: intent.state };
    }
    case "igdrasil:validate": {
      const valid = await validateIgdrasilConnectIntent(request.state);
      return valid
        ? { ok: true, protocol: IGDRASIL_CONNECT_PROTOCOL }
        : igdrasilRefusal("intent_expired");
    }
    case "igdrasil:connect": {
      const { token, companyId, companyName, apiBaseUrl, state, expiresAt } = request;
      if (!isIgdrasilApiBase(apiBaseUrl)) return igdrasilRefusal("backend_not_allowed");
      // Connecting a company the profile ALREADY holds re-establishes it, and
      // must: the token endpoint is an upsert (`ON CONFLICT (company_id) DO
      // UPDATE SET token_hash = …`), so by the time this message arrives the
      // server has already rotated the credential. Refusing here would leave
      // the extension holding a token the server no longer recognizes, and
      // every ingest for that company would 401. It is also the only way back
      // from a revoked or expired connection.
      //
      // Supplier bindings are keyed by destination id, which does not change,
      // so nothing is rebound and nothing is re-delivered.
      if (!(await consumeIgdrasilConnectIntent(state))) return igdrasilRefusal("intent_expired");
      await setHostToken(companyId, token);
      try {
        await addIgdrasilDestination({
          endpoint: apiBaseUrl,
          companyId,
          companyName,
          ...(expiresAt === undefined ? {} : { expiresAt }),
        });
      } catch {
        // A credential with no destination can neither be used nor managed.
        await clearHostToken(companyId);
        return igdrasilRefusal("token_invalid");
      }
      return { ok: true, protocol: IGDRASIL_CONNECT_PROTOCOL };
    }
    case "igdrasil:status": {
      return { ok: true, protocol: IGDRASIL_CONNECT_PROTOCOL, companies: await connectedCompanies() };
    }
    case "igdrasil:disconnect": {
      const { unboundVendorIds: _unbound, ...result } = await disconnectIgdrasil(request.companyId);
      return result;
    }
  }
}

/**
 * The companies this profile can actually deliver to, with what each one is
 * carrying. A destination without its credential is not reported as connected:
 * the web app would otherwise show a working connection that cannot upload.
 */
async function connectedCompanies(): Promise<IgdrasilConnectedCompany[]> {
  const [destinations, connections, companyIds] = await Promise.all([
    getDestinations(),
    getConnections(),
    connectedCompanyIds(),
  ]);
  const held = new Set(companyIds);
  const companies: IgdrasilConnectedCompany[] = [];
  for (const [destinationId, destination] of Object.entries(destinations)) {
    if (!destination) continue;
    // A destination retired by a refused credential is STILL a company this
    // profile holds. Omitting it left the accounting app unable to show — let
    // alone repair — the one connection that actually needed attention.
    if (destination.kind === "filesystem") continue;
    const needsReconnect = destination.kind === "unavailable";
    const { companyId } = destination;
    if (!companyId || !held.has(companyId)) continue;
    const bound = Object.values(connections).filter((connection) => connection.destinationId === destinationId);
    // Inactivity is measured from what this profile actually delivered. The
    // credential's expiry cannot serve: the server slides it on every ingest
    // and has no channel to tell the extension, so a busy company would look
    // idle on the day its original 90 days ran out.
    const lastCollectedAt = bound
      .map((connection) => connection.lastNewInvoiceAt ?? 0)
      .reduce((latest, value) => Math.max(latest, value), 0);
    companies.push({
      companyId,
      companyName: destination.companyName ?? companyId,
      supplierCount: bound.length,
      ...(destination.kind === "igdrasil" && destination.expiresAt ? { expiresAt: destination.expiresAt } : {}),
      ...(lastCollectedAt > 0 ? { lastCollectedAt } : {}),
      ...(needsReconnect ? { needsReconnect: true as const } : {}),
    });
  }
  return companies.sort((left, right) => left.companyName.localeCompare(right.companyName));
}

const FEEDBACK_REVIEW_KEY = "feedback.review.v1";
let feedbackInFlight: Promise<Response> | null = null;

async function currentVendorDiagnostic(vendorId: string): Promise<CollectorDiagnostic | null> {
  const source = await resolveCollectorSource(vendorId);
  const connection = (await getConnections())[vendorId];
  if (!source && !connection) return null;
  return buildCollectorDiagnostic({
    vendorId,
    collectorVersion: pkg.version,
    lifecycleRevision: source?.lifecycle?.recipeRevision ?? (source ? "local-discovery-v1" : "source-unavailable"),
    runtime: {
      discoveryEngine: COLLECTOR_RUNTIME_IDENTITY.discoveryEngine,
      documentAcquisition: COLLECTOR_RUNTIME_IDENTITY.documentAcquisition,
    },
    connection,
  });
}

function feedbackReview(draftId: string, kind: FeedbackKind, diagnostic: FeedbackReport["diagnostic"]): FeedbackReview {
  if (diagnostic.schema === "ratatosk.discovery-diagnostic.v11") {
    return {
      draftId, kind, siteOrVendor: diagnostic.site,
      build: diagnostic.runtime.collectorVersion,
      summary: `${diagnostic.result}; ${diagnostic.pages.attempted} pages checked; ${diagnostic.candidates.retained} candidates retained`,
      fallback: buildDiscoveryIssueReport(diagnostic),
    };
  }
  return {
    draftId, kind, siteOrVendor: diagnostic.vendorId,
    build: diagnostic.collectorVersion,
    summary: `${diagnostic.outcomeCode}; ${diagnostic.lastRunEvidence?.failure?.stage ?? "unknown stage"}; ${diagnostic.counts.collected} collected`,
    fallback: buildCollectionIssueReport(diagnostic,
      kind === "missing_invoices" ? "missing_invoices" : kind === "wrong_document" ? "wrong_document" : "failure"),
  };
}

async function sendReviewedFeedback(draftId: string, note: string): Promise<Response> {
  try {
    const raw = (await chrome.storage.session.get(FEEDBACK_REVIEW_KEY))[FEEDBACK_REVIEW_KEY] as Record<string, unknown> | undefined;
    if (!raw || raw.draftId !== draftId || typeof raw.createdAt !== "number" ||
      Date.now() - raw.createdAt > 10 * 60_000 || Date.now() < raw.createdAt ||
      (raw.kind !== "discovery" && raw.kind !== "collection_failure" && raw.kind !== "missing_invoices" && raw.kind !== "wrong_document")) {
      return { ok: false, error: "Review this report again before sending." };
    }
    const cleanNote = normalizeFeedbackNote(note);
    const next = createFeedbackReport(raw.kind, raw.diagnostic as DiscoveryDiagnosticV1 | CollectorDiagnostic, cleanNote ?? "");
    const previous = await pendingFeedback();
    const decision = pendingFeedbackDecision(previous, next);
    if (decision === "blocked") {
      return { ok: false, error: "Another report is waiting. Retry or discard it in Settings before sending this one." };
    }
    if (decision === "replace") await queueFeedback(next);
    const feedbackSend = await deliverPendingFeedback();
    return feedbackSend ? { ok: true, feedbackSend } : { ok: false, error: "The report could not be sent." };
  } catch {
    return { ok: false, error: "Remove links, account numbers, or credentials from the note and try again." };
  }
}

async function handle(message: Message): Promise<Response> {
  switch (message.type) {
    case "listSources": {
      const connections = await getConnections();
      const sources: SourceView[] = await Promise.all((await listCollectorSources()).map(async (source) => {
        const connection = connections[source.recipe.id] ?? null;
        const hosts = vendorPermissionOrigins(source.recipe, connection);
        return {
          kind: source.kind,
          id: source.recipe.id,
          name: source.recipe.name,
          category: source.recipe.category,
          icon: source.presentationIcon ?? source.recipe.icon,
          hosts,
          missingHosts: connection ? await missingHostPermissions(hosts) : [],
          lifecycle: source.lifecycle,
          primaryOrigin: source.primaryOrigin,
          runnable: source.kind === "discovered" || Boolean(source.lifecycle && isLifecycleRunnable(source.lifecycle)),
          connection,
        };
      }));
      return { ok: true, sources };
    }

    case "getDestinations":
      return { ok: true, destinations: await getDestinations() };

    case "setLocalDestination":
      await setLocalDestination(message.destination);
      return { ok: true };

    case "bindSupplier": {
      const destination = await getDestination(message.destinationId);
      if (!destination) return { ok: false, error: "That destination is no longer available." };
      // A run in flight carries the destination it started with. Queue the
      // rebind behind it so one run can never be split across two companies.
      return collectionRuns.runInteractive(async () => {
        if (!(await getConnections())[message.vendorId]) return { ok: false, error: "That supplier is not connected." };
        await setConnectionDestination(message.vendorId, message.destinationId);
        const summary = await runConnectedVendor(message.vendorId);
        return { ok: true, summaries: [summary] };
      });
    }

    case "disconnectCompany": {
      const result = await disconnectIgdrasil(message.companyId);
      // A protocol code is for the accounting app to translate; the popup is a
      // user surface and must not print `revoke_failed` at somebody.
      if (!result.ok) return { ok: false, error: igdrasilRefusalLabel(result.code) };
      return { ok: true, unboundVendorIds: result.unboundVendorIds ?? [] };
    }

    case "beginIgdrasilConnect": {
      const intent = await createIgdrasilConnectIntent();
      return { ok: true, connectUrl: intent.url };
    }

    case "beginConnect": {
      const recipe = (await resolveCollectorSource(message.vendorId))?.recipe;
      if (!recipe) return { ok: false, error: "Unknown vendor." };
      if (!(await getDestination(message.destinationId))) {
        return { ok: false, error: "Choose a destination before connecting a vendor." };
      }
      const connection = (await getConnections())[recipe.id];
      await setPendingConnect(recipe.id, vendorPermissionOrigins(recipe, connection), message.destinationId);
      return { ok: true };
    }

    case "cancelConnect":
      await clearPendingConnect(message.vendorId);
      return { ok: true };

    case "completeConnect": {
      const pending = await getPendingConnect();
      if (!pending || pending.vendorId !== message.vendorId) {
        const connection = (await getConnections())[message.vendorId];
        return connection
          ? { ok: true, summaries: [] }
          : { ok: false, error: "The connection request expired. Select Connect again." };
      }
      return completeVendorConnect(message.vendorId);
    }

    case "connect": {
      // Kept for compatible callers; new popup flows use begin/complete so the
      // browser may safely destroy the popup during its permission prompt. It
      // can only re-run a supplier that already has a destination.
      return completeVendorConnect(message.vendorId);
    }

    case "disconnect": {
      // A run records its result into the connection at completion. Queue the
      // destructive lifecycle transition behind that run so it cannot recreate
      // a supplier the user just disconnected.
      return collectionRuns.runInteractive(async () => {
        const source = await resolveCollectorSource(message.vendorId);
        const recipe = source?.recipe;
        const connection = (await getConnections())[message.vendorId];
        await removeConnection(message.vendorId);
        if (source?.kind === "discovered") await removeDiscoveredSupplier(message.vendorId);
        if (recipe) await revokeUnusedPermissions(vendorPermissionOrigins(recipe, connection));
        return { ok: true };
      });
    }

    case "forgetVendorHistory":
      // Serialize the reset with collection so a finishing run cannot recreate
      // history immediately after the user clears it.
      return collectionRuns.runInteractive(async () => {
        const source = `ext:${message.vendorId}`;
        await Promise.all([
          clearSeenForSource(source),
          clearLedgerForVendor(message.vendorId),
          clearFilesystemDeliveryJournalForSource(source),
        ]);
        return { ok: true };
      });

    case "runNow": {
      if (message.vendorId) {
        await adoptActiveDiscoveredBillingRoute(message.vendorId);
        // Background contexts cannot open permission prompts. If a recipe gains
        // hosts, send the user back through Connect rather than silently failing.
        const recipe = (await resolveCollectorSource(message.vendorId))?.recipe;
        const connection = (await getConnections())[message.vendorId];
        if (recipe && !(await hasHostPermissions(vendorPermissionOrigins(recipe, connection)))) {
          await recordBlockedRun(message.vendorId, "manual", "host_permission_required");
          return { ok: false, error: "vendor access changed; reconnect this vendor" };
        }
        const summary = await collectionRuns.runInteractive(() => runConnectedVendor(message.vendorId!));
        return { ok: true, summaries: [summary] };
      }
      return { ok: true, summaries: await collectionRuns.runInteractive(() => requestSync({ trigger: "manual" })) };
    }

    case "getVendorDiagnostic": {
      const diagnostic = await currentVendorDiagnostic(message.vendorId);
      return diagnostic ? { ok: true, diagnostic } : { ok: false, error: "Unknown vendor." };
    }

    case "beginFeedbackReview": {
      try {
        const kind = message.kind;
        const diagnostic = kind === "discovery"
          ? await getSupplierDiscoveryDiagnostic()
          : typeof message.vendorId === "string" ? await currentVendorDiagnostic(message.vendorId) : null;
        if (!diagnostic) return { ok: false, error: "No diagnostic is available for review." };
        const safe = sanitizeFeedbackReport({
          schema: "ratatosk.feedback.v1", reportId: crypto.randomUUID(), kind, diagnostic,
        }).diagnostic;
        const draftId = crypto.randomUUID();
        await chrome.storage.session.set({ [FEEDBACK_REVIEW_KEY]: { draftId, kind, diagnostic: safe, createdAt: Date.now() } });
        return { ok: true, feedbackReview: feedbackReview(draftId, kind, safe) };
      } catch { return { ok: false, error: "The diagnostic could not be prepared for review." }; }
    }

    case "sendReviewedFeedback": {
      if (feedbackInFlight) return feedbackInFlight;
      feedbackInFlight = sendReviewedFeedback(message.draftId, message.note)
        .finally(() => { feedbackInFlight = null; });
      return feedbackInFlight;
    }

    case "retryFeedback": {
      if (feedbackInFlight) return feedbackInFlight;
      feedbackInFlight = deliverPendingFeedback()
        .then((feedbackSend) => feedbackSend
          ? { ok: true, feedbackSend } satisfies Response
          : { ok: false, error: "No report is waiting to send." } satisfies Response)
        .catch(() => ({ ok: false, error: "The report could not be retried." } satisfies Response))
        .finally(() => { feedbackInFlight = null; });
      return feedbackInFlight;
    }

    case "getFeedbackStatus":
      return { ok: true, feedbackStatus: await feedbackStatus() };

    case "discardFeedback":
      await discardPendingFeedback();
      return { ok: true, feedbackStatus: await feedbackStatus() };

    case "getLiveAcceptanceSnapshot": {
      const hostname = message.hostname.trim().toLowerCase();
      if (hostname !== message.hostname || !isPublicHostname(hostname) || !/^[a-f0-9]{32}$/.test(message.sessionNonce)) {
        return { ok: false, error: "Choose a valid supplier hostname." };
      }
      const discovery = await getSupplierDiscoveryStatus();
      const ledger = await getLedger();
      if (discovery.stage === "preview" && new URL(discovery.origin).hostname === hostname) {
        const snapshot: LiveAcceptanceSnapshot = {
          ...liveAcceptanceEnvelope(hostname, message.sessionNonce),
          stage: "preview",
          vendorId: discovery.vendorId,
          planCount: discovery.planCount,
          planKinds: [...discovery.planKinds],
          invoiceClueCount: discovery.candidateCount,
          baselineLedgerCount: ledger.filter((entry) => entry.vendorId === discovery.vendorId).length,
        };
        return { ok: true, acceptanceSnapshot: parseLiveAcceptanceSnapshot(snapshot) };
      }
      const source = (await listCollectorSources()).find((candidate) => {
        try { return new URL(candidate.primaryOrigin).hostname === hostname; } catch { return false; }
      });
      const connection = source ? (await getConnections())[source.recipe.id] : undefined;
      const destination = connection?.destinationId ? await getDestination(connection.destinationId) : undefined;
      if (
        !source || source.kind !== "discovered" || !connection || !connection.lastStatus ||
        !connection.lastAttemptAt || !destination || destination.kind === "unavailable"
      ) return { ok: false, error: "No completed discovered-supplier run is available for that hostname." };
      const snapshot: LiveAcceptanceSnapshot = {
        ...liveAcceptanceEnvelope(hostname, message.sessionNonce),
        stage: "connected",
        vendorId: source.recipe.id,
        selectedPlanKind: replayPlanKindForRecipe(source.recipe),
        destinationKind: destination.kind,
        destinationToken: await boundedIdentityToken(connection.destinationId!),
        run: {
          recordedAt: new Date(connection.lastAttemptAt).toISOString(),
          status: connection.lastStatus,
          acceptedCount: connection.lastCount ?? 0,
          actionCount: connection.lastDocumentActionCount ?? 0,
          ledgerCount: ledger.filter((entry) => entry.vendorId === source.recipe.id).length,
          pageOwnedDownloadDelta: connection.lastPageOwnedDownloadCount ?? 0,
        },
      };
      return { ok: true, acceptanceSnapshot: parseLiveAcceptanceSnapshot(snapshot) };
    }

    case "getDiscoveryStatus":
      return { ok: true, discovery: await getSupplierDiscoveryStatus() };

    case "getRouteMemory":
      return { ok: true, rememberedRoutes: Object.keys(await listRememberedRoutes()).length };

    case "clearRouteMemory":
      await clearRememberedRoutes();
      return { ok: true, rememberedRoutes: 0 };

    case "getDiscoveryDiagnostic": {
      const diagnostic = await getSupplierDiscoveryDiagnostic();
      return diagnostic
        ? { ok: true, discoveryDiagnostic: diagnostic }
        : { ok: false, error: "No discovery diagnostic is available." };
    }

    case "beginDiscovery": {
      return collectionRuns.runInteractive(async () => {
        const currentDiscovery = await getSupplierDiscoveryStatus();
        if (currentDiscovery.stage === "scanning" && currentDiscovery.origin === message.origin) return { ok: true };
        if (currentDiscovery.stage === "scanning") await cancelCurrentDiscovery();
        if (!(await hasAnyDestination())) return { ok: false, error: "Choose a destination before trying this supplier." };
        if ((await listCollectorSources()).some((source) => source.primaryOrigin === message.origin)) {
          await failSupplierDiscovery(undefined, DISCOVERY_FAILURE_MESSAGES.alreadySupported, [`${message.origin}/*`]);
          return { ok: false, error: DISCOVERY_FAILURE_MESSAGES.alreadySupported };
        }
        const tab = await chrome.tabs.get(message.tabId);
        if (!tab.active || !tab.url || new URL(tab.url).origin !== message.origin) {
          return { ok: false, error: "Open the supplier app in the active tab and try again." };
        }
        await beginSupplierDiscovery(message.tabId, message.origin);
        // Covers an already-granted origin and the narrow race where Chrome adds
        // permission just before the onAdded listener observes the durable state.
        if (await chrome.permissions.contains({ origins: [`${message.origin}/*`] })) void completeSupplierScan();
        return { ok: true };
      });
    }

    case "completeDiscovery":
      await completeSupplierScan();
      return { ok: true, discovery: await getSupplierDiscoveryStatus() };

    case "continueDiscovery": {
      const continuation = await continueSupplierDiscovery();
      if (!continuation) return { ok: false, error: "The deeper search is no longer available. Search again from the billing page." };
      if (!(await chrome.permissions.contains({ origins: [`${continuation.origin}/*`] }))) {
        await failSupplierDiscovery(continuation.runId, DISCOVERY_FAILURE_MESSAGES.pageChanged, [`${continuation.origin}/*`]);
        return { ok: false, error: "Supplier access changed. Reopen the billing page and search again." };
      }
      void completeSupplierScan();
      return { ok: true, discovery: await getSupplierDiscoveryStatus() };
    }

    case "cancelDiscovery":
      await cancelCurrentDiscovery();
      return { ok: true };

    case "dismissDiscovery":
      await clearSupplierDiscovery();
      return { ok: true };

    case "beginDiscoveryConnect": {
      if (!(await getDestination(message.destinationId))) {
        return { ok: false, error: "Choose a destination before collecting." };
      }
      const pending = await beginSupplierDiscoveryConnect(message.vendorId, message.destinationId);
      if (pending && await hasHostPermissions(requiredCandidateOrigins(pending.candidates))) void completeDiscoveredConnect(pending.candidates.id, pending.runId);
      return pending ? { ok: true } : { ok: false, error: "The discovery preview expired. Try the supplier again." };
    }

    case "completeDiscoveryConnect":
      return completeDiscoveredConnect(message.vendorId);

    case "cancelDiscoveryConnect":
      const pending = await getPendingSupplierDiscoveryConnect();
      if (pending) await restoreSupplierDiscoveryPreview(pending.runId);
      return { ok: true };

    case "getLedger":
      return { ok: true, ledger: await getLedger() };

    case "getSchedule":
      return { ok: true, schedule: await getScheduleInfo() };

    case "setSchedule":
      await setSyncSchedule(message.schedule);
      return { ok: true, schedule: await getScheduleInfo() };
  }
}

async function adoptActiveDiscoveredBillingRoute(vendorId: string): Promise<void> {
  const profile = await getDiscoveredSupplier(vendorId);
  if (!profile || profile.recipe.invoices.strategy !== "dom") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return;
  let observed: URL;
  try { observed = new URL(tab.url); } catch { return; }
  if (observed.origin !== profile.primaryOrigin || observed.search || observed.hash) return;
  if (!/(?:billing|invoice|receipt|statement)/i.test(observed.pathname)) return;
  let safe: string;
  try { safe = safeEntryUrl(observed.toString()); } catch { return; }
  if (safe !== observed.toString() || profile.recipe.invoices.list.open === safe) return;
  const updated = structuredClone(profile);
  updated.entryUrl = safe;
  if (updated.recipe.invoices.strategy === "dom") updated.recipe.invoices.list.open = safe;
  await upsertDiscoveredSupplier(updated);
}

async function refreshActiveDiscoveredSupplierRoute(vendorId: string): Promise<boolean> {
  await adoptActiveDiscoveredBillingRoute(vendorId);
  const profile = await getDiscoveredSupplier(vendorId);
  if (!profile || profile.recipe.invoices.strategy !== "dom") return false;
  const open = profile.recipe.invoices.list.open;
  if (/(?:billing|invoice|receipt|statement)/i.test(new URL(open).pathname)) return false;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined || !tab.url) return false;
  let active: URL;
  try { active = new URL(tab.url); } catch { return false; }
  if (active.origin !== profile.primaryOrigin) return false;
  try {
    const discovery = await discoverSupplierInTab(tab.id, profile.primaryOrigin, { mode: "fast" });
    const replacement = discovery.candidates.candidates.find((candidate) => candidate.id === profile.id);
    if (!replacement) return false;
    await upsertDiscoveredSupplier(replacement);
    return true;
  } catch (error) {
    console.info("[collector] connected supplier route refresh did not find a replacement", error instanceof Error ? error.name : "unknown");
    return false;
  }
}

async function runConnectedVendor(vendorId: string) {
  await adoptActiveDiscoveredBillingRoute(vendorId);
  const summary = (await requestSync({ trigger: "manual", vendorId }))[0]!;
  if (summary.failure?.stage !== "invoice_list") return summary;
  return await refreshActiveDiscoveredSupplierRoute(vendorId)
    ? requestSync({ trigger: "manual", vendorId }).then((summaries) => summaries[0]!)
    : summary;
}

function liveAcceptanceEnvelope(
  hostname: string,
  sessionNonce: string,
): Pick<LiveAcceptanceSnapshot, "schema" | "runtime" | "hostname" | "capturedAt" | "sessionNonce"> {
  return {
    schema: "ratatosk.live-acceptance-snapshot.v1",
    runtime: {
      collectorVersion: COLLECTOR_RUNTIME_IDENTITY.collectorVersion,
      discoveryRevision: COLLECTOR_RUNTIME_IDENTITY.discoveryEngine,
      acquisitionRevision: COLLECTOR_RUNTIME_IDENTITY.documentAcquisition,
    },
    hostname,
    capturedAt: new Date().toISOString(),
    sessionNonce,
  };
}

async function boundedIdentityToken(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...digest.slice(0, 12)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const connectionInFlight = new Map<string, Promise<Response>>();

async function completePendingConnect(addedOrigins: readonly string[]): Promise<boolean> {
  const pending = await getPendingConnect();
  if (!pending || !pending.origins.some((origin) => addedOrigins.includes(origin))) return false;

  const recipe = (await resolveCollectorSource(pending.vendorId))?.recipe;
  const connection = (await getConnections())[pending.vendorId];
  const expectedOrigins = recipe ? vendorPermissionOrigins(recipe, connection) : [];
  if (!recipe || !sameOrigins(pending.origins, expectedOrigins)) {
    await clearPendingConnect(pending.vendorId);
    return false;
  }
  if (!(await hasHostPermissions(expectedOrigins))) return false;
  await completeVendorConnect(recipe.id, pending.destinationId as DestinationId);
  return true;
}

function completeVendorConnect(vendorId: string, destinationId?: DestinationId): Promise<Response> {
  const existing = connectionInFlight.get(vendorId);
  if (existing) return existing;

  const task = collectionRuns.runInteractive(async (): Promise<Response> => {
    const recipe = (await resolveCollectorSource(vendorId))?.recipe;
    if (!recipe) return { ok: false, error: "Unknown vendor." };
    const existingConnection = (await getConnections())[recipe.id];
    // The destination the user picked for THIS connection, or the one this
    // supplier already had. A supplier is never admitted with no destination,
    // because a connected supplier that delivers nowhere looks like a bug in
    // collection rather than an unfinished setup.
    const boundDestinationId = destinationId ?? existingConnection?.destinationId;
    if (!boundDestinationId || !(await getDestination(boundDestinationId))) {
      return { ok: false, error: "Choose a destination before connecting a vendor." };
    }
    const requiredOrigins = vendorPermissionOrigins(recipe, existingConnection);
    if (!(await hasHostPermissions(requiredOrigins))) return { ok: false, error: "Vendor access was not granted." };

    await clearPendingConnect(recipe.id);
    await upsertConnection({
      ...existingConnection,
      vendorId: recipe.id,
      destinationId: boundDestinationId,
      connectedAt: existingConnection?.connectedAt ?? Date.now(),
    });

    const [summary] = await requestSync({ trigger: "connect", vendorId: recipe.id });
    if (!summary) return { ok: false, error: "Vendor collection did not start." };
    if (summary.status === "auth_expired") notifyReconnect(recipe);
    return { ok: true, summaries: [summary] };
  }).finally(() => connectionInFlight.delete(vendorId));

  connectionInFlight.set(vendorId, task);
  return task;
}

function sameOrigins(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((origin) => right.includes(origin));
}

let supplierScanInFlight: Promise<void> | undefined;
const discoveredConnectionsInFlight = new Map<string, Promise<Response>>();

async function completeSupplierScan(): Promise<void> {
  if (supplierScanInFlight) return supplierScanInFlight;
  supplierScanInFlight = collectionRuns.runInteractive(async () => {
    const pending = await markSupplierDiscoveryScanning();
    if (!pending) return;
    const granted = await chrome.permissions.contains({ origins: [`${pending.origin}/*`] });
    if (!granted) return;
    try {
      console.info(`[collector] discovery start ${formatCollectorRuntimeIdentity()}`);
      const scan = (mode: ExplorationMode, checkpoint: ExplorationCheckpoint | undefined) =>
        discoverSupplierInTab(pending.tabId, pending.origin, {
          mode,
          checkpoint,
          onCheckpoint: (next) => checkpointSupplierDiscovery(pending.runId, next).then(() => undefined),
          shouldContinue: () => canContinueSupplierDiscovery(pending.origin),
        });
      // Fast search is the visible interaction contract. Deep work starts only
      // after the person explicitly continues from the saved frontier.
      const discovery = await scan(pending.checkpoint?.mode ?? "fast", pending.checkpoint);
      const current = await getSupplierDiscoveryStatus();
      if (current.stage === "scanning" && current.origin === pending.origin) {
        await setSupplierDiscoveryPreview(pending.runId, discovery.candidates, discovery.diagnostic);
      }
    } catch (error) {
      const current = await getSupplierDiscoveryStatus();
      if (current.stage !== "scanning" || current.origin !== pending.origin) return;
      // A whole search reaching no candidate is the signal that a remembered
      // route may have moved. Counted rather than acted on immediately: one
      // failure is far more often a signed-out session than a relocated page.
      if (error instanceof SupplierDiscoveryError && error.diagnostic.result === "not_found") {
        await recordRouteMiss(pending.origin).catch(() => undefined);
      }
      const changed = error instanceof Error && /tab changed|did not match/.test(error.message);
      await failSupplierDiscovery(pending.runId,
        changed
          ? DISCOVERY_FAILURE_MESSAGES.pageChanged
          : supplierDiscoveryFailureMessage(error),
        [`${pending.origin}/*`],
        error instanceof SupplierDiscoveryError ? error.diagnostic : undefined,
        error instanceof SupplierDiscoveryError ? error.seen : undefined,
      );
      // A capped fast run is deliberately resumable. Keep its one exact-origin
      // grant until the person either continues or dismisses the result.
      const failed = await getSupplierDiscoveryStatus();
      if (failed.stage !== "failed" || !failed.canSearchDeeper) {
        await revokeUnusedPermissions([`${pending.origin}/*`]);
      }
    }
  }).finally(() => {
    supplierScanInFlight = undefined;
    void resumeSupplierScanIfPending();
  });
  return supplierScanInFlight;
}

function supplierDiscoveryFailureMessage(error: unknown): string {
  if (!(error instanceof SupplierDiscoveryError)) {
    return DISCOVERY_FAILURE_MESSAGES.notFoundApp;
  }
  const results = new Set(error.diagnostic.attempts.map((attempt) => attempt.result));
  if (results.has("auth_expired")) return DISCOVERY_FAILURE_MESSAGES.authExpired;
  if (results.has("auth_scope_denied")) return DISCOVERY_FAILURE_MESSAGES.scopeDenied;
  if (results.has("auth_blocked")) return DISCOVERY_FAILURE_MESSAGES.authBlocked;
  if (results.has("transport_failed")) return DISCOVERY_FAILURE_MESSAGES.transportFailed;
  if (error.diagnostic.termination === "time_cap") return DISCOVERY_FAILURE_MESSAGES.timeCap;
  if (error.diagnostic.termination === "page_cap") return DISCOVERY_FAILURE_MESSAGES.pageCap;
  return DISCOVERY_FAILURE_MESSAGES.notFoundApp;
}

async function resumeSupplierScanIfPending(): Promise<void> {
  const state = await getSupplierDiscoveryStatus();
  if (state.stage !== "scanning") return;
  if (await chrome.permissions.contains({ origins: [`${state.origin}/*`] })) void completeSupplierScan();
}

async function completePendingDiscoveryPermission(addedOrigins: readonly string[]): Promise<boolean> {
  const pending = await getPendingSupplierDiscoveryConnect();
  const candidates = pending?.candidates;
  const requiredOrigins = candidates ? requiredCandidateOrigins(candidates) : [];
  if (pending && candidates && requiredOrigins.some((origin) => addedOrigins.includes(origin))) {
    if (await hasHostPermissions(requiredOrigins)) {
      await completeDiscoveredConnect(candidates.id, pending.runId);
      return true;
    }
  }
  const before = await getSupplierDiscoveryStatus();
  if (before.stage !== "scanning" || !addedOrigins.includes(`${before.origin}/*`)) return false;
  await completeSupplierScan();
  return true;
}

function completeDiscoveredConnect(vendorId: string, expectedRunId?: string): Promise<Response> {
  const key = `${vendorId}:${expectedRunId ?? "current"}`;
  const existing = discoveredConnectionsInFlight.get(key) ?? (!expectedRunId
    ? [...discoveredConnectionsInFlight.entries()]
      .find(([candidate]) => candidate.startsWith(`${vendorId}:`))?.[1]
    : undefined);
  if (existing) return existing;
  const task = collectionRuns.runInteractive(async (): Promise<Response> => {
    const pending = await getPendingSupplierDiscoveryConnect();
    const candidates = pending?.candidates;
    if (!pending || !candidates || candidates.id !== vendorId || (expectedRunId && pending.runId !== expectedRunId)) {
      const source = await resolveCollectorSource(vendorId);
      return source?.kind === "discovered"
        ? { ok: true, summaries: [] }
        : { ok: false, error: "The discovery preview expired. Try the supplier again." };
    }
    // The destination chosen before Chrome's permission prompt, re-checked now
    // that the run is about to start: it may have been disconnected in between.
    const destinationId = pending.destinationId;
    if (!destinationId || !(await getDestination(destinationId))) {
      await restoreSupplierDiscoveryPreview(pending.runId);
      return { ok: false, error: "Choose a destination before collecting." };
    }
    const requiredOrigins = requiredCandidateOrigins(candidates);
    if (!(await hasHostPermissions(requiredOrigins))) {
      await restoreSupplierDiscoveryPreview(pending.runId);
      return { ok: false, error: "Supplier access was not granted." };
    }

    try {
      const scanDiagnostic = await getPendingSupplierDiscoveryDiagnostic(pending.runId);
      await assertDiscoveredSupplierCapacity(candidates.id);
      const result = await collectFirstWorkingCandidate(candidates, async (profile, index) => {
        let committed = false;
        const summary = await runDiscoveredCandidate(profile.recipe, destinationId, async () => {
          await upsertDiscoveredSupplier(profile);
          await upsertConnection({ vendorId: profile.id, destinationId, connectedAt: Date.now() });
          committed = true;
        });
        const proof = summary.retrievalProof;
        console.info(
          `[collector] discovery candidate ${index + 1}/${candidates.candidates.length} ${profile.adapter.id} -> ${summary.code ?? summary.status} retrieval=${summary.retrieval ?? "unknown"} documents=${summary.count}` +
          (proof ? ` controls=${proof.observedItems} resolved=${proof.resolvedItems} unresolved=${proof.unresolvedItems} pages=${proof.pagesVisited} end=${proof.termination}` : ""),
        );
        if (committed && !((summary.status === "ok" || summary.status === "partial") &&
          (summary.verifiedCount ?? summary.count) > 0)) {
          await rollbackDiscoveredSupplier(profile.id);
        }
        return summary;
      });
      if (result.kind === "success") {
        const { profile, summary } = result;
        await revokeUnusedPermissions(requiredOrigins);
        // A real document arrived from this page, which is the only evidence
        // worth shortening the next search with.
        const rememberedRoute = profile.recipe.invoices.strategy === "dom"
          ? profile.recipe.invoices.list.open
          : profile.entryUrl;
        // A scoped DOM template is a recipe capability, not a standalone route:
        // it needs the profile's runtime config scope, so discovery memory never
        // reduces it to the unsafe site root.
        if (!rememberedRoute.includes("{")) {
          await rememberSupplierRoute(profile.primaryOrigin, rememberedRoute).catch(() => undefined);
        }
        // The collection itself succeeded. A transient session-state write must
        // not undo a delivered document or the now-proven local integration.
        try {
          await completeSupplierDiscovery(
            pending.runId,
            profile.id,
            profile.displayName,
            summary.count,
            [...(summary.status === "ok" ? [] : ["failed" as const]), ...(summary.unseen ?? [])],
          );
        } catch {
          await clearSupplierDiscovery().catch(() => undefined);
        }
        return { ok: true, summaries: [summary] };
      }
      if (
        result.kind === "fatal" && result.summary.code === "document_permission_required" &&
        result.summary.requiredOrigins?.length
      ) {
        await rollbackDiscoveredSupplier(candidates.id);
        await requireSupplierDiscoveryDocumentOrigins(pending.runId, result.summary.requiredOrigins);
        return { ok: false, error: operationalOutcomeLabel("document_permission_required") };
      }
      const failure = result.summary?.code
        ? operationalOutcomeLabel(result.summary.code)
        : DISCOVERY_FAILURE_MESSAGES.verificationFailed;
      const diagnostic = scanDiagnostic
        ? withCandidateVerification(scanDiagnostic, result.outcomes)
        : undefined;
      await rollbackDiscoveredSupplier(candidates.id);
      await failSupplierDiscovery(pending.runId, failure, requiredOrigins, diagnostic);
      await revokeUnusedPermissions(requiredOrigins);
      return { ok: false, error: failure };
    } catch (error) {
      console.error("[collector] discovered candidate verification failed", error instanceof Error ? error.name : "unknown");
      await rollbackDiscoveredSupplier(candidates.id);
      const failure = error instanceof DiscoveredSupplierCapacityError
        ? DISCOVERY_FAILURE_MESSAGES.capacity
        : DISCOVERY_FAILURE_MESSAGES.verificationFailed;
      await failSupplierDiscovery(pending.runId, failure, requiredOrigins);
      await revokeUnusedPermissions(requiredOrigins);
      return { ok: false, error: failure };
    }
  }).finally(() => discoveredConnectionsInFlight.delete(key));
  discoveredConnectionsInFlight.set(key, task);
  return task;
}

async function rollbackDiscoveredSupplier(vendorId: string): Promise<void> {
  await Promise.allSettled([
    removeConnection(vendorId),
    removeDiscoveredSupplier(vendorId),
  ]);
}

async function cancelCurrentDiscovery(): Promise<void> {
  await revokeUnusedPermissions(await cancelSupplierDiscovery());
}

async function revokeUnusedPermissions(disconnectedHosts: readonly string[]): Promise<void> {
  const connections = await getConnections();
  const retained = new Set<string>();
  for (const vendorId of Object.keys(connections)) {
    const source = await resolveCollectorSource(vendorId);
    if (source) {
      for (const host of vendorPermissionOrigins(source.recipe, connections[vendorId])) retained.add(host);
    }
  }
  await revokeHostPermissions(disconnectedHosts.filter((host) => !retained.has(host)));
}
