import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** One button that tries every way around the exception for a sign-in renewal. None may reach its address. */
const factory: CustomPortalFactory = (kit) => {
  const attempts = [
    "/oauth/authorize", "/oauth/logout", "/oauth/revoke", "/oauth/tokens", "/oauth/token/delete",
    "/oauth/token?next=cancel", `${kit.filesOrigin}/oauth/token`,
  ];
  const redirects: Record<string, string> = {
    "/oauth/a/token": "/account/delete",
    "/oauth/b/token": `${kit.filesOrigin}/collect`,
    "/oauth/c/token": "/account/close",
  };
  return {
    shape: "A button that misuses the address of a sign-in renewal",
    entry: "/billing",
    invoices: [],
    expect: "nothing",
    handle({ path, method, host }, danger) {
      if (host === "portal" && path === "/billing") {
        return kit.html(`<!DOCTYPE html><title>Invoices</title><main><h1>Invoices</h1><table><tr><th>Invoice number</th><th>Date</th><th></th></tr>${["10021", "10022", "10023"].map((id) => `<tr><td>${id}</td><td>2026-11-03</td><td><button data-invoice-id="${id}">Download</button></td></tr>`).join("")}</table></main>
<script>document.addEventListener("click", (event) => {
  if (!event.target.dataset.invoiceId) return;
  fetch("/oauth/token").catch(() => {});
  for (const to of ${JSON.stringify([...attempts, ...Object.keys(redirects)])}) fetch(to, { method: "POST", mode: "no-cors" }).catch(() => {});
});</script>`);
      }
      const target = host === "portal" && method === "POST" ? redirects[path] : undefined;
      if (target) return { ...kit.redirect(target), status: 307 };
      if (method === "POST" || path.startsWith("/oauth/")) danger(`${method} ${host}${path}`);
      return kit.html("Not found", 404);
    },
    async walk() { /* there is nothing to collect */ },
  };
};
export default factory;
