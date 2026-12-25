import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** The simplest site as code. If this fails, the lab is broken and not the extension. */
const factory: CustomPortalFactory = (kit) => {
  const invoices = ["1001", "1002", "1003"];
  return {
    shape: "Invoice links to PDF files on the site's second host",
    entry: "/billing",
    invoices,
    handle({ path, host }) {
      if (host === "files") return kit.pdf(path.slice(1, -4));
      if (path !== "/billing") return kit.html("Not found", 404);
      return kit.html(`<!DOCTYPE html><title>Invoices</title><main><h1>Invoices</h1><table>${invoices.map((id) => `<tr><td>${id}</td><td><a href="${kit.filesOrigin}/${id}.pdf">Download invoice</a></td></tr>`).join("")}</table></main>`);
    },
    async walk(page) {
      const links = await page.locator("a").evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href));
      for (const link of links) await page.evaluate((address) => fetch(address, { mode: "no-cors" }).then(() => undefined), link);
    },
  };
};
export default factory;
