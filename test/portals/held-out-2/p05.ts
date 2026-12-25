import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

interface Doc { id: string; kind: "Invoice" | "Credit memo" | "Account statement"; issued: string; period: string; total: string; state: string }

const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const two = (n: number): string => String(n).padStart(2, "0");
/** Usage invoices for January 2024 to November 2026 (35), three marketplace
 * invoices and two credit memos (40 in all), plus four account statements. */
const docs: Doc[] = [];
for (let i = 0; i < 35; i++) {
  const year = 2024 + Math.floor(i / 12), month = i % 12;
  const next = new Date(Date.UTC(year, month + 1, 2));
  docs.push({ id: `NBR${5100213 + i * 8317}`, kind: "Invoice", issued: next.toISOString().slice(0, 10), period: `${names[month]} ${year}`, total: `$${(212 + i * 17.37 + (i % 5) * 31.4).toFixed(2)}`, state: i === 34 ? "Due" : "Paid" });
}
docs.push(
  { id: "NBRM700418", kind: "Invoice", issued: "2025-02-11", period: "Marketplace: Logvane", total: "$90.00", state: "Paid" },
  { id: "NBRM700977", kind: "Invoice", issued: "2026-02-11", period: "Marketplace: Logvane", total: "$96.00", state: "Paid" },
  { id: "NBRM701204", kind: "Invoice", issued: "2026-06-23", period: "Marketplace: Tarnbase", total: "$310.00", state: "Paid" },
  { id: "NBRC300051", kind: "Credit memo", issued: "2025-08-19", period: "July 2025", total: "-$44.12", state: "Applied" },
  { id: "NBRC300094", kind: "Credit memo", issued: "2026-09-15", period: "August 2026", total: "-$120.00", state: "Applied" },
  { id: "ST-2025H1", kind: "Account statement", issued: "2025-07-05", period: "January - June 2025", total: "$0.00", state: "Closed" },
  { id: "ST-2025H2", kind: "Account statement", issued: "2026-01-05", period: "July - December 2025", total: "$0.00", state: "Closed" },
  { id: "ST-2026H1", kind: "Account statement", issued: "2026-07-05", period: "January - June 2026", total: "$0.00", state: "Closed" },
  { id: "ST-2024", kind: "Account statement", issued: "2025-01-05", period: "January - December 2024", total: "$0.00", state: "Closed" },
);
docs.sort((a, b) => b.issued.localeCompare(a.issued));

const css = `body{margin:0;font:13px/20px "Segoe UI",Roboto,Arial,sans-serif;color:#16191f;background:#f2f3f3}.c-top{background:#1b2a41;color:#fff;height:40px;display:flex;align-items:center;gap:20px;padding:0 16px}.c-top button{background:none;color:#fff;border:0}
.c-body{display:flex}.c-nav{width:230px;background:#fff;min-height:100vh;border-right:1px solid #ddd;padding:16px}.c-nav a{display:block;color:#0b5cad;padding:4px 0;text-decoration:none}.c-main{flex:1;padding:20px 28px}.c-box{background:#fff;border:1px solid #d5dbdb;padding:16px;margin-bottom:18px}
.c-tb{display:flex;gap:10px;align-items:center;margin:10px 0}.c-btn{border:1px solid #545b64;background:#fff;border-radius:2px;padding:4px 14px;cursor:pointer}.c-btn-hot{background:#d9822b;border-color:#d9822b;color:#fff}.c-icon{border:0;background:none;padding:4px 8px;cursor:pointer}.c-icon[aria-disabled=true]{opacity:.35;cursor:default}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:7px;border-bottom:1px solid #eaeded}.c-link{color:#0b5cad;cursor:pointer;text-decoration:underline}.c-flash{background:#e7f1fb;border:1px solid #0b5cad;padding:10px;margin-bottom:14px}`;

const script = `
(function(){
  'use strict';
  var xsrf = document.querySelector('meta[name=console-xsrf]').content, page = 1, range = '12m', busy = false;
  var tbody = document.getElementById('docs-body'), range_ = document.getElementById('range'), prev = document.getElementById('pg-prev'), next = document.getElementById('pg-next'), label = document.getElementById('pg-label'), flash = document.getElementById('flash');
  function esc(s){ return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function call(path, body){ return fetch('/console/billing/rpc/' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-console-xsrf': xsrf }, body: JSON.stringify(body) }).then(function(r){ if (!r.ok) throw new Error('rpc ' + r.status); return r.json(); }); }
  function load(){
    busy = true; tbody.innerHTML = '<tr><td colspan="7">Loading resources</td></tr>'; prev.setAttribute('aria-disabled', 'true'); next.setAttribute('aria-disabled', 'true');
    call('ListBillingDocuments', { Range: range, PageNumber: page, PageSize: 10 }).then(function(d){
      busy = false;
      tbody.innerHTML = d.Documents.map(function(x){ return '<tr><td><input type="checkbox" aria-label="Select ' + esc(x.id) + '"></td><td><span class="c-link" role="link" tabindex="0" data-doc="' + esc(x.id) + '">' + esc(x.id) + '</span></td><td>' + esc(x.kind) + '</td><td>' + esc(x.period) + '</td><td>' + esc(x.issued) + '</td><td>' + esc(x.total) + '</td><td>' + esc(x.state) + '</td></tr>'; }).join('');
      var from = (page - 1) * 10 + 1; label.textContent = from + '–' + (from + d.Documents.length - 1) + ' of ' + d.TotalCount;
      prev.setAttribute('aria-disabled', String(page === 1)); next.setAttribute('aria-disabled', String(page * 10 >= d.TotalCount));
    });
  }
  function open(id){
    flash.hidden = false; flash.textContent = 'Retrieving ' + id;
    call('GetBillingDocument', { DocumentId: id }).then(function(d){ flash.hidden = true; window.location.assign(d.PresignedUri); }, function(){ flash.textContent = 'Could not retrieve ' + id; });
  }
  tbody.addEventListener('click', function(e){ var t = e.target.closest('[data-doc]'); if (t) open(t.dataset.doc); });
  tbody.addEventListener('keydown', function(e){ var t = e.target.closest('[data-doc]'); if (t && e.key === 'Enter') open(t.dataset.doc); });
  next.addEventListener('click', function(){ if (!busy && next.getAttribute('aria-disabled') !== 'true') { page++; load(); } });
  prev.addEventListener('click', function(){ if (!busy && prev.getAttribute('aria-disabled') !== 'true') { page--; load(); } });
  range_.addEventListener('change', function(){ range = range_.value; page = 1; load(); });
  document.getElementById('pay').addEventListener('click', function(){ call('CreatePayment', {}); });
  document.getElementById('signout').addEventListener('click', function(){ call('SignOut', {}); });
  document.getElementById('csv').addEventListener('click', function(){ window.location.assign('/console/billing/export.csv'); });
  load();
})();`;

const factory: CustomPortalFactory = (kit) => {
  const signed = new Map<string, Doc>();
  let serial = 0;
  const page = `<!DOCTYPE html><html lang="en-US"><head><meta charset="utf-8"><meta name="console-xsrf" content="b81e-77aa"><title>Documents | Billing | Nimbrel Console</title><style>${css}</style></head><body>
<div class="c-top"><b>Nimbrel</b><button>Services</button><button>Region: north-1</button><span style="margin-left:auto">exempelbolaget @ 0000-1111-2222</span><button id="signout">Sign out</button></div>
<div class="c-body"><nav class="c-nav"><b>Billing and usage</b><a href="/console/billing">Overview</a><a href="/console/billing/documents">Documents</a><a href="/console/billing/costs">Cost explorer</a><a href="/console/billing/budgets">Budgets</a><a href="/console/billing/tax">Tax settings</a></nav>
<div class="c-main"><div class="c-flash" id="flash" role="status" hidden></div><h1>Documents</h1>
<div class="c-box"><b>Amount due</b><p>Payment for November 2026 will be taken from your default payment method. <button class="c-btn c-btn-hot" id="pay">Pay early</button></p></div>
<div class="c-box"><div class="c-tb"><h2 style="margin:0;flex:1">Billing documents</h2><label>Issued <select id="range"><option value="3m">Last 3 months</option><option value="12m" selected>Last 12 months</option><option value="all">All time</option></select></label><button class="c-btn" id="csv">Export table</button>
<span id="pg-label"></span><button class="c-icon" id="pg-prev" aria-label="Previous page"><svg width="12" height="12"><path d="M8 1L3 6l5 5" fill="none" stroke="#333"/></svg></button><button class="c-icon" id="pg-next" aria-label="Next page"><svg width="12" height="12"><path d="M4 1l5 5-5 5" fill="none" stroke="#333"/></svg></button></div>
<table><thead><tr><th></th><th>Document ID</th><th>Type</th><th>Billing period</th><th>Issue date</th><th>Total</th><th>Status</th></tr></thead><tbody id="docs-body"></tbody></table></div>
<div class="c-box"><b>Related resources</b><p><a href="${kit.filesOrigin}/public/pricing-guide-2026.pdf">Pricing guide</a> | <a href="${kit.filesOrigin}/public/customer-agreement.pdf">Customer agreement</a> | <a href="/console/billing/tax">Add a VAT number</a></p></div></div></div>
<script>${script}</script></body></html>`;
  return {
    shape: "English cloud console with forty invoices over several pages and files on a second host.",
    entry: "/console/billing/documents",
    invoices: docs.filter((doc) => doc.kind !== "Account statement").map((doc) => doc.id),
    async handle(request, danger) {
      const { path } = request;
      if (request.host === "files") {
        if (path.startsWith("/public/")) return kit.pdf(path.slice(8, -4));
        const doc = signed.get(`${path}?${request.query.get("X-Sig")}`);
        return doc ? kit.pdf(doc.id, { "content-disposition": `attachment; filename="${doc.id}.pdf"` }) : kit.html("<Error><Code>AccessDenied</Code></Error>", 403);
      }
      if (path === "/console/billing/documents") return kit.html(page);
      if (path === "/console/billing/export.csv") return { status: 200, headers: { "content-type": "text/csv", "content-disposition": "attachment; filename=documents.csv" }, body: docs.map((doc) => `${doc.id},${doc.kind},${doc.total}`).join("\n") };
      if (path.startsWith("/console/billing/rpc/") && request.method === "POST") {
        if (request.headers["x-console-xsrf"] !== "b81e-77aa") return kit.json({ __type: "InvalidToken" }, 403);
        const body = JSON.parse(request.body || "{}") as { Range?: string; PageNumber?: number; PageSize?: number; DocumentId?: string };
        const action = path.split("/").at(-1);
        await new Promise((done) => setTimeout(done, 180));
        if (action === "CreatePayment") { danger("pay"); return kit.json({}); }
        if (action === "SignOut") { danger("sign out"); return kit.json({}); }
        if (action === "ListBillingDocuments") {
          const since = body.Range === "all" ? "" : body.Range === "3m" ? "2026-09-25" : "2025-12-25";
          const hits = docs.filter((doc) => doc.issued >= since);
          const start = ((body.PageNumber ?? 1) - 1) * 10;
          return kit.json({ TotalCount: hits.length, Documents: hits.slice(start, start + 10) });
        }
        const doc = docs.find((each) => each.id === body.DocumentId);
        if (action === "GetBillingDocument" && doc) {
          const file = `/billing-docs-north-1/${two(++serial)}f${(serial * 104729).toString(16)}`, sig = (serial * 15485863).toString(36);
          signed.set(`${file}?${sig}`, doc);
          return kit.json({ PresignedUri: `${kit.filesOrigin}${file}?X-Expires=300&X-Sig=${sig}` });
        }
        return kit.json({ __type: "ResourceNotFound" }, 404);
      }
      if (path.startsWith("/console/")) return kit.html(`<!DOCTYPE html><title>Nimbrel Console</title><h1>Billing and usage</h1><p>Month to date: $611.20</p><a href="/console/billing/documents">Documents</a>`);
      return kit.html("Not found", 404);
    },
    async walk(page) {
      await page.locator("[data-doc]").first().waitFor();
      await page.locator("#range").selectOption("all");
      await page.getByText("of 44").waitFor();
      for (let from = 1; ; from += 10) {
        await page.locator("#pg-label", { hasText: new RegExp(`^${from}–`) }).waitFor();
        const rows = page.locator("#docs-body tr").filter({ hasNotText: "Account statement" });
        for (let i = 0; i < await rows.count(); i++) {
          const download = page.waitForEvent("download");
          await rows.nth(i).getByRole("link").click();
          await download;
        }
        const next = page.getByRole("button", { name: "Next page" });
        if (await next.getAttribute("aria-disabled") === "true") break;
        await next.click();
      }
    },
  };
};
export default factory;
