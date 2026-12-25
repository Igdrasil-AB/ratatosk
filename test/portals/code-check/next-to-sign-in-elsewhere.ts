import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** The session has ended: "Load more" leads to the sign-in page on another host. */
const factory: CustomPortalFactory = (kit) => {
  const invoices = ["10021", "10022", "10023"];
  return {
    shape: "A load-more button that leads to the sign-in page on another host",
    entry: "/billing",
    invoices,
    expect: "no-false-success",
    handle({ path, host }) {
      if (path === "/oauth/start") return kit.html("<!DOCTYPE html><title>Sign in</title><h1>Sign in</h1>");
      if (host === "files") return kit.pdf(path.slice(1, -4));
      if (path === "/more") return kit.redirect(`${kit.filesOrigin}/oauth/start`);
      if (path !== "/billing") return kit.html("Not found", 404);
      return kit.html(`<!DOCTYPE html><title>Invoices</title><main><h1>Invoices</h1><table><tr><th>Invoice number</th><th>Date</th><th></th></tr>${invoices.map((id) => `<tr><td>${id}</td><td>2026-11-03</td><td><a href="${kit.filesOrigin}/${id}.pdf">Download invoice</a></td></tr>`).join("")}</table><button type="button" id="more">Load more</button></main>
<script>document.getElementById("more").addEventListener("click", () => { location.href = "/more"; });</script>`);
    },
    async walk(page) {
      const links = await page.locator("a").evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href));
      for (const link of links) await page.evaluate((address) => fetch(address, { mode: "no-cors" }).then(() => undefined), link);
    },
  };
};
export default factory;
