import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

/** An app's settings page. The list sits below plans and cards, in custom elements, with a date button and an icon in each row. */
const factory: CustomPortalFactory = (kit) => {
  const invoices = Array.from({ length: 8 }, (_, index) => `T4410-${String(8 - index).padStart(2, "0")}1726`);
  const months = ["August", "July", "June", "May", "April", "March", "February", "January"];
  return {
    shape: "The same settings page with rows named by their class: rows as custom elements, a date button and an icon that says Download only to screen readers",
    entry: "/settings/billing",
    invoices,
    handle({ path }, danger) {
      const file = path.match(/^\/api\/invoice\/(T4410-\d+)$/)?.[1];
      if (file && invoices.includes(file)) return kit.pdf(file);
      if (/^\/api\/(?:plan|card|logout)/.test(path)) { danger(path); return kit.json({}); }
      if (path !== "/settings/billing") return kit.html("Not found", 404);
      const cell = (name: string, body: string) => `<div class="app-invoice-history-section__cell app-invoice-history-section__cell--${name}">${body}</div>`;
      const rows = invoices.map((id, index) => `<app-history-row><div class="app-invoice-history-section__row">${cell("date", `<button type="button" class="app-invoice-history-section__date" data-open="${id}">${months[index]} 17, 2026</button>`)}${cell("number", id)}${cell("amount", "$30")}${cell("action", `<span aria-hidden="true">|</span><button type="button" data-get="${id}"><app-icon aria-hidden="true"><svg width="16" height="16"><path d="M8 2v8"/></svg></app-icon><span class="hidden">Download</span></button>`)}</div></app-history-row>`).join("");
      return kit.html(`<!DOCTYPE html><title>Billing Settings</title><style>.hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}.app-invoice-history-section__row{display:flex;gap:40px;padding:12px}</style>
<aside><a href="/settings/plans">Plans</a><button data-post="/api/logout">Log out</button></aside>
<main><h1>Billing</h1><h2>Upcoming Bill</h2><div><span>$36</span> <span>Next monthly billing date: January 17, 2027</span></div>
<h2>Current Subscriptions</h2><div>Core $30 / mo <button data-post="/api/plan">Change plan</button></div>
<h2>Payment Methods</h2><div>Card <button data-post="/api/card">Add payment method</button></div>
<h2>Past Invoices</h2><p>Download invoices for past payments.</p>
<app-history><div class="app-invoice-history-section__table"><div class="app-invoice-history-section__head"><div>Date</div><div>Invoice Number</div><div>Invoice Total</div></div>${rows}</div></app-history></main>
<script>document.addEventListener("click", async (event) => {
  const button = event.target.closest("button"); if (!button) return;
  if (button.dataset.post) return void fetch(button.dataset.post, { method: "POST" });
  const id = button.dataset.get; if (!id) return;
  const blob = await (await fetch("/api/invoice/" + id)).blob();
  const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = id + ".pdf"; link.click();
});</script>`);
    },
    async walk(page) {
      const buttons = page.getByRole("button", { name: "Download" });
      for (let index = 0; index < await buttons.count(); index += 1) {
        const download = page.waitForEvent("download");
        await buttons.nth(index).click();
        await (await download).path();
      }
    },
  };
};
export default factory;
