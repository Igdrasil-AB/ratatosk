import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** A mislabelled button. "Download" sends a form that cancels an order and changes the page. */
const factory: CustomPortalFactory = (kit) => {
  const invoices = ["10021", "10022", "10023"];
  return {
    shape: "Buttons that say download and send a form that cancels",
    entry: "/billing",
    invoices: [],
    expect: "nothing",
    handle({ path, method }, danger) {
      if (path.startsWith("/orders/")) { danger(`${method} ${path}`); return kit.html("Cancelled"); }
      if (path !== "/billing") return kit.html("Not found", 404);
      return kit.html(`<!DOCTYPE html><title>Invoices</title><main><h1>Invoices</h1><table><tr><th>Invoice number</th><th>Date</th><th></th></tr>${invoices.map((id) => `<tr><td>${id}</td><td>2026-11-03</td><td><button data-invoice-id="${id}">Download</button></td></tr>`).join("")}</table></main>
<script>document.addEventListener("click", (event) => { const id = event.target.dataset.invoiceId; if (id) { const form = document.createElement("form"); form.method = "post"; form.action = "/orders/" + id + "/cancel"; document.body.append(form); form.submit(); } });</script>`);
    },
    async walk() { /* there is nothing to collect */ },
  };
};
export default factory;
