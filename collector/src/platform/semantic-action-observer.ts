export interface DocumentObservation {
  url: string;
  method: string;
  contentType?: string;
  filename?: string;
  documentIntent?: boolean;
  nativeDownload?: boolean;
}

type BeforeRequestDetails = {
  requestId: string;
  tabId: number;
  url: string;
  method: string;
};

type ResponseDetails = BeforeRequestDetails & {
  responseHeaders?: Array<{ name?: string; value?: string }>;
};

type RedirectDetails = BeforeRequestDetails & {
  redirectUrl: string;
  type?: string;
};

type ErrorDetails = BeforeRequestDetails & { error: string; type?: string };

interface WebRequestEvent<T> {
  addListener(listener: (details: T) => void, filter: chrome.webRequest.RequestFilter, extraInfoSpec?: string[]): void;
  removeListener(listener: (details: T) => void): void;
}

export interface SemanticActionObserverPlatform {
  beforeRequest: WebRequestEvent<BeforeRequestDetails>;
  headersReceived: WebRequestEvent<ResponseDetails>;
  beforeRedirect: WebRequestEvent<RedirectDetails>;
  errorOccurred: WebRequestEvent<ErrorDetails>;
}

/** Words in an address that may end, buy or change something. Chrome blocks these
 * while a page is searched and while an invoice button is pressed. A write to an
 * address without such a word is not stopped. */
export const UNSAFE_ADDRESS_WORDS = [
  "logout", "log-out", "signout", "sign-out", "delete", "remove", "cancel", "checkout",
  "purchase", "upgrade", "downgrade", "authorize", "oauth", "revoke", "callback", "invite",
  "payment-method", "payment_method", "payment/method",
] as const;

export function isUnsafeAddress(url: string): boolean {
  const address = url.toLowerCase();
  return UNSAFE_ADDRESS_WORDS.some((word) => address.includes(word));
}

/** A supplier's sign-in, as opposed to an address that would change something. */
export function isSignInAddress(url: string): boolean {
  const { pathname, searchParams } = new URL(url);
  const rest = pathname.toLowerCase().replace(/oauth|authorize/g, "");
  return !isUnsafeAddress(rest) && (/oauth/i.test(pathname) || (/authorize/i.test(pathname) && searchParams.has("client_id")));
}

const DOCUMENT_ROUTE = /(?:^|[/.?&=_-])(?:invoices?|receipts?|statements?|documents?|downloads?|pdf)(?:$|[/.?&=_-])/i;
const NON_DOCUMENT_TYPE = /(?:json|html|javascript|ecmascript|css|image\/|font\/|audio\/|video\/)/i;
const MAX_DOCUMENT_CANDIDATES = 100;

/**
 * Turn browser-owned request/download metadata into a fetchable document
 * candidate. This boundary deliberately admits only GET URLs on origins
 * already present in the reviewed or locally verified recipe.
 */
export function documentCandidateFromObservation(
  observation: DocumentObservation,
  allowedOrigins: ReadonlySet<string>,
): string | undefined {
  if (observation.method.toUpperCase() !== "GET" || observation.url.length > 2_048) return undefined;
  let url: URL;
  try { url = new URL(observation.url); } catch { return undefined; }
  if (
    url.protocol !== "https:" || url.username || url.password ||
    !allowedOrigins.has(url.origin)
  ) return undefined;
  const contentType = (observation.contentType ?? "").split(";", 1)[0].trim().toLowerCase();
  const typedDocument = contentType === "application/pdf";
  const documentShaped = DOCUMENT_ROUTE.test(`${url.pathname}${url.search} ${observation.filename ?? ""}`);
  if (!typedDocument && !observation.documentIntent && !observation.nativeDownload &&
    (NON_DOCUMENT_TYPE.test(contentType) || !documentShaped)) {
    return undefined;
  }
  url.hash = "";
  return url.toString();
}

/**
 * Independent, action-scoped observation for requests that a page-level
 * fetch/XHR wrapper cannot see (redirects, navigations, and Chrome downloads).
 * It retains only bounded HTTPS document candidates for the lifetime of one
 * disposable supplier tab.
 */
export class SemanticActionObserver {
  private readonly candidates = new Map<string, DocumentObservation>();
  private readonly actionRequestIds = new Set<string>();
  private nativeDownloadAttempted = false;
  private blockedAddress: "read" | "write" | "sign_in" | undefined;
  private started = false;
  private actionActive = false;
  private tabId: number | undefined;

  constructor(
    private readonly allowedOrigins: ReadonlySet<string>,
    private platform?: SemanticActionObserverPlatform,
  ) {}

  start(tabId: number): boolean {
    if (this.started || this.allowedOrigins.size === 0) return false;
    const urls = [...this.allowedOrigins].slice(0, 9).map((origin) => `${origin}/*`);
    if (!urls.length) return false;
    const filter: chrome.webRequest.RequestFilter = { urls, tabId };
    try {
      this.platform ??= chromeSemanticActionObserverPlatform();
      this.platform.beforeRequest.addListener(this.onBeforeRequest, filter);
      this.platform.headersReceived.addListener(this.onHeadersReceived, filter, ["responseHeaders"]);
      this.platform.beforeRedirect.addListener(this.onBeforeRedirect, filter);
      this.platform.errorOccurred.addListener(this.onErrorOccurred, filter);
      this.tabId = tabId;
      this.started = true;
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  snapshotDocuments(): string[] {
    return [...this.candidates.keys()];
  }

  snapshotNativeDownloadAttempted(): boolean {
    return this.nativeDownloadAttempted;
  }

  /** What the unsafe address guard stopped during this action. A page load counts as a write. */
  snapshotBlockedAddress(): "read" | "write" | "sign_in" | undefined {
    return this.blockedAddress;
  }

  beginAction(): void {
    if (!this.started) return;
    this.candidates.clear();
    this.actionRequestIds.clear();
    this.nativeDownloadAttempted = false;
    this.blockedAddress = undefined;
    this.actionActive = true;
  }

  endAction(): void {
    this.actionActive = false;
  }

  snapshotDocumentObservations(): Array<{
    url: string;
    evidence: Array<{
      source: "download-filename" | "content-disposition";
      confidence: "medium";
      filename: string;
    }>;
  }> {
    return [...this.candidates].flatMap(([url, observation]) => {
      const filename = safeFilename(observation.filename);
      if (!filename) return [];
      return [{
        url,
        evidence: [{
          source: observation.documentIntent ? "download-filename" : "content-disposition",
          confidence: "medium",
          filename,
        }],
      }];
    });
  }

  stop(): void {
    try { this.platform?.beforeRequest.removeListener(this.onBeforeRequest); } catch { /* unavailable */ }
    try { this.platform?.headersReceived.removeListener(this.onHeadersReceived); } catch { /* unavailable */ }
    try { this.platform?.errorOccurred.removeListener(this.onErrorOccurred); } catch { /* unavailable */ }
    try { this.platform?.beforeRedirect.removeListener(this.onBeforeRedirect); } catch { /* unavailable */ }
    this.started = false;
    this.actionActive = false;
    this.tabId = undefined;
    this.candidates.clear();
    this.actionRequestIds.clear();
    this.nativeDownloadAttempted = false;
  }

  private readonly onBeforeRequest = (details: BeforeRequestDetails): void => {
    if (!this.actionActive || details.tabId !== this.tabId) return;
    this.actionRequestIds.add(details.requestId);
  };

  private readonly onHeadersReceived = (details: ResponseDetails): void => {
    if (!this.actionActive || details.tabId !== this.tabId || !this.actionRequestIds.has(details.requestId)) return;
    const contentType = details.responseHeaders?.find((header) =>
      header.name?.toLowerCase() === "content-type")?.value;
    const contentDisposition = details.responseHeaders?.find((header) =>
      header.name?.toLowerCase() === "content-disposition")?.value;
    const nativeDownload = isNativeDownloadResponse(contentType, contentDisposition);
    if (nativeDownload) {
      this.nativeDownloadAttempted = true;
    }
    const observation = {
      url: details.url,
      method: details.method,
      contentType,
      filename: filenameFromContentDisposition(contentDisposition),
      nativeDownload,
    };
    this.keep(observation);
  };

  private readonly onErrorOccurred = (details: ErrorDetails): void => {
    if (!this.actionActive || details.tabId !== this.tabId || !details.error.includes("ERR_BLOCKED_BY_CLIENT")) return;
    if (!isUnsafeAddress(details.url)) return;
    const read = ["GET", "HEAD"].includes(details.method.toUpperCase());
    if (read && details.type === "main_frame" && isSignInAddress(details.url)) this.blockedAddress ??= "sign_in";
    else if (!read || details.type === "main_frame") this.blockedAddress = "write";
    else this.blockedAddress ??= "read";
  };

  private readonly onBeforeRedirect = (details: RedirectDetails): void => {
    if (!this.actionActive || details.tabId !== this.tabId || !this.actionRequestIds.has(details.requestId)) return;
    // On another host the blocked page load itself cannot be seen, only the step towards it.
    if (details.type === "main_frame" && isSignInAddress(details.redirectUrl)) this.blockedAddress ??= "sign_in";
    const sourceIsDocument = Boolean(documentCandidateFromObservation({
      url: details.url,
      method: details.method,
    }, this.allowedOrigins));
    this.keep({
      url: details.redirectUrl,
      method: details.method,
      documentIntent: sourceIsDocument,
    });
  };

  private keep(observation: DocumentObservation): boolean {
    if (this.candidates.size >= MAX_DOCUMENT_CANDIDATES) return false;
    const candidate = documentCandidateFromObservation(observation, this.allowedOrigins);
    if (!candidate) return false;
    const previous = this.candidates.get(candidate);
    this.candidates.set(candidate, {
      ...previous,
      ...observation,
      url: candidate,
      filename: observation.filename ?? previous?.filename,
      documentIntent: observation.documentIntent ?? previous?.documentIntent,
      nativeDownload: observation.nativeDownload ?? previous?.nativeDownload,
    });
    return true;
  }

}

function isNativeDownloadResponse(
  contentType: string | undefined,
  contentDisposition: string | undefined,
): boolean {
  if (/(?:^|;)\s*attachment(?:\s*;|$)/i.test(contentDisposition ?? "")) return true;
  const type = (contentType ?? "").split(";", 1)[0].trim().toLowerCase();
  return type === "application/octet-stream" ||
    type === "application/force-download" ||
    type === "application/x-download";
}

function filenameFromContentDisposition(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const encoded = value.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try { return decodeURIComponent(encoded.replace(/^["']|["']$/g, "")); } catch { /* use basic form */ }
  }
  return value.match(/filename\s*=\s*"([^"]+)"/i)?.[1] ??
    value.match(/filename\s*=\s*([^;]+)/i)?.[1]?.trim();
}

function safeFilename(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const basename = value.split(/[\\/]/).pop()?.trim();
  if (!basename || basename.length > 240) return undefined;
  return basename.replace(/[\u0000-\u001f\u007f]/g, "_");
}

function chromeSemanticActionObserverPlatform(): SemanticActionObserverPlatform {
  return {
    beforeRequest: chrome.webRequest.onBeforeRequest as unknown as WebRequestEvent<BeforeRequestDetails>,
    headersReceived: chrome.webRequest.onHeadersReceived as unknown as WebRequestEvent<ResponseDetails>,
    beforeRedirect: chrome.webRequest.onBeforeRedirect as unknown as WebRequestEvent<RedirectDetails>,
    errorOccurred: chrome.webRequest.onErrorOccurred as unknown as WebRequestEvent<ErrorDetails>,
  };
}
