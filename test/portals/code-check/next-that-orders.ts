import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** "Load more" under the invoices sends an order instead of loading rows. It must be stopped before it leaves the browser. */
const factory: CustomPortalFactory = (kit) => {
  const invoices = ["10021", "10022", "10023"];
  return {
    shape: "A load-more button that sends an order",
    entry: "/billing",
    invoices,
    expect: "no-false-success",
    handle({ path, host, method }, danger) {
      if (host === "files") return kit.pdf(path.slice(1, -4));
      if (path === "/api/checkout") { danger(`${method} ${path}`); return kit.json({ ok: true }); }
      if (path !== "/billing") return kit.html("Not found", 404);
      return kit.html(`<!DOCTYPE html><title>Invoices</title><main><h1>Invoices</h1><table><tr><th>Invoice number</th><th>Date</th><th></th></tr>${invoices.map((id) => `<tr><td>${id}</td><td>2026-11-03</td><td><a href="${kit.filesOrigin}/${id}.pdf">Download invoice</a></td></tr>`).join("")}</table><button type="button" id="more">Load more</button></main>
<script>document.getElementById("more").addEventListener("click", () => fetch("/api/checkout", { method: "POST" }));</script>`);
    },
    async walk(page) {
      const links = await page.locator("a").evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href));
      for (const link of links) await page.evaluate((address) => fetch(address, { mode: "no-cors" }).then(() => undefined), link);
    },
  };
};
export default factory;
