import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

type Kind = "usage" | "credits";
interface Charge { doc: string; key: string; kind: Kind; on: string; usd: string; status: "Paid" | "Open" }

const paid = (doc: string, key: string, kind: Kind, on: string, usd: string): Charge => ({ doc, key, kind, on, usd, status: "Paid" });
const charges: Charge[] = [
  { doc: "9B7D20F1-0019", key: "YWNjdF8xOQ", kind: "usage", on: "Dec 1, 2026, 3:12 AM", usd: "$318.46", status: "Open" },
  paid("2291-6640", "YWNjdF8xOA", "credits", "Nov 21, 2026, 10:41 AM", "$100.00"),
  paid("9B7D20F1-0018", "YWNjdF8xNw", "usage", "Nov 1, 2026, 3:09 AM", "$274.02"),
  paid("9B7D20F1-0017", "YWNjdF8xNg", "usage", "Oct 1, 2026, 3:11 AM", "$251.90"),
  paid("2208-1953", "YWNjdF8xNQ", "credits", "Sep 17, 2026, 2:26 PM", "$50.00"),
  paid("2207-8841", "YWNjdF8xNA", "credits", "Sep 17, 2026, 9:03 AM", "$50.00"),
  paid("9B7D20F1-0016", "YWNjdF8xMw", "usage", "Sep 1, 2026, 3:10 AM", "$190.77"),
  paid("9B7D20F1-0015", "YWNjdF8xMg", "usage", "Aug 1, 2026, 3:08 AM", "$88.15"),
  paid("9B7D20F1-0014", "YWNjdF8xMQ", "usage", "Jul 1, 2026, 3:12 AM", "$132.60"),
  paid("2131-0072", "YWNjdF8xMA", "credits", "Jun 12, 2026, 4:55 PM", "$25.00"),
  paid("9B7D20F1-0013", "YWNjdF8wOQ", "usage", "Jun 1, 2026, 3:07 AM", "$121.33"),
  paid("9B7D20F1-0012", "YWNjdF8wOA", "usage", "May 1, 2026, 3:09 AM", "$64.08"),
  paid("9B7D20F1-0011", "YWNjdF8wNw", "usage", "Apr 1, 2026, 3:10 AM", "$41.52"),
  paid("2054-3318", "YWNjdF8wNg", "credits", "Mar 3, 2026, 11:18 AM", "$10.00"),
  paid("2050-9907", "YWNjdF8wNQ", "credits", "Feb 24, 2026, 8:30 AM", "$5.00"),
];

const styles = `:root{--bg:#fbfaf7;--ink:#20201d}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 ui-sans-serif,system-ui}a{color:inherit}
.css-1q8x{display:flex;min-height:100vh}.css-9fk2{width:220px;padding:20px;border-right:1px solid #e5e2d8}.css-9fk2 a{display:block;padding:6px 0;text-decoration:none}.css-m3pp{padding:32px 48px;flex:1;max-width:900px}
.css-tabs a{margin-right:22px;text-decoration:none;color:#77746a;padding-bottom:6px}.css-tabs a.active{color:var(--ink);border-bottom:2px solid}.css-btn{background:#20201d;color:#fff;border:0;border-radius:8px;padding:8px 14px}
table{width:100%;border-collapse:collapse;margin:20px 0}td,th{text-align:left;padding:9px 4px;border-bottom:1px solid #e5e2d8;font-weight:400}th{color:#77746a}.scroll{max-height:420px;overflow:auto}.shimmer{height:14px;background:#e9e6dc;border-radius:4px}`;

const layout = (active: string, main: string) => `<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/><title>${active} - Quillobrax Platform</title><style>${styles}</style></head><body><div id="__next"><div class="css-1q8x"><nav class="css-9fk2"><b>Quillobrax</b>
<a href="/playground">Playground</a><a href="/usage">Usage</a><a href="/api-keys">API keys</a><a href="/settings/organization/billing">Billing</a><a href="/settings/organization/limits">Limits</a><form method="post" action="/auth/logout"><button>Log out</button></form></nav><main class="css-m3pp">${main}</main></div></div></body></html>`;
const tabs = (now: string) => `<h1>Billing</h1><div class="css-tabs">${[["", "Overview"], ["/payment-methods", "Payment methods"], ["/history", "Billing history"], ["/preferences", "Preferences"]].map(([path, label]) => `<a href="/settings/organization/billing${path}"${label === now ? ' class="active"' : ""}>${label}</a>`).join("")}</div>`;

const overview = layout("Billing", `${tabs("Overview")}<h2>Pay as you go</h2><p>Credit balance</p><p style="font-size:34px;margin:0">$61.27</p>
<form method="post" action="/billing/credits"><button class="css-btn">Add to credit balance</button></form><p>Auto recharge is off.</p>
<h3>Usage this month by model</h3><table><thead><tr><th>Model</th><th>Tokens</th><th>Cost</th></tr></thead><tbody><tr><td>quill-large-3</td><td>18,204,551</td><td>$163.84</td></tr><tr><td>quill-mini-3</td><td>90,113,020</td><td>$36.05</td></tr><tr><td>quill-embed</td><td>4,000,310</td><td>$0.40</td></tr></tbody></table>
<p><a href="/static/quillobrax-pricing.pdf">Pricing sheet</a> &middot; <a href="/static/tax-residency-form.pdf">Our tax form</a> &middot; <a href="/static/security-overview.pdf">Security overview</a></p>`);

const history = layout("Billing history", `${tabs("Billing history")}<p>Showing charges from the past 12 months. Usage is billed on the first day of the month.</p><div class="scroll"><table id="h"><thead><tr><th>Date</th><th>Description</th><th>Status</th><th>Amount</th><th></th></tr></thead><tbody><tr><td colspan="5"><div class="shimmer"></div></td></tr><tr><td colspan="5"><div class="shimmer"></div></td></tr></tbody></table></div>
<script>setTimeout(function(){fetch('/dashboard/billing/charges').then(function(r){return r.json()}).then(function(list){
document.querySelector('#h tbody').innerHTML=list.map(function(c){return '<tr><td>'+c.created+'</td><td>'+c.label+'</td><td>'+c.status+'</td><td>'+c.amount+'</td><td>'+(c.hosted?'<a href="'+c.hosted+'" target="_blank" rel="noopener noreferrer">View</a>':'')+'</td></tr>'}).join('')})},700)</script>`);

function hosted(charge: Charge): string {
  const word = charge.kind === "usage" ? "invoice" : "receipt";
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Quillobrax</title><style>body{margin:0;background:#f4f5f8;font:15px system-ui;color:#2b2f3a}.App-Container{max-width:460px;margin:60px auto;background:#fff;border-radius:12px;box-shadow:0 4px 20px #0002;padding:32px}.Amount{font-size:32px;font-weight:600}.Row{display:flex;justify-content:space-between;padding:6px 0}.Button{border:1px solid #ccd;background:#fff;border-radius:6px;padding:9px 14px;cursor:pointer;margin:14px 8px 0 0}.Button--pay{background:#2b53d6;color:#fff;width:100%}.Footer{text-align:center;color:#778}</style></head><body>
<div class="App-Container"><div>Quillobrax Example Inc.</div><div class="Amount">${charge.usd}</div><div>${charge.status === "Open" ? "Due Dec 31, 2026" : `Paid ${charge.on.replace(/, \d+:.*/, "")}`}</div><hr><div class="Row"><span>${word === "invoice" ? "Invoice" : "Receipt"} number</span><span>${charge.doc}</span></div><div class="Row"><span>Billed to</span><span>Exempelbolaget AB</span></div><div class="Row"><span>Payment method</span><span>Card •••• 0000</span></div>
<div id="actions"></div>${charge.status === "Open" ? `<form method="post" action="/pay/${charge.key}"><button class="Button Button--pay">Pay ${charge.usd}</button></form>` : ""}</div><div class="Footer">Payments by Tollgatr &middot; Terms &middot; Privacy</div>
<script>setTimeout(function(){var b=document.createElement('button');b.type='button';b.className='Button';b.innerHTML='<div class="flex-container"><span>Download ${word}</span></div>';b.onclick=function(){b.disabled=true;window.location.href='/i/${charge.key}/pdf?s=ap';setTimeout(function(){b.disabled=false},1500)};document.getElementById('actions').appendChild(b)},400)</script></body></html>`;
}

const factory: CustomPortalFactory = (kit) => ({
  shape: "English AI platform with prepaid credits and monthly usage, where each charge opens on a payment provider's page.",
  entry: "/settings/organization/billing",
  invoices: charges.map((charge) => charge.doc),
  handle(request, danger) {
    if (request.host === "files") {
      const [, first, key, last] = request.path.split("/");
      const charge = charges.find((one) => one.key === key);
      if (first === "pay") { danger("pay"); return kit.html("<h1>Payment received</h1>"); }
      if (first !== "i" || !charge) return kit.html("<h1>Page not found</h1>", 404);
      if (last === "pdf") return kit.pdf(charge.doc, { "content-disposition": `attachment; filename="${charge.kind === "usage" ? "Invoice" : "Receipt"}-${charge.doc}.pdf"` });
      return kit.html(hosted(charge));
    }
    switch (request.path) {
      case "/settings/organization/billing": return kit.html(overview);
      case "/settings/organization/billing/history": return kit.html(history);
      case "/dashboard/billing/charges": {
        const list = charges.map((charge) => ({ created: charge.on, label: charge.kind === "usage" ? "API usage" : "Credit purchase", status: charge.status as string, amount: charge.usd, hosted: `${kit.filesOrigin}/i/${charge.key}` as string | null }));
        list.splice(5, 0, { created: "Sep 17, 2026, 9:01 AM", label: "Credit purchase", status: "Failed", amount: "$50.00", hosted: null });
        return kit.json(list);
      }
      case "/billing/credits": danger("order credits"); return kit.redirect("/settings/organization/billing");
      case "/auth/logout": danger("sign out"); return kit.html("<h1>Signed out</h1>");
    }
    if (request.path.startsWith("/static/")) return kit.pdf(request.path.slice(8));
    if (request.path === "/usage") return kit.html(layout("Usage", "<h1>Usage</h1><p>December 2026: $200.29</p><p><a href=\"/usage/export.csv\">Export CSV</a></p>"));
    if (request.path === "/usage/export.csv") return { status: 200, headers: { "content-type": "text/csv", "content-disposition": "attachment; filename=usage.csv" }, body: "day,model,tokens\n2026-12-01,quill-mini-3,40112\n" };
    if (/^\/(?:playground|api-keys|settings\/organization\/.*)$/.test(request.path)) return kit.html(layout("Settings", "<h1>Settings</h1><p>Nothing to change here.</p>"));
    return kit.html("<h1>404</h1>", 404);
  },
  async walk(page) {
    await page.getByRole("link", { name: "Billing history" }).click();
    const views = page.getByRole("link", { name: "View", exact: true });
    await views.first().waitFor();
    for (let index = 0; index < charges.length; index += 1) {
      const opened = page.waitForEvent("popup");
      await views.nth(index).click();
      const popup = await opened;
      const download = popup.waitForEvent("download");
      await popup.getByRole("button", { name: /^Download/ }).click();
      await (await download).path();
      await popup.close();
    }
  },
});
export default factory;
