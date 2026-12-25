import { parse } from "node-html-parser";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runDomStepsInPage } from "../../collector/src/platform/browser-dom-driver";
import { DISCOVERY_DOM_POLICY } from "../../collector/src/platform/discovery-dom-policy";

afterEach(() => vi.unstubAllGlobals());

async function collect(rows: string): Promise<string[]> {
  const root = parse(`<main><h1>Invoices</h1><table>${rows}</table></main>`);
  vi.stubGlobal("location", { href: "https://vendor.example/billing", pathname: "/billing" });
  vi.stubGlobal("document", {
    title: "Invoices",
    querySelector: (selector: string) => root.querySelector(selector),
    querySelectorAll: (selector: string) => root.querySelectorAll(selector),
    getElementById: (id: string) => root.getElementById(id),
  });
  const result = await runDomStepsInPage([{ action: "extractAll", selector: "a[href]", attr: "href", as: "documents" }],
    ["https://vendor.example"], DISCOVERY_DOM_POLICY, null, true);
  if (!result.ok) throw new Error(result.error);
  return (result.collected.documents ?? []).map((url) => new URL(url).pathname.slice(1, -4));
}

describe("several files in one invoice row", () => {
  it.each([
    ["the download, not the list of calls", ["Ladda ner", "Samtalsspecifikation"], ["f0"]],
    ["the invoice, not another download", ["Download usage report", "Download invoice"], ["f1"]],
    ["both when both are for the books", ["Invoice", "Receipt"], ["f0", "f1"]],
    ["both when nothing tells them apart", ["January", "February"], ["f0", "f1"]],
    ["the only file, whatever it is called", ["Show"], ["f0"]],
  ])("takes %s", async (_name, labels, expected) => {
    const links = labels.map((label, index) => `<a href="/f${index}.pdf">${label}</a>`).join(" ");
    await expect(collect(`<tr><td>10010</td><td>2026-11-03</td><td>${links}</td></tr>`)).resolves.toEqual(expected);
  });

  it("judges each row on its own", async () => {
    await expect(collect('<tr><td>2026-11-03</td><td>99 kr</td><td><a href="/a.pdf">Download invoice</a></td></tr><tr><td>2026-10-03</td><td>99 kr</td><td><a href="/b.pdf">Show</a></td></tr>')).resolves.toEqual(["a", "b"]);
  });
});
