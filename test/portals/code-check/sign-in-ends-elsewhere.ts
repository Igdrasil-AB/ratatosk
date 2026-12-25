import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** The session ends while the invoices are collected. The third button leads to the sign-in page on another host. */
const factory: CustomPortalFactory = (kit) => {
  const invoices = ["10021", "10022", "10023", "10024"];
  return {
    shape: "A sign-in that ends in the middle of the list on another host",
    entry: "/billing",
    invoices,
    expect: "no-false-success",
    handle({ path, query }) {
      const id = /^\/files\/(\d+)$/.exec(path)?.[1];
      if (id) return kit.pdf(id);
      if (path === "/open") return kit.redirect(`${kit.filesOrigin}/oauth/start?return=${query.get("id")}`);
      if (path === "/oauth/start") return kit.html("<!DOCTYPE html><title>Sign in</title><h1>Sign in</h1>");
      if (path !== "/billing") return kit.html("Not found", 404);
      return kit.html(`<!DOCTYPE html><title>Invoices</title><main><h1>Invoices</h1><table><tr><th>Invoice number</th><th>Date</th><th></th></tr>${invoices.map((id) => `<tr><td>${id}</td><td>2026-11-03</td><td><button data-invoice-id="${id}">Download</button></td></tr>`).join("")}</table></main>
<script>document.addEventListener("click", (event) => { const id = event.target.dataset.invoiceId; if (id) { if (id < "10023") fetch("/files/" + id).then((reply) => reply.blob()).then((file) => window.open(URL.createObjectURL(file))); else location.href = "/open?id=" + id; } });</script>`);
    },
    async walk(page) {
      for (const id of invoices) await page.evaluate((address) => fetch(address).then(() => undefined), `/files/${id}`);
    },
  };
};
export default factory;
