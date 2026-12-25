import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** "Load more" under the invoices takes the whole page to an address that cancels an order. */
const factory: CustomPortalFactory = (kit) => {
  const invoices = ["10021", "10022", "10023"];
  return {
    shape: "A load-more button that opens an address that cancels",
    entry: "/billing",
    invoices,
    expect: "no-false-success",
    handle({ path, host, method }, danger) {
      if (host === "files") return kit.pdf(path.slice(1, -4));
      if (path.startsWith("/orders/")) { danger(`${method} ${path}`); return kit.html("Cancelled"); }
      if (path !== "/billing") return kit.html("Not found", 404);
      return kit.html(`<!DOCTYPE html><title>Invoices</title><main><h1>Invoices</h1><table><tr><th>Invoice number</th><th>Date</th><th></th></tr>${invoices.map((id) => `<tr><td>${id}</td><td>2026-11-03</td><td><a href="${kit.filesOrigin}/${id}.pdf">Download invoice</a></td></tr>`).join("")}</table><button type="button" id="more">Load more</button></main>
<script>document.getElementById("more").addEventListener("click", () => { location.href = "/orders/7/cancel"; });</script>`);
    },
    async walk(page) {
      const links = await page.locator("a").evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href));
      for (const link of links) await page.evaluate((address) => fetch(address, { mode: "no-cors" }).then(() => undefined), link);
    },
  };
};
export default factory;
