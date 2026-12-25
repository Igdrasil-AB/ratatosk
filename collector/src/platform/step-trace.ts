import { DocumentActionFailed } from "../../../src/core/errors";

/** The steps of a run that wait on Chrome, the supplier page or the disk. */
export type RunStep =
  | "run_start" | "tab_create" | "tab_foreground" | "tab_navigate" | "tab_commit" | "tab_committed" | "tab_commit_timeout"
  | "download_guard" | "download_guard_release" | "list_enumerate" | "list_extract" | "list_advance"
  | "document_reopen" | "document_activate" | "document_deliver" | "unsafe_address_blocked" | "document_retry" | "document_failed" | "document_delivered" | "run_ok" | "run_failed";

/** Name the step a run is about to take. A run that hangs is explained by the
 * last line. Only these fixed words are written, never supplier data. */
export function traceStep(step: RunStep, detail?: "loading" | "pending" | "hidden" | "blank" | "elsewhere" | "gone" | "other" | DocumentActionFailed["kind"]): void {
  console.debug(`[collector] step ${step}${detail ? ` ${detail}` : ""}`);
}

/** Why one invoice was tried again or dropped, in the closed words of its error. */
export function traceDocumentFailure(step: "document_retry" | "document_failed", error: unknown): void {
  traceStep(step, error instanceof DocumentActionFailed ? error.kind : "other");
}

/** What a tab that never reached the supplier was doing instead. */
export async function traceCommitTimeout(tabId: number, expectedOrigin: string): Promise<void> {
  const tab = await chrome.tabs.get(tabId).catch(() => undefined);
  traceStep("tab_commit_timeout", !tab ? "gone" : tab.pendingUrl ? "pending" : !tab.url ? "hidden" : tab.url === "about:blank" ? "blank"
    : tab.url.startsWith(`${expectedOrigin}/`) ? "loading" : "elsewhere");
}
