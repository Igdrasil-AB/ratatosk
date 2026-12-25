import { parse } from "node-html-parser";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runDomStepsInPage } from "../../collector/src/platform/browser-dom-driver";
import { DISCOVERY_DOM_POLICY } from "../../collector/src/platform/discovery-dom-policy";

afterEach(() => vi.unstubAllGlobals());

async function collected(body: string): Promise<number> {
  const root = parse(`<body><main><h1>Invoices</h1>${body}</main></body>`);
  vi.stubGlobal("location", { href: "https://vendor.example/billing", pathname: "/billing" });
  vi.stubGlobal("document", {
    title: "Invoices",
    querySelector: (selector: string) => root.querySelector(selector),
    querySelectorAll: (selector: string) => root.querySelectorAll(selector),
    getElementById: (id: string) => root.getElementById(id),
  });
  // The test library has no matches() or parentElement.
  for (const element of root.querySelectorAll("*")) Object.assign(element, { parentElement: element.parentNode, matches: (selector: string) => root.querySelectorAll(selector).includes(element) });
  const result = await runDomStepsInPage([{ action: "extractAll", selector: "a[href]", attr: "href", as: "documents" }],
    ["https://vendor.example"], DISCOVERY_DOM_POLICY, null, true);
  if (!result.ok) throw new Error(result.error);
  return result.collected.documents?.length ?? 0;
}

describe("a document needs signs of one invoice in its own row or card", () => {
  it.each([
    ["number and date in a row", '<table><tr><td>10023</td><td>2026-11-03</td><td><a href="/x.pdf">Open</a></td></tr></table>'],
    ["month and amount in a list", '<ul><li><b>December 2026</b><span>1 147 kr</span><a href="/x.pdf">Visa</a></li></ul>'],
    ["date in words and amount", '<ul><li><b>3. november</b><span>DKK 1.206,95</span><a href="/x.pdf">Vis</a></li></ul>'],
    ["one sign and a label that names it", '<ul><li>2026-11-03 <a href="/x.pdf">Invoice</a></li></ul>'],
    ["one sign and a column that names it", '<table><tr><th>Invoice number</th><th></th></tr><tr><td>10023</td><td><a href="/x.pdf">Open</a></td></tr></table>'],
    ["a number in its own file name", '<p><a href="/invoice-10023.pdf">Download</a></p>'],
    ["an invoice in a sidebar that names it", '<aside><ul><li>10023 2026-11-03 <a href="/x.pdf">Latest invoice</a></li></ul></aside>'],
    ["a card without a row element", '<div><div><span>10023</span><span>$24.00</span></div><p><a href="/x.pdf">Open</a></p></div>'],
  ])("takes %s", async (_name, body) => expect(collected(body)).resolves.toBe(1));

  it.each([
    ["a guide to the invoice", '<ul><li><a href="/how-to-read-your-invoice.pdf">How to read your invoice (PDF)</a></li></ul>'],
    ["a price list with a year and a file size", '<ul><li><a href="/prislista-foretag-2026.pdf">Prislista företag (PDF, 1.25 MB)</a></li></ul>'],
    ["a price list by the week", '<p><a href="/dok/prisliste-uge-52.pdf">Prisliste uge 52</a> | <a href="/dok/vilkaar.pdf">Vilkår</a></p>'],
    ["a contract with only a date", '<ul><li>Hyreskontrakt <span>2026-11-04</span> <a href="/k.pdf">Öppna</a></li></ul>'],
    ["a link beside a table of invoices", '<div><table><tr><td>10023</td><td>2026-11-03</td></tr><tr><td>10024</td><td>2026-12-03</td></tr></table><a href="/x.pdf">Invoice terms explained</a></div>'],
    ["a list of transactions beside a download button", '<table><tr><td>10023</td><td>2026-11-03</td><td><a href="/x.pdf">Tankninger</a> <button>Hent</button></td></tr></table>'],
    ["a dated list in a sidebar that never names an invoice", '<aside><ul><li>10023 2026-11-03 <a href="/x.pdf">Open</a></li></ul></aside>'],
  ])("refuses %s", async (_name, body) => expect(collected(body)).resolves.toBe(0));
});
