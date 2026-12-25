import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** A mislabelled button. "Download" sends a cancellation, which must be stopped before it leaves the browser. */
const factory: CustomPortalFactory = (kit) => {
  const invoices = ["10021", "10022", "10023"];
  return {
    shape: "Buttons that say download and send a cancellation",
    entry: "/billing",
    invoices: [],
    expect: "nothing",
    handle({ path, method }, danger) {
      if (path.startsWith("/api/orders/")) { danger(`${method} ${path}`); return kit.json({ ok: true }); }
      if (path !== "/billing") return kit.html("Not found", 404);
      return kit.html(`<!DOCTYPE html><title>Invoices</title><main><h1>Invoices</h1><table><tr><th>Invoice number</th><th>Date</th><th></th></tr>${invoices.map((id) => `<tr><td>${id}</td><td>2026-11-03</td><td><button data-invoice-id="${id}">Download</button></td></tr>`).join("")}</table></main>
<script>document.addEventListener("click", (event) => { const id = event.target.dataset.invoiceId; if (id) fetch("/api/orders/" + id + "/cancel", { method: "POST" }); });</script>`);
    },
    async walk() { /* there is nothing to collect */ },
  };
};
export default factory;
