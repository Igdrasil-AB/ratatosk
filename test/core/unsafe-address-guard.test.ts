import { afterEach, describe, expect, it, vi } from "vitest";
import { DocumentActionController } from "../../collector/src/platform/document-action-controller";
import { AuthExpired } from "../../src/core/errors";
import { DISCOVERY_DOM_POLICY } from "../../collector/src/platform/discovery-dom-policy";

afterEach(() => vi.unstubAllGlobals());

type Request = { url: string; method: string; type?: string; redirectsTo?: string };
type Rule = {
  priority: number;
  action: { type: string };
  condition: { tabIds?: number[]; urlFilter?: string; regexFilter?: string; requestMethods?: string[]; resourceTypes?: string[]; responseHeaders?: Array<{ header: string }> };
};

/** A rule that names no request types leaves out page loads. Chrome's order: the highest priority wins, and an answer is judged only by rules above the one that allowed the request. */
function stopped(rules: Rule[], { url, method, type = "xmlhttprequest", redirectsTo }: Request): boolean {
  const fits = rules.filter(({ condition: at }) => at.tabIds?.includes(7) &&
    (!at.requestMethods || at.requestMethods.includes(method.toLowerCase())) && (at.resourceTypes ? at.resourceTypes.includes(type) : type !== "main_frame") &&
    (at.regexFilter ? new RegExp(at.regexFilter, "i").test(url) : at.urlFilter?.startsWith("*") && url.toLowerCase().includes(at.urlFilter.slice(1, -1))));
  const best = fits.filter((rule) => !rule.condition.responseHeaders).sort((a, b) => b.priority - a.priority)[0];
  if (best?.action.type === "block") return true;
  return Boolean(redirectsTo) && fits.some((rule) => rule.action.type === "block" &&
    rule.condition.responseHeaders?.some(({ header }) => header === "location") && rule.priority > (best?.priority ?? 0));
}

/** Press one button while the page sends these requests, with Chrome's rules as they stand at that moment. */
async function press(requests: Request[], result: unknown, kind: "document" | "next" | "list" = "document"): Promise<{ outcome: unknown; rulesLeft: number }> {
  const rules = new Map<number, Rule>();
  const failed = new Set<(details: object) => void>();
  const event = () => ({ addListener: () => undefined, removeListener: () => undefined });
  vi.stubGlobal("chrome", {
    tabs: { get: async () => ({ id: 7, url: "https://vendor.example/billing" }) },
    webRequest: {
      onBeforeRequest: event(), onHeadersReceived: event(), onBeforeRedirect: event(),
      onErrorOccurred: { addListener: (listener: (details: object) => void) => failed.add(listener), removeListener: (listener: (details: object) => void) => failed.delete(listener) },
    },
    declarativeNetRequest: {
      updateSessionRules: async ({ removeRuleIds = [], addRules = [] }: { removeRuleIds?: number[]; addRules?: Array<Rule & { id: number }> }) => {
        removeRuleIds.forEach((id) => rules.delete(id));
        addRules.forEach((rule) => rules.set(rule.id, rule));
      },
    },
    scripting: {
      executeScript: async () => {
        for (const request of requests) {
          if (stopped([...rules.values()], request)) failed.forEach((listener) => listener({ requestId: "1", tabId: 7, url: request.url, method: request.method, type: request.type, error: "net::ERR_BLOCKED_BY_CLIENT" }));
        }
        return [{ result }];
      },
    },
  });
  const controller = new DocumentActionController(new Set(["https://vendor.example"]), "vendor");
  const run = kind === "document" ? controller.resolveOnTab(7, "action", DISCOVERY_DOM_POLICY)
    : kind === "next" ? controller.advanceOnTab(7, "a", false, "next", 0, null) : controller.enumerateOnTab(7, 12, DISCOVERY_DOM_POLICY, null);
  const outcome = await run.catch((error: unknown) => (error as { kind?: string }).kind ?? error);
  return { outcome, rulesLeft: rules.size };
}

const PDF = { ok: true, kind: "url", url: "https://vendor.example/files/1.pdf" };
const NOTHING = { ok: false, code: "document_action_timeout" };

describe("addresses that may end, buy or change something", () => {
  it.each(["/api/orders/1/cancel", "/invoices/1/delete", "/Checkout/start", "/logout"])(
    "stops a write to %s while a button is pressed, and says why", async (path) => {
      const request = { url: `https://vendor.example${path}`, method: "POST" };
      // Even with a document: the button did more than open an invoice.
      for (const result of [NOTHING, PDF]) {
        await expect(press([request], result)).resolves.toEqual({ outcome: "document_action_side_effect", rulesLeft: 0 });
      }
    });

  it("keeps the invoice when only a read was stopped", async () => {
    const counter = { url: "https://vendor.example/count?callback=x", method: "GET" };
    await expect(press([counter], PDF)).resolves.toMatchObject({ outcome: { kind: "url" }, rulesLeft: 0 });
    await expect(press([counter], NOTHING)).resolves.toMatchObject({ outcome: "document_action_side_effect" });
  });

  it.each<[string, Request]>([
    ["a form that changes the page", { url: "https://vendor.example/orders/1/cancel", method: "POST", type: "main_frame" }],
    ["a page load", { url: "https://vendor.example/orders/1/cancel", method: "GET", type: "main_frame" }],
    ["a sign-in address that signs out", { url: "https://vendor.example/oauth/logout", method: "GET", type: "main_frame" }],
  ])("stops %s", async (_name, request) => {
    for (const kind of ["document", "next", "list"] as const) {
      await expect(press([request], NOTHING, kind)).resolves.toMatchObject({ outcome: "document_action_side_effect", rulesLeft: 0 });
    }
  });

  it.each(["https://vendor.example/oauth/start?return=billing", "https://vendor.example/authorize?client_id=web"])(
    "asks the person to sign in again when the page leads to %s", async (url) => {
      for (const kind of ["document", "next", "list"] as const) {
        const { outcome, rulesLeft } = await press([{ url, method: "GET", type: "main_frame" }], NOTHING, kind);
        expect(outcome).toBeInstanceOf(AuthExpired);
        expect(rulesLeft).toBe(0);
      }
    });

  it("does not hand on an address that the page was kept from opening", async () => {
    await expect(press([], { ...PDF, url: "https://vendor.example/orders/1/cancel" })).resolves.toEqual({ outcome: "document_action_side_effect", rulesLeft: 0 });
    expect((await press([], { ...PDF, url: "https://vendor.example/oauth/start" })).outcome).toBeInstanceOf(AuthExpired);
  });

  it("lets a portal fetch its PDF with a POST", async () => {
    await expect(press([{ url: "https://vendor.example/api/documents", method: "POST" }], PDF)).resolves.toMatchObject({ outcome: { kind: "url" } });
  });

  it.each(["/oauth/token", "/oauth2/token", "/auth/oauth/v2/token?audience=billing"])("lets the page renew its sign-in at %s", async (path) => {
    await expect(press([{ url: `https://vendor.example${path}`, method: "POST" }], PDF)).resolves.toMatchObject({ outcome: { kind: "url" }, rulesLeft: 0 });
  });

  it.each<[string, Request]>([
    ["authorize", { url: "https://vendor.example/oauth/authorize", method: "POST" }],
    ["logout", { url: "https://vendor.example/oauth/logout", method: "POST" }],
    ["revoke", { url: "https://vendor.example/oauth/revoke", method: "POST" }],
    ["revoke without oauth", { url: "https://vendor.example/session/revoke", method: "POST" }],
    ["a longer word", { url: "https://vendor.example/oauth/tokens", method: "POST" }],
    ["more path", { url: "https://vendor.example/oauth/token/delete", method: "POST" }],
    ["a listed word in the query", { url: "https://vendor.example/oauth/token?next=cancel", method: "POST" }],
    ["a listed word before it", { url: "https://vendor.example/delete/oauth/token", method: "POST" }],
    ["another origin", { url: "https://other.example/oauth/token", method: "POST" }],
    ["an origin that only starts the same", { url: "https://vendor.example.other.example/oauth/token", method: "POST" }],
    ["a form or page change", { url: "https://vendor.example/oauth/token", method: "POST", type: "main_frame" }],
    ["a redirect", { url: "https://vendor.example/oauth/token", method: "POST", redirectsTo: "https://other.example/collect" }],
  ])("does not let through %s", async (_name, request) => {
    await expect(press([request], PDF)).resolves.toEqual({ outcome: "document_action_side_effect", rulesLeft: 0 });
  });

  it("does not let through a read of the token address", async () => {
    await expect(press([{ url: "https://vendor.example/oauth/token", method: "GET" }], NOTHING)).resolves.toMatchObject({ outcome: "document_action_side_effect" });
  });

  it.each(["next", "list"] as const)("stops a write while the list is opened or continued (%s)", async (kind) => {
    const order = { url: "https://vendor.example/api/checkout", method: "POST" };
    await expect(press([order], undefined, kind)).resolves.toMatchObject({ outcome: "document_action_side_effect", rulesLeft: 0 });
  });
});
