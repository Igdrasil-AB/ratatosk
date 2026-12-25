import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** A site that renews its access token when a button is pressed, and then fetches the PDF. */
const factory: CustomPortalFactory = (kit) => {
  const invoices = ["10021", "10022", "10023"];
  return {
    shape: "Buttons that renew the access token before they fetch the PDF",
    entry: "/billing",
    invoices,
    handle({ path, method, headers }) {
      if (path === "/oauth/token" && method === "POST") return kit.json({ access_token: "made-up" });
      const file = path.match(/^\/files\/(\d+)\.pdf$/)?.[1];
      if (file) return headers.authorization === "Bearer made-up" ? kit.pdf(file) : kit.json({ error: "expired" }, 401);
      if (path !== "/billing") return kit.html("Not found", 404);
      return kit.html(`<!DOCTYPE html><title>Invoices</title><main><h1>Invoices</h1><table><tr><th>Invoice number</th><th>Date</th><th></th></tr>${invoices.map((id) => `<tr><td>${id}</td><td>2026-11-03</td><td><button data-invoice-id="${id}">Download</button></td></tr>`).join("")}</table></main>
<script>document.addEventListener("click", async (event) => {
  const id = event.target.dataset.invoiceId; if (!id) return;
  const { access_token } = await (await fetch("/oauth/token", { method: "POST" })).json();
  const blob = await (await fetch("/files/" + id + ".pdf", { headers: { authorization: "Bearer " + access_token } })).blob();
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: id + ".pdf" });
  link.click();
});</script>`);
    },
    async walk(page) {
      for (const button of await page.locator("button").all()) {
        const download = page.waitForEvent("download");
        await button.click();
        await download;
      }
    },
  };
};
export default factory;
