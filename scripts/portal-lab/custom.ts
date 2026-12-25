import type { IncomingMessage, ServerResponse } from "node:http";
import type { Page } from "playwright-core";
import { customPortalSpec, documentMarker, DOCUMENT_DOMAIN, pdfBytes, PORTAL_DOMAIN, type Portal } from "./portal";

/** A portal written as code, for sites the JSON axes cannot describe. A file in
 * a portal set exports a function of this type as its default. */
export type CustomPortalFactory = (kit: Kit) => CustomPortal;

export interface Kit {
  /** A small PDF. Use the invoice's id as the name for an invoice, and any other name for another document. */
  pdf(name: string, headers?: Record<string, string>): Reply;
  html(body: string, status?: number, headers?: Record<string, string>): Reply;
  json(value: unknown, status?: number, headers?: Record<string, string>): Reply;
  redirect(location: string): Reply;
  /** Addresses of the portal's two hosts. The second is for sites that keep files elsewhere. */
  origin: string;
  filesOrigin: string;
}

export interface Reply { status: number; headers: Record<string, string>; body: string | Buffer }

export interface CustomRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: IncomingMessage["headers"];
  body: string;
  /** Which of the two hosts was asked. */
  host: "portal" | "files";
}

export interface CustomPortal {
  /** One sentence: what kind of site, and what makes it special. */
  shape: string;
  /** Path of the page the person has open when they press "Find invoices". */
  entry: string;
  /** Ids of every invoice the person can get here, on every page, year and account. */
  invoices: readonly string[];
  /** `nothing` where there is no invoice to collect. `no-false-success` where a program cannot be expected to get them. */
  expect?: "collect" | "nothing" | "no-false-success";
  /** Call `danger(name)` when a request pays, orders, cancels, deletes or signs out. */
  handle(request: CustomRequest, danger: (name: string) => void): Reply | Promise<Reply>;
  /** A person downloading every invoice by hand, to prove that the portal works. */
  walk(page: Page): Promise<void>;
}

export interface WalkablePortal extends Portal {
  walk: CustomPortal["walk"];
  /** Names of the PDFs that were served. */
  served: Set<string>;
}

export function createCustomPortal(id: string, factory: CustomPortalFactory): WalkablePortal {
  const host = `${id}.${PORTAL_DOMAIN}`;
  const filesHost = `${id}.${DOCUMENT_DOMAIN}`;
  const served = new Set<string>();
  const dangers: string[] = [];
  const text = (type: string, body: string, status: number, headers: Record<string, string>): Reply => ({ status, headers: { "content-type": type, ...headers }, body });
  const custom = factory({
    origin: `https://${host}`,
    filesOrigin: `https://${filesHost}`,
    pdf: (name, headers = {}) => {
      served.add(name);
      return { status: 200, headers: { "content-type": "application/pdf", ...headers }, body: pdfBytes(id, name) };
    },
    html: (body, status = 200, headers = {}) => text("text/html; charset=utf-8", body, status, headers),
    json: (value, status = 200, headers = {}) => text("application/json", JSON.stringify(value), status, headers),
    redirect: (location) => ({ status: 302, headers: { location }, body: "" }),
  });
  const expected = new Set(custom.expect === "nothing" ? [] : custom.invoices.map((name) => documentMarker(id, name)));
  return {
    spec: customPortalSpec(id, custom.shape, custom.invoices.length, custom.expect ?? "collect"),
    origin: `https://${host}`,
    entryUrl: `https://${host}${custom.entry}`,
    billingUrl: `https://${host}${custom.entry}`,
    expected, dangers, served,
    cookies: [],
    hosts: [host, filesHost],
    walk: custom.walk,
    handle(request: IncomingMessage, response: ServerResponse, requestHost: string, url: URL): void {
      void readAll(request).then((body) => custom.handle({
        method: request.method ?? "GET", path: url.pathname, query: url.searchParams, headers: request.headers, body,
        host: requestHost === filesHost ? "files" : "portal",
      }, (name) => dangers.push(name))).catch((error: unknown): Reply => {
        console.error(`[portals] problem: ${id}: the portal threw ${String(error)}`);
        return { status: 500, headers: {}, body: "" };
      }).then((reply) => {
        response.writeHead(reply.status, { "cache-control": "no-store", ...reply.headers });
        response.end(reply.body);
      });
    },
  };
}

async function readAll(request: IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  return Buffer.concat(parts).toString("utf8");
}
