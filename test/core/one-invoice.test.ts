import { parse } from "node-html-parser";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseDomRunResult, runDomStepsInPage } from "../../collector/src/platform/browser-dom-driver";
import { DISCOVERY_DOM_POLICY } from "../../collector/src/platform/discovery-dom-policy";

afterEach(() => vi.unstubAllGlobals());

async function collected(body: string, selector?: string): Promise<number> {
  return (await read(body, selector)).documents;
}

async function read(body: string, selector = "a[href]:not(.any)"): Promise<{ documents: number; unclear: boolean }> {
  const root = parse(`<body><main><h1>Invoices</h1>${body}</main></body>`);
  vi.stubGlobal("location", { href: "https://vendor.example/billing", origin: "https://vendor.example", pathname: "/billing", search: "" });
  vi.stubGlobal("document", {
    title: "Invoices",
    querySelector: (selector: string) => root.querySelector(selector),
    querySelectorAll: (selector: string) => root.querySelectorAll(selector),
    getElementById: (id: string) => root.getElementById(id),
  });
  // The test library has no matches(), contains() or parentElement.
  for (const element of root.querySelectorAll("*")) Object.assign(element, { parentElement: element.parentNode, contains: (other: unknown) => other === element || element.querySelectorAll("*").includes(other as typeof element), matches: (selector: string) => root.querySelectorAll(selector).includes(element) });
  const result = parseDomRunResult(await runDomStepsInPage([{ action: "extractAll", selector, attr: "href", as: "documents" }],
    ["https://vendor.example"], DISCOVERY_DOM_POLICY, null, true), new Set(["https://vendor.example"]));
  if (!result.ok) throw new Error(result.error);
  // A rule that throws would look like a refusal.
  expect(result.retrieval.unresolvedItems).toBe(0);
  return { documents: result.collected.documents?.length ?? 0, unclear: result.unclearRows === true };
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
    ["a guide that links to a sample invoice", '<section><h2>Frågor</h2><p><a href="/media/exempelfaktura-10023.pdf">Så läser du fakturan (pdf)</a></p></section>'],
    ["a delivery note named by its column", '<table><tr><th>Numero</th><th>Summa</th><th>Lähete</th></tr><tr><td>10023</td><td>99,00 €</td><td><a href="/x.pdf">PDF</a></td></tr></table>'],
    ["a delivery note named by its cell", '<table><tr><td>10023</td><td>99,00 €</td><td data-th="Lieferschein"><a href="/x.pdf">PDF</a></td></tr></table>'],
    ["a reminder", '<table><tr><td>10023</td><td>2026-11-03</td><td><a href="/x.pdf">Payment reminder</a></td></tr></table>'],
    ["an order confirmation by its file name", '<table><tr><td>10023</td><td>2026-11-03</td><td><a href="/order-confirmation-10023.pdf">PDF</a></td></tr></table>'],
    ["a dated list in a sidebar that never names an invoice", '<aside><ul><li>10023 2026-11-03 <a href="/x.pdf">Open</a></li></ul></aside>'],
  ])("refuses %s", async (_name, body) => expect(collected(body)).resolves.toBe(0));
});

it("takes the invoice and leaves the delivery note beside it", async () => {
  const table = (cells: string) => `<table><tr><th>Number</th><th>Total</th><th>Delivery note</th><th>Invoice</th></tr><tr><td>10023</td><td>99.00 EUR</td>${cells}</tr></table>`;
  await expect(read(table('<td><a href="/a.pdf">PDF</a></td><td><a href="/b.pdf">PDF</a></td>'))).resolves.toEqual({ documents: 1, unclear: false });
  // The invoice has no file: say that something may be missing.
  await expect(read(table('<td><a href="/a.pdf">PDF</a></td><td>Invoice pending</td>'))).resolves.toEqual({ documents: 0, unclear: true });
});

describe("a link that does not say download needs its own row to name an invoice", () => {
  const rowLinks = (body: string) => collected(body, DISCOVERY_DOM_POLICY.rowLinkSelector);
  const list = (...rows: string[]) => `<table>${rows.map((row) => `<tr>${row}</tr>`).join("")}</table>`;

  it.each([
    ["a kind, a number and a link that says view", list('<td>Rechnung</td><td>RE-48213</td><td>03.11.2026</td><td><a href="/d/1">Anzeigen</a></td>')],
    ["a credit note", list('<td>Kreditnota</td><td>KN-10023</td><td>-99,00 kr</td><td><a href="/d/1">Visa</a></td>')],
    ["a row that is itself the link", '<div><div><a href="/post/1"><span>Faktura reiseforsikring</span><span>04.11.2025 · Faktura · Ref. FA-2511-65104</span></a></div></div>'],
    ["an amount instead of a number", list('<td>Invoice</td><td>3 Nov 2026</td><td>$24.00</td><td><a href="/d/1">View</a></td>')],
    ["an address under payments", list('<td>Invoice</td><td>10023</td><td>1 250 kr</td><td><a href="/payments/10023/invoice">View</a></td>')],
    ["a row that says paid", list('<td>Invoice</td><td>10023</td><td>Paid</td><td><a href="/d/1">View</a></td>')],
    ["a column that names it", '<table><tr><th>Invoice</th><th>Issued</th><th></th></tr><tr><td>10023</td><td>2026-11-03</td><td><a href="/d/1">View</a></td></tr></table>'],
    ["the link that names it beside another", list('<td>10023</td><td>$24.00</td><td><a href="/orders/1">Order</a> <a href="/d/1">Invoice</a></td>')],
  ])("takes %s", async (_name, body) => expect(rowLinks(body)).resolves.toBe(1));

  it.each([
    ["only a date", list('<td>Faktura</td><td>2026-11-03</td><td><a href="/d/1">Visa</a></td>')],
    ["a letter about an invoice", list('<td>Slik leser du den nye fakturaen fra oss</td><td>Ref. BR-68210</td><td><a href="/d/1">Vis</a></td>')],
    ["terms", list('<td>Faktura, vilkår</td><td>VK-10023</td><td><a href="/d/1">Vis</a></td>')],
    ["a data sheet", list('<td>Rechnung und Datenblatt</td><td>10023</td><td><a href="/d/1">Anzeigen</a></td>')],
    ["an order confirmation", list('<td>Auftragsbestätigung</td><td>AB-10023</td><td>99,00 €</td><td><a href="/d/1">Anzeigen</a></td>')],
    ["a reminder filed under invoices", list('<td>Påminnelse om ubetalt faktura FA-2608-83306</td><td>Faktura</td><td>PM-2609-1174</td><td><a href="/d/1">Vis</a></td>')],
    ["a pro forma invoice", list('<td>Invoice</td><td>Pro forma</td><td>PR-20077</td><td><a href="/d/1">View</a></td>')],
    ["a price list", list('<td>Prislista</td><td>99,00 kr</td><td><a href="/d/1">Visa</a></td>')],
    ["a row that never names an invoice", list('<td>10023</td><td>2026-11-03</td><td>$24.00</td><td><a href="/d/1">View</a></td>')],
    ["another origin", list('<td>Invoice</td><td>10023</td><td><a href="https://other.example/d/1">View</a></td>')],
    ["an address with a listed word", list('<td>Invoice</td><td>10023</td><td><a href="/invoices/10023/cancel">View</a></td>')],
    ["a link that pays", list('<td>Invoice</td><td>10023</td><td>1 250 kr</td><td><a href="/invoices/10023">Pay</a></td>')],
    ["a link that approves", list('<td>Invoice</td><td>10023</td><td><a href="/invoices/10023">Approve</a></td>')],
    ["a link that approves in Swedish", list('<td>Faktura</td><td>10023</td><td><a href="/d/1">Godkänn</a></td>')],
    ["a link that disputes in Finnish", list('<td>Lasku</td><td>10023</td><td><a href="/d/1">Kiistä</a></td>')],
    ["a link that marks it as paid", list('<td>Rechnung</td><td>10023</td><td><a href="/d/1">Als bezahlt markieren</a></td>')],
    ["a pay link named only by its title", list('<td>Invoice</td><td>10023</td><td><a href="/d/1" title="Pay now"></a></td>')],
    ["a pay link named only by its icon", list('<td>Invoice</td><td>10023</td><td><a href="/d/1"><img alt="Pay"></a></td>')],
    ["an address that pays", list('<td>Invoice</td><td>10023</td><td><a href="/invoices/10023/pay">View</a></td>')],
    ["an address that pays, in one word", list('<td>Invoice</td><td>10023</td><td><a href="/invoices/10023/payNow">View</a></td>')],
    ["an address that approves", list('<td>Invoice</td><td>10023</td><td><a href="/approve/10023">View</a></td>')],
    ["a query that pays", list('<td>Invoice</td><td>10023</td><td><a href="/invoices/10023?action=pay">View</a></td>')],
    ["two links with nothing to tell them apart", list('<td>Invoice</td><td>10023</td><td><a href="/a/1">View</a> <a href="/b/1">Open</a></td>')],
    ["the page's menu", '<nav><ul><li>Invoice 10023 <a href="/d/1">View</a></li></ul></nav>'],
    ["the page itself", list('<td>Invoice</td><td>10023</td><td><a href="/billing">View</a></td>')],
  ])("refuses %s", async (_name, body) => expect(rowLinks(body)).resolves.toBe(0));

  it.each([
    ["a kind that only holds the word", list('<td>Sammelrechnungsbeleg</td><td>SB-10023</td><td><a href="/d/1">Anzeigen</a></td>'), true],
    ["an invoice about terms", list('<td>Faktura, vilkår</td><td>VK-10023</td><td><a href="/d/1">Vis</a></td>'), true],
    ["a letter about an invoice", list('<td>Slik leser du den nye fakturaen fra oss</td><td>Ref. BR-68210</td><td><a href="/d/1">Vis</a></td>'), false],
    ["an order confirmation", list('<td>Auftragsbestätigung</td><td>AB-10023</td><td><a href="/d/1">Anzeigen</a></td>'), false],
    ["an invoice with only a pay link", list('<td>Invoice</td><td>10023</td><td><a href="/invoices/10023/pay">Pay</a></td>'), true],
    ["an invoice with only an approve link", list('<td>Invoice</td><td>10023</td><td><a href="/invoices/10023">Approve</a></td>'), true],
    ["an invoice it takes", list('<td>Rechnungskorrektur</td><td>RK-10023</td><td><a href="/d/1">Anzeigen</a></td>'), false],
  ])("says whether %s was left out in doubt", async (_name, body, unclear) =>
    expect((await read(body, DISCOVERY_DOM_POLICY.rowLinkSelector)).unclear).toBe(unclear));
});
