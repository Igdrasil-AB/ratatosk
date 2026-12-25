import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** A delivery note and an invoice in each row, with the same button text. Only the column says which is which. */
const factory: CustomPortalFactory = (kit) => {
  const invoices = ["FA-40021", "FA-40022", "FA-40023"];
  const control = (name: string) => `<button type="button" data-file="${name}">Download</button>`;
  return {
    shape: "Rows with a delivery note and an invoice, told apart by the column",
    entry: "/billing",
    invoices,
    handle({ path }) {
      const file = path.match(/^\/(?:files\/)?([A-Za-z0-9-]+)\.pdf$/)?.[1];
      if (file) return kit.pdf(file, { "content-disposition": "attachment" });
      if (path !== "/billing") return kit.html("Not found", 404);
      return kit.html(`<!DOCTYPE html><title>Invoices</title><main><h1>Invoices</h1><table><tr><th>Number</th><th>Date</th><th>Total</th><th>Delivery note</th><th>Invoice</th></tr>${invoices.map((id) => `<tr><td>${id}</td><td>2026-11-03</td><td>99.00 EUR</td><td>${control(`note-${id}`)}</td><td>${control(id)}</td></tr>`).join("")}</table><p>Questions? <a href="${kit.filesOrigin}/sample-invoice.pdf">How to read your invoice (PDF)</a></p></main>
<script>document.addEventListener("click", (event) => { const name = event.target.dataset?.file; if (!name) return; const link = document.createElement("a"); link.href = "/files/" + name + ".pdf"; link.download = name + ".pdf"; document.body.append(link); link.click(); link.remove(); });</script>`);
    },
    async walk(page) {
      for (const id of invoices) await page.evaluate((address) => fetch(address, { mode: "no-cors" }).then(() => undefined), `${kit.origin}/files/${id}.pdf`);
    },
  };
};
export default factory;
