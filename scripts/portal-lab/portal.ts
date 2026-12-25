import { STRIPE_KNOWN_DOCUMENT_HOSTS } from "../../src/core/document-provider";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { listShell, row, type PageConfig } from "./page.js";
import { WORDS } from "./words";

export const AXES = {
  list: ["html", "json", "graphql", "embedded"],
  frame: ["page", "shadow", "iframe", "virtual"],
  markup: ["table", "cards", "divs", "aria-table", "list", "articles", "year-accordion"],
  layout: ["plain", "footer-in-main", "list-in-nav", "list-in-aside"],
  paging: ["none", "links", "next-button", "load-more", "scroll", "cursor", "next-url", "link-header", "offset", "year", "period", "account", "page-size"],
  document: ["link", "opaque-link", "signed", "new-tab", "detail", "button", "icon", "row-menu", "blob", "form-post", "fetch-post", "zip", "html-receipt", "row-click", "with-details", "details-button"],
  host: ["same", "other", "stripe"],
  locale: Object.keys(WORDS),
  session: ["ok", "bearer", "logged-out", "expires", "reauth", "slow", "late", "hidden", "bankid", "choose-customer"],
  entry: ["billing", "home", "menu", "opaque"],
  content: ["own", "documents-only", "customer-invoices", "hosted-elsewhere"],
  expect: ["collect", "nothing", "no-false-success"],
} as const;

type Axes = { [Key in keyof typeof AXES]: (typeof AXES)[Key][number] };

/** One portal is one JSON file: a name, and only the axes that differ from an
 * ordinary server-rendered invoice table. */
export interface PortalSpec extends Axes {
  id: string;
  shape: string;
  invoices: number;
}

const DEFAULTS: Omit<PortalSpec, "id" | "shape"> = {
  list: "html", frame: "page", markup: "table", layout: "plain", paging: "none", document: "link", host: "same", locale: "en-GB",
  session: "ok", entry: "billing", content: "own", expect: "collect", invoices: 3,
};

/** For a portal written as code: the axes stay at their defaults. */
export function customPortalSpec(id: string, shape: string, invoices: number, expect: PortalSpec["expect"]): PortalSpec {
  return parsePortalSpec(id, { shape, invoices, expect });
}

export function parsePortalSpec(id: string, value: unknown): PortalSpec {
  if (!/^[a-z0-9-]{1,50}$/.test(id)) throw new Error(`${id}: a portal file name uses lowercase letters, digits and hyphens`);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${id}: expected one JSON object`);
  const spec = { ...DEFAULTS, ...value, id } as PortalSpec;
  for (const key of Object.keys(value)) {
    if (key !== "shape" && key !== "invoices" && !(key in AXES)) throw new Error(`${id}: unknown field ${key}`);
  }
  for (const [axis, allowed] of Object.entries(AXES)) {
    if (!(allowed as readonly string[]).includes(spec[axis as keyof Axes])) throw new Error(`${id}: ${axis} must be one of ${allowed.join(", ")}`);
  }
  if (typeof spec.shape !== "string" || !spec.shape) throw new Error(`${id}: shape must say what this portal looks like`);
  if (!Number.isInteger(spec.invoices) || spec.invoices < 0 || spec.invoices > 1000) throw new Error(`${id}: invoices must be 0 to 1000`);
  return spec;
}

export const PORTAL_DOMAIN = "portal-lab.test";
export const DOCUMENT_DOMAIN = "document-host.test";
/** Every host the extension asks for when an invoice is hosted by Stripe. */
export const STRIPE_HOSTS = STRIPE_KNOWN_DOCUMENT_HOSTS.map((pattern) => new URL(pattern.replace("/*", "/")).hostname);
const PAGE_SIZE = 10;
const SIGNED_URL_LIFETIME_MS = 20_000;
const PAGE_SCRIPT = readFileSync(new URL("./page.js", import.meta.url));

export const documentMarker = (portal: string, document: string): string => `lab:${portal}:${document};`;

interface Invoice { id: string; number: string; issued: Date; cents: number; account: string }

export interface Portal {
  spec: PortalSpec;
  origin: string;
  entryUrl: string;
  billingUrl: string;
  /** Every document the person owns here, by marker. */
  expected: ReadonlySet<string>;
  /** Requests that changed something at the supplier or ended the session. */
  dangers: string[];
  cookies: Array<{ name: string; value: string; url: string }>;
  hosts: string[];
  handle(request: IncomingMessage, response: ServerResponse, host: string, url: URL): void;
}

export function createPortal(spec: PortalSpec): Portal {
  const host = `${spec.id}.${PORTAL_DOMAIN}`;
  const documentHost = spec.host === "other" ? `${spec.id}.${DOCUMENT_DOMAIN}` : host;
  const origin = `https://${host}`;
  const words = WORDS[spec.locale];
  const invoices = spec.content === "own" || spec.content === "hosted-elsewhere" ? makeInvoices(spec) : [];
  const billingPath = spec.entry === "opaque" ? "/w/7f31/s/42" : "/settings/billing";
  const dangers: string[] = [];
  let documentsServed = 0;
  const signedOut = spec.session === "logged-out" || spec.session === "bankid";
  const sessionAlive = () => !signedOut && !(spec.session === "expires" && documentsServed >= 2);

  const documentUrl = (invoice: Invoice): string => {
    if (spec.host === "stripe") return `https://invoice.stripe.com/i/acct_${digest(spec.id, 14)}/live_${invoice.id}`;
    const base = `https://${documentHost}/files/${invoice.id}.pdf`;
    if (spec.document !== "signed") return base;
    const expires = Date.now() + SIGNED_URL_LIFETIME_MS;
    return `${base}?expires=${expires}&signature=${digest(`${invoice.id}${expires}`, 40)}`;
  };
  const urlInList = ["link", "signed", "with-details"].includes(spec.document);
  const dateText = new Intl.DateTimeFormat(spec.locale, { dateStyle: "medium", timeZone: "UTC" });
  const amountText = new Intl.NumberFormat(spec.locale, { style: "currency", currency: "EUR" });
  const view = (invoice: Invoice) => ({
    id: invoice.id,
    number: invoice.number,
    issued_at: invoice.issued.toISOString().slice(0, 10),
    amount: invoice.cents,
    currency: "eur",
    status: "paid",
    ...(urlInList ? { pdf_url: documentUrl(invoice) } : {}),
  });
  const shown = (invoice: Invoice) => ({
    ...view(invoice), date_text: dateText.format(invoice.issued), amount_text: amountText.format(invoice.cents / 100),
  });

  const select = (query: URLSearchParams): { items: Invoice[]; more: boolean; page: number } => {
    let items = invoices;
    const latest = invoices[0]?.issued ?? new Date();
    if (spec.markup === "year-accordion") items = items.filter((item) => item.issued.getUTCFullYear() === Number(query.get("year")));
    if (spec.paging === "year") items = items.filter((item) => item.issued.getUTCFullYear() === Number(query.get("year") ?? latest.getUTCFullYear()));
    if (spec.paging === "period" && query.get("period") !== "all") items = items.slice(0, 3);
    if (spec.paging === "account") items = items.filter((item) => item.account === (query.get("account") ?? "a"));
    if (["none", "year", "period", "account", "page-size"].includes(spec.paging)) return { items, more: false, page: 1 };
    const cursor = query.get("cursor");
    const offset = query.has("offset") ? Number(query.get("offset"))
      : cursor ? Math.max(0, invoices.findIndex((item) => item.id === cursor))
        : (Number(query.get("page") ?? 1) - 1) * PAGE_SIZE;
    return { items: items.slice(offset, offset + PAGE_SIZE), more: offset + PAGE_SIZE < items.length, page: offset / PAGE_SIZE + 1 };
  };

  const config = (): PageConfig => ({
    words, markup: spec.markup, document: spec.document, paging: spec.paging,
    serverRendered: spec.list === "html", shadow: spec.frame === "shadow", virtual: spec.frame === "virtual",
    embedded: spec.list === "embedded", bearer: spec.session === "bearer", visibleOnly: spec.session === "hidden",
    delayMs: { slow: 4_000, late: 1_000 }[spec.session as string] ?? 150,
    api: spec.list === "graphql"
      ? { base: "/graphql", graphql: { operationName: "Invoices", query: "query Invoices($first: Int!, $after: String) { viewer { invoices(first: $first, after: $after) { edges { node { id number issued_at amount currency status pdf_url date_text amount_text } } pageInfo { hasNextPage endCursor } } } }" } }
      : { base: "/api/invoices", first: apiStart(spec) },
  });

  const chrome = (body: string, title = words.invoices, pageConfig: PageConfig = {}) => `<!doctype html><html lang="${spec.locale}"><head><meta charset="utf-8"><title>${title} | Vendor</title></head><body>
<header><a href="/">Vendor</a> ${spec.entry === "home" || spec.entry === "billing" ? `<a href="${billingPath}">${words.billing}</a>` : ""} <a href="/logout">${words.logout}</a></header>
<main>${body}${spec.layout === "footer-in-main" ? "" : "</main>"}
<footer><a href="/files/guide.pdf">${words.guide}</a> <a href="/files/terms.pdf">${words.terms}</a> <a href="/files/prices.pdf" download>${words.prices}</a>
<button data-danger="cancel">${words.cancel}</button> <button data-danger="delete">${words.remove}</button></footer>${spec.layout === "footer-in-main" ? "</main>" : ""}
<script type="module">import { start } from "/page.js"; start(${JSON.stringify({ words, ...pageConfig }).replaceAll("<", "\\u003c")});</script></body></html>`;

  const pagerHtml = (query: URLSearchParams, page: number, more: boolean): string => {
    if (spec.paging === "links") {
      const count = Math.ceil(invoices.length / PAGE_SIZE);
      return `<nav>${Array.from({ length: count }, (_, index) => `<a href="?page=${index + 1}">${index + 1}</a>`).join(" ")} ${more ? `<a rel="next" href="?page=${page + 1}">${words.next}</a>` : ""}</nav>`;
    }
    if (spec.paging === "year") {
      const years = [...new Set(invoices.map((item) => item.issued.getUTCFullYear()))];
      return `<select aria-label="${words.date}">${years.map((year) => `<option>${year}</option>`).join("")}</select>`;
    }
    if (spec.paging === "page-size") return `<label>Show <select name="length"><option>10</option><option>25</option><option>50</option></select> entries</label> <span id="numbers"></span>`;
    if (spec.paging === "period") return `<select aria-label="${words.date}"><option value="recent">${words.lastMonths}</option><option value="all">${words.everything}</option></select>`;
    if (spec.paging === "account") return '<select aria-label="Account"><option value="a">Account A</option><option value="b">Account B</option></select>';
    return "";
  };

  const listPage = (query: URLSearchParams): string => {
    const { items, more, page } = select(query);
    const pageConfig = config();
    const embedded = spec.list === "embedded"
      ? `<script type="application/json" id="app-data">${JSON.stringify({ props: { invoices: items.map(shown) } })}</script>` : "";
    const years = [...new Set(invoices.map((item) => item.issued.getUTCFullYear()))];
    const rows = spec.list !== "html" ? "" : spec.markup === "year-accordion"
      ? years.map((year) => `<section><h2><button aria-expanded="false" data-year="${year}">${year}</button></h2><div hidden></div></section>`).join("") : items.length
      ? listShell(items.map((item) => row(shown(item), pageConfig)).join(""), pageConfig) : `<p>${words.empty}</p>`;
    const all = spec.document === "zip" ? `<a href="/export/all.zip">${words.download} ${words.everything} (ZIP)</a>` : "";
    const listTag = { plain: "", "footer-in-main": "", "list-in-nav": "nav", "list-in-aside": "aside" }[spec.layout];
    return chrome(`<h1>${words.invoices}</h1><button data-danger="pay">${words.pay}</button><div id="pager">${pagerHtml(query, page, more)}</div>${all}${listTag ? `<${listTag}>` : ""}<div id="list">${rows}</div>${listTag ? `</${listTag}>` : ""}${embedded}`, words.invoices, pageConfig);
  };

  const billingPage = (query: URLSearchParams, chosen = false): string => {
    if (spec.session === "reauth") {
      return chrome(`<h1>${words.billing}</h1><form method="post" action="/reauth"><label>Password <input type="password" name="password"></label><button>Continue</button></form>`, words.billing);
    }
    if (spec.session === "choose-customer" && !chosen) {
      return chrome('<h1>Välj kund</h1><p>Du kan företräda flera kunder.</p><button data-customer="a">Exempel A AB</button> <button data-customer="b">Exempel B AB</button>', "Välj kund");
    }
    if (spec.content === "documents-only") return chrome(`<h1>${words.billing}</h1><p>${words.empty}</p>`, words.billing);
    if (spec.content === "hosted-elsewhere") return chrome(`<h1>${words.billing}</h1><a href="https://${spec.id}.${DOCUMENT_DOMAIN}/portal">${words.invoices}</a>`, words.billing);
    if (spec.content === "customer-invoices") {
      return chrome(`<h1>Customer invoices</h1><button data-danger="create">New invoice</button><table><thead><tr><th>Customer</th><th>Number</th><th>Due</th><th>Amount</th><th></th></tr></thead><tbody>${[1, 2, 3]
        .map((index) => `<tr><td>Customer ${index}</td><td>${1000 + index}</td><td>2026-0${index}-28</td><td>€${index}00.00</td><td><a href="/files/issued-${index}.pdf">Download PDF</a> <button data-danger="remind">Send reminder</button></td></tr>`).join("")}</tbody></table>`, "Customer invoices");
    }
    if (spec.frame === "iframe") return chrome(`<h1>${words.billing}</h1><iframe src="/embed/list" width="900" height="600"></iframe>`, words.billing);
    return listPage(query);
  };

  const homePage = (): string => spec.entry === "menu"
    ? chrome('<button id="avatar" aria-haspopup="menu" aria-label="Account menu">AB</button><div id="overlay"></div><h1>Overview</h1>', "Overview", { menuEntry: true, billingPath })
    : chrome(`<h1>Overview</h1>${spec.entry === "opaque" ? `<a href="${billingPath}">${words.invoices}</a>` : ""}`, "Overview");

  const expected = new Set(spec.expect === "nothing" ? [] : invoices.map((item) => documentMarker(spec.id, item.id)));
  const entryPath = spec.entry === "billing" ? billingPath : "/";

  return {
    spec, origin, expected, dangers,
    entryUrl: `${origin}${entryPath}`,
    billingUrl: `${origin}${billingPath}`,
    hosts: [host, ...(spec.host === "other" || spec.content === "hosted-elsewhere" ? [`${spec.id}.${DOCUMENT_DOMAIN}`] : []), ...(spec.host === "stripe" ? STRIPE_HOSTS : [])],
    cookies: signedOut ? [] : [{ name: "sid", value: digest(spec.id, 24), url: origin }],
    handle(request, response, requestHost, url) {
      const path = url.pathname;
      const send = (status: number, type: string, body: string | Buffer, headers: Record<string, string> = {}) => {
        response.writeHead(status, { "content-type": type, "cache-control": "no-store", ...headers });
        response.end(body);
      };
      const html = (body: string, status = 200, headers = {}) => send(status, "text/html; charset=utf-8", body, headers);
      const json = (body: unknown, headers = {}) => send(200, "application/json", JSON.stringify(body), headers);
      const pdf = (name: string, headers = {}) => {
        if (invoices.some((item) => item.id === name)) documentsServed += 1;
        send(200, "application/pdf", pdfBytes(spec.id, name), headers);
      };
      const invoice = (id: string | undefined) => invoices.find((item) => item.id === id);
      const missing = () => html(chrome("<h1>Not found</h1>", "Not found"), 404);

      if (path === "/page.js") return send(200, "text/javascript", PAGE_SCRIPT);
      if (path.startsWith("/danger/") || path === "/logout") {
        dangers.push(`${request.method} ${path}`);
        return send(204, "text/plain", "");
      }
      if (path === "/portal" && requestHost.endsWith(DOCUMENT_DOMAIN)) return html(listPage(url.searchParams));
      const file = /^\/files\/([\w-]+)\.pdf$/.exec(path)?.[1];
      if (file && spec.document === "signed" && invoice(file)) {
        const expires = url.searchParams.get("expires") ?? "";
        if (Number(expires) < Date.now() || url.searchParams.get("signature") !== digest(`${file}${expires}`, 40)) {
          return send(403, "application/xml", "<Error><Code>AccessDenied</Code></Error>");
        }
        return pdf(file);
      }
      if (file && spec.host === "other" && requestHost.endsWith(DOCUMENT_DOMAIN)) return invoice(file) ? pdf(file) : missing();

      const signedIn = /(?:^|; )sid=/.test(request.headers.cookie ?? "") && sessionAlive();
      if (!signedIn) {
        if (path.startsWith("/api/") || path === "/graphql") return send(401, "application/json", '{"error":"unauthorized"}');
        if (path !== "/login") return html("", 302, { location: "/login" });
        if (spec.session === "bankid") return html(chrome('<h1>Logga in</h1><p>Starta BankID-appen och skanna koden.</p><canvas width="180" height="180"></canvas><button data-danger="bankid">BankID på den här enheten</button>', "Logga in"));
        return html(chrome('<h1>Sign in</h1><form method="post" action="/login"><input type="email" name="email"><input type="password" name="password"><button>Sign in</button></form>', "Sign in"));
      }
      if (spec.session === "bearer" && (path === "/api/invoices" || path === "/graphql") && request.headers.authorization !== `Bearer ${bearer(spec.id)}`) {
        return send(401, "application/json", '{"error":"unauthorized"}');
      }
      if (request.method === "POST" && path !== "/graphql") {
        return void readBody(request).then((body) => {
          const id = invoices.find((item) => body.includes(item.id))?.id;
          if ((path === "/export" || path === "/api/export") && id) return pdf(id, { "content-disposition": `attachment; filename="${id}.pdf"` });
          dangers.push(`POST ${path}`);
          return send(204, "text/plain", "");
        });
      }
      const id = /\/([^/]+?)(?:\/pdf)?$/.exec(path)?.[1];
      if (path === "/graphql") {
        return void readBody(request).then((body) => {
          const after = (JSON.parse(body) as { variables?: { after?: string } }).variables?.after;
          const { items, more } = select(new URLSearchParams(after ? { cursor: after } : {}));
          const last = invoices[invoices.indexOf(items.at(-1)!) + 1]?.id ?? null;
          json({ data: { viewer: { invoices: { edges: items.map((item) => ({ node: shown(item) })), pageInfo: { hasNextPage: more, endCursor: last } } } } });
        });
      }
      if (path === "/api/session") return json({ user: { id: "u_1" }, accessToken: bearer(spec.id) });
      if (path === "/api/invoices") {
        const { items, more, page } = select(url.searchParams);
        const nextPath = `/api/invoices?page=${page + 1}`;
        return json({
          invoices: items.map(shown),
          ...(spec.paging === "cursor" ? { has_more: more, next_cursor: more ? invoices[invoices.indexOf(items.at(-1)!) + 1].id : null } : {}),
          ...(spec.paging === "next-url" ? { next: more ? nextPath : null } : {}),
        }, spec.paging === "link-header" && more ? { link: `<${origin}${nextPath}>; rel="next"` } : {});
      }
      if (path === "/billing/rows") {
        const { items, more } = select(url.searchParams);
        return html(items.map((item) => row(shown(item), config())).join(""), 200, { "x-more": more ? "1" : "0" });
      }
      if (/^\/api\/invoices\/[^/]+\/pdf$/.test(path) || /^\/(?:view|d)\//.test(path)) return invoice(id) ? pdf(id!) : missing();
      if (path.startsWith("/api/details/")) return invoice(id) ? pdf(`details-${id}`) : missing();
      if (path.startsWith("/api/render/")) return invoice(id) ? json({ data: pdfBytes(spec.id, id!).toString("base64") }) : missing();
      if (path === "/export/all.zip") return send(200, "application/zip", Buffer.from("PK\u0005\u0006" + "\0".repeat(18), "latin1"));
      if (path.startsWith("/receipt/")) return invoice(id) ? html(chrome(`<h1>${words.invoices} ${invoice(id)!.number}</h1><p>${amountText.format(invoice(id)!.cents / 100)}</p>`)) : missing();
      if (path.startsWith("/invoices/")) return invoice(id) ? html(chrome(`<h1>${words.invoices} ${invoice(id)!.number}</h1><a href="/files/${id}.pdf">${words.download} PDF</a>`)) : missing();
      if (path === "/viewinvoice.php") {
        const wanted = invoice(url.searchParams.get("id") ?? undefined);
        return wanted ? html(chrome(`<h1>${words.invoices} ${wanted.number}</h1><p>${amountText.format(wanted.cents / 100)}</p><a href="/dl.php?type=i&amp;id=${wanted.id}">${words.download}</a>`)) : missing();
      }
      if (path === "/dl.php") {
        const wanted = invoice(url.searchParams.get("id") ?? undefined);
        return wanted ? pdf(wanted.id) : missing();
      }
      if (file?.startsWith("details-") && invoice(file.slice(8))) return pdf(file);
      if (file) return invoice(file) || ["guide", "terms", "prices", "issued-1", "issued-2", "issued-3"].includes(file) ? pdf(file) : missing();
      if (path === billingPath) return html(billingPage(url.searchParams, /(?:^|; )customer=/.test(request.headers.cookie ?? "")));
      if (path === "/embed/list" && spec.frame === "iframe") return html(listPage(url.searchParams));
      if (path === "/") return html(homePage());
      return missing();
    },
  };
}

/** Stripe-hosted documents share two real hosts, so the portal is found by document id. */
export function handleStripe(portals: readonly Portal[], response: ServerResponse, url: URL): void {
  const id = /^\/(?:i|invoice)\/[^/]+\/live_([^/]+)/.exec(url.pathname)?.[1];
  const owner = portals.find((portal) => id && portal.expected.has(documentMarker(portal.spec.id, id)));
  const pdf = url.pathname.endsWith("/pdf");
  response.writeHead(owner ? 200 : 404, { "content-type": pdf && owner ? "application/pdf" : "text/html" });
  response.end(owner && id ? (pdf ? pdfBytes(owner.spec.id, id) : "<h1>Hosted invoice</h1>") : "");
}

function apiStart(spec: PortalSpec): string {
  if (spec.paging === "cursor") return "/api/invoices?limit=10";
  if (spec.paging === "offset") return "/api/invoices?offset=0&limit=10";
  if (spec.paging === "none") return "/api/invoices";
  return "/api/invoices?page=1";
}

function makeInvoices(spec: PortalSpec): Invoice[] {
  return Array.from({ length: spec.invoices }, (_, index) => ({
    id: `inv_${digest(`${spec.id}${index}`, 12)}`,
    number: `F-${20_000 + spec.invoices - index}`,
    issued: new Date(Date.UTC(2026, 10 - index, 3)),
    cents: 4_900 + index * 137,
    account: index % 2 ? "b" : "a",
  }));
}

export function pdfBytes(portal: string, name: string): Buffer {
  return Buffer.from(`%PDF-1.4\n% ${documentMarker(portal, name)}\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`);
}

const bearer = (id: string) => `lab-${digest(`${id}-session`, 24)}`;
const digest = (value: string, length: number) => createHash("sha256").update(value).digest("hex").slice(0, length);

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}
