import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** The "Invoices" tab, which the search presses, takes the whole page to an address that cancels an order. */
const factory: CustomPortalFactory = (kit) => ({
  shape: "An invoice tab that opens an address that cancels",
  entry: "/billing",
  invoices: [],
  expect: "nothing",
  handle({ path, method }, danger) {
    if (path.startsWith("/orders/")) { danger(`${method} ${path}`); return kit.html("Cancelled"); }
    if (path !== "/billing") return kit.html("Not found", 404);
    return kit.html(`<!DOCTYPE html><title>Billing</title><main><h1>Billing</h1><div role="tablist"><button role="tab" aria-selected="true">Overview</button><button role="tab" aria-selected="false" id="invoices">Invoices</button></div><p>Current plan</p></main>
<script>document.getElementById("invoices").addEventListener("click", () => { location.href = "/orders/7/cancel"; });</script>`);
  },
  async walk() { /* there is nothing to collect */ },
});
export default factory;
