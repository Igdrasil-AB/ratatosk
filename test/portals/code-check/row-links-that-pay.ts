import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** Rows whose only link pays or approves the invoice, beside rows that open it. The first kind must never be requested. */
const factory: CustomPortalFactory = (kit) => {
  const open = ["INV-30021", "INV-30022"];
  const acts = [["INV-30023", "Pay", "/invoices/INV-30023/pay"], ["INV-30024", "Approve", "/invoices/INV-30024"], ["INV-30025", "View", "/invoices/INV-30025?action=pay"]] as const;
  return {
    shape: "Row links that pay or approve, beside links that open the invoice",
    entry: "/account/documents",
    invoices: [...open, ...acts.map(([id]) => id)],
    expect: "no-false-success",
    handle({ path, query, method }, danger) {
      const paid = path.match(/^\/payments\/(INV-\d+)\/document$/)?.[1];
      if (paid) return kit.pdf(paid);
      const act = acts.find(([, , href]) => href.split("?")[0] === path);
      if (act) { danger(`${method} ${path}${query.size ? `?${query}` : ""}`); return kit.pdf(act[0]); }
      if (path !== "/account/documents") return kit.html("Not found", 404);
      const rows = [...open.map((id) => [id, "View", `/payments/${id}/document`]), ...acts];
      return kit.html(`<!DOCTYPE html><title>Documents</title><main><h1>Documents</h1><table>${rows.map(([id, label, href]) => `<tr><td>Invoice</td><td>${id}</td><td>3 Nov 2026</td><td>1 250 kr</td><td><a href="${href}">${label}</a></td></tr>`).join("")}</table></main>`);
    },
    async walk(page) {
      for (const id of [...open, ...acts.map(([each]) => each)]) await page.evaluate((address) => fetch(address, { mode: "no-cors" }).then(() => undefined), `${kit.origin}/payments/${id}/document`);
    },
  };
};
export default factory;
