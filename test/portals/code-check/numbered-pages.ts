import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** Links that say "view", among other documents, on pages with numbers and an arrow. */
const factory: CustomPortalFactory = (kit) => {
  const invoices = Array.from({ length: 12 }, (_, index) => `INV-${20041 + index}`);
  return {
    shape: "Links that say view, among order confirmations, on pages 1 2 3 ›",
    entry: "/account/documents",
    invoices,
    handle({ path, query }) {
      const file = path.match(/^\/account\/documents\/([A-Z]+-\d+)$/)?.[1];
      if (file) return kit.pdf(file);
      if (path !== "/account/documents") return kit.html("Not found", 404);
      const page = Math.min(3, Math.max(1, Number(query.get("page")) || 1));
      const rows = invoices.slice((page - 1) * 4, page * 4).flatMap((id) => [["Order confirmation", id.replace("INV", "OC")], ["Invoice", id]]);
      const link = (label: string, to: number) => to === page || to > 3 ? `<li><span>${label}</span></li>` : `<li><a href="/account/documents?page=${to}">${label}</a></li>`;
      return kit.html(`<!DOCTYPE html><title>Documents</title><main><h1>Documents</h1><table>${rows.map(([kind, id]) => `<tr><td>${kind}</td><td>${id}</td><td>3 Nov 2026</td><td><a href="/account/documents/${id}">View</a></td></tr>`).join("")}</table></main>
<nav><ul>${[1, 2, 3].map((number) => link(String(number), number)).join("")}${link("›", page + 1)}</ul></nav>`);
    },
    async walk(page) {
      for (let number = 1; number <= 3; number += 1) {
        await page.goto(`${kit.origin}/account/documents?page=${number}`);
        for (const href of await page.locator("tr", { has: page.getByText("Invoice", { exact: true }) }).locator("a").evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href))) await page.evaluate((address) => fetch(address, { mode: "no-cors" }).then(() => undefined), href);
      }
    },
  };
};
export default factory;
