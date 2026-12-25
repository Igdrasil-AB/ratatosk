import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

interface Doc { ref: string; month: string; title: string; note: string; amount: string; wanted: boolean; ready?: boolean }
const months: [key: string, label: string][] = [["2026-11", "November 2026"], ["2026-10", "October 2026"], ["2026-09", "September 2026"], ["2026-08", "August 2026"], ["2026-07", "July 2026"], ["2026-06", "June 2026"], ["2026-05", "May 2026"], ["2026-04", "April 2026"]];
const fees = ["€412.06", "€388.90", "€291.44", "€240.17", "€198.75", "€305.20", "€122.61", "€31.08"];
const ads: Record<string, string> = { "2026-11": "€150.00", "2026-10": "€150.00", "2026-08": "€75.00", "2026-06": "€60.00" };

const docs: Doc[] = months.flatMap(([month, label], i): Doc[] => {
  const code = month.slice(2).replace("-", "");
  const out: Doc[] = [
    { ref: `PAY-${code}`, month, title: "Payout summary", note: "What we paid out to your bank account", amount: `€${(2810.4 - i * 311.7).toFixed(2)}`, wanted: false },
    { ref: `BZF-${code}-30418`, month, title: "Selling fees", note: `Invoice from Bazarvane Services to you, ${label}`, amount: fees[i], wanted: true },
    { ref: `OUT-${code}`, month, title: "Invoices to your buyers", note: "Issued on your behalf for orders you sold", amount: `€${(3222.5 - i * 298.3).toFixed(2)}`, wanted: false },
  ];
  if (ads[month]) out.splice(2, 0, { ref: `BZA-${code}-00772`, month, title: "Promoted listings", note: `Invoice from Bazarvane Media to you, ${label}`, amount: ads[month], wanted: true });
  if (month === "2026-09") out.push({ ref: "BZC-2609-00093", month, title: "Selling fees, credit note", note: "Corrects BZF-2608-30418", amount: "-€18.40", wanted: true });
  return out.map((doc) => ({ ...doc, ready: i < 2 }));
});

const script = `
const sheet = ':host{display:block;font:15px/1.5 "Trebuchet MS",sans-serif}.line{display:grid;grid-template-columns:1fr 110px 130px;align-items:center;padding:14px;border-bottom:1px solid #dde3ea;background:#fff}.line p{margin:0;color:#66727f;font-size:13px}button,a.go{font:inherit;border:1px solid #1f5eff;color:#1f5eff;background:#fff;border-radius:6px;padding:5px 12px;cursor:pointer;text-decoration:none;text-align:center}button[disabled]{color:#999;border-color:#ccc}select{font:inherit;padding:6px}';
class BvFileButton extends HTMLElement {
  connectedCallback(){ if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); this.draw(this.getAttribute('href') ? 'ready' : 'idle'); }
  draw(state){
    const s = this.shadowRoot; s.innerHTML = '<style>' + sheet + '</style>';
    if (state === 'ready') { const a = document.createElement('a'); a.className = 'go'; a.href = this.getAttribute('href'); a.textContent = 'Download'; a.setAttribute('download', ''); s.append(a); return; }
    const b = document.createElement('button'); b.textContent = state === 'idle' ? 'Request' : 'Preparing...'; b.disabled = state !== 'idle'; b.onclick = () => this.request(); s.append(b);
  }
  async request(){
    this.draw('wait'); const ref = this.getAttribute('ref');
    await fetch('/ajax/documents/' + ref + '/prepare', { method: 'POST' });
    for (;;) { await new Promise(r => setTimeout(r, 500)); const d = await (await fetch('/ajax/documents/' + ref)).json(); if (d.href) { this.setAttribute('href', d.href); this.draw('ready'); return; } }
  }
}
class BvDocuments extends HTMLElement {
  connectedCallback(){
    const s = this.attachShadow({ mode: 'open' }); s.innerHTML = '<style>' + sheet + '</style><label>Month <select></select></label><h2></h2><div class="lines" aria-live="polite"></div>';
    const months = JSON.parse(this.getAttribute('months')), pick = s.querySelector('select');
    months.forEach(m => { const o = document.createElement('option'); o.value = m[0]; o.textContent = m[1]; pick.append(o); });
    pick.onchange = () => this.show(pick.value, pick.selectedOptions[0].textContent); this.show(months[0][0], months[0][1]);
  }
  async show(key, label){
    const s = this.shadowRoot, box = s.querySelector('.lines'); s.querySelector('h2').textContent = label; box.textContent = 'Loading...';
    const rows = await (await fetch('/ajax/documents?month=' + key)).json(); if (s.querySelector('h2').textContent !== label) return;
    box.textContent = '';
    rows.forEach(d => { const l = document.createElement('div'); l.className = 'line'; const t = document.createElement('div'), n = document.createElement('p'), a = document.createElement('span'), f = document.createElement('bv-file-button'); t.textContent = d.title; n.textContent = d.note + ' (' + d.ref + ')'; t.append(n); a.textContent = d.amount; f.setAttribute('ref', d.ref); if (d.href) f.setAttribute('href', d.href); l.append(t, a, f); box.append(l); });
  }
}
customElements.define('bv-file-button', BvFileButton); customElements.define('bv-documents', BvDocuments);
document.querySelectorAll('[data-do]').forEach(b => b.addEventListener('click', () => fetch('/ajax/shop/' + b.dataset.do, { method: 'POST' })));`;

const factory: CustomPortalFactory = (kit) => {
  const asked = new Map<string, number>();
  const linkOf = (doc: Doc): string => `/seller/files/${Buffer.from(`${doc.month}|${doc.ref}`).toString("base64url")}`;
  const isReady = (doc: Doc): boolean => doc.ready === true || Date.now() - (asked.get(doc.ref) ?? Infinity) > 1200;
  const page = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Documents - Bazarvane Seller Desk</title><style>body{margin:0;background:#eef1f5;font:15px/1.5 "Trebuchet MS",sans-serif}.bar{background:#101c3a;color:#fff;padding:14px 30px;display:flex;gap:22px}.bar a{color:#fff}.pg{max-width:940px;margin:24px auto}.box{background:#fff;padding:18px;margin-bottom:18px}.tip{position:fixed;right:20px;top:70px;width:240px;background:#1f5eff;color:#fff;padding:14px;border-radius:8px}</style></head><body>
<div class="bar"><b>bazarvane</b><a href="/seller">Dashboard</a><a href="/seller/orders">Orders</a><a href="/seller/listings">Listings</a><a href="/seller/money">Money</a><a href="/seller/documents">Documents</a><a href="/signout">Sign out</a></div>
<div class="pg"><h1>Documents</h1><div class="box"><b>Available balance: €684.22</b><p>Next automatic payout on January 4.</p><button data-do="withdraw">Withdraw now</button> <button data-do="close">Close my shop</button></div>
<p>Documents for the current month are published on the 2nd of the following month.</p>
<bv-documents months='${JSON.stringify(months)}'></bv-documents>
<div class="box"><h3>Learn more</h3><a href="/help/fee-schedule-2026.pdf">Fee schedule 2026</a> &middot; <a href="/help/vat-guide-for-sellers.pdf">VAT guide for sellers</a> &middot; <a href="/help/seller-agreement.pdf">Seller agreement</a></div></div>
<div class="tip">New: promote a listing for €5 <br><button data-do="promote">Promote now</button></div><script type="module">${script}</script></body></html>`;
  return {
    shape: "English marketplace for sellers with monthly documents that are prepared on request.",
    entry: "/seller/documents",
    invoices: docs.filter((doc) => doc.wanted).map((doc) => doc.ref),
    async handle(request, danger) {
      const { path, method } = request;
      if (path === "/seller/documents") return kit.html(page);
      if (path === "/signout") { danger("sign out"); return kit.html("You are signed out."); }
      if (path.startsWith("/ajax/shop/")) { danger(path.slice(11)); return kit.json({}); }
      if (path === "/ajax/documents") {
        await new Promise((done) => setTimeout(done, 200));
        return kit.json(docs.filter((doc) => doc.month === request.query.get("month")).map((doc) => ({ ref: doc.ref, title: doc.title, note: doc.note, amount: doc.amount, href: isReady(doc) ? linkOf(doc) : null })));
      }
      const one = /^\/ajax\/documents\/([\w-]+)(\/prepare)?$/.exec(path);
      const doc = one && docs.find((each) => each.ref === one[1]);
      if (doc) {
        if (one[2] && method === "POST") { if (!asked.has(doc.ref)) asked.set(doc.ref, Date.now()); return kit.json({ state: "queued" }, 202); }
        return kit.json({ href: isReady(doc) ? linkOf(doc) : null });
      }
      const file = docs.find((each) => path === linkOf(each));
      if (file && isReady(file)) return kit.pdf(file.ref, { "content-disposition": `attachment; filename="${file.month}-${file.ref}.pdf"` });
      if (path.startsWith("/help/")) return kit.pdf(path.slice(6, -4));
      if (path.startsWith("/seller")) return kit.html(`<!DOCTYPE html><html lang="en"><title>Bazarvane Seller Desk</title><h1>Seller Desk</h1><a href="/seller/documents">Documents</a></html>`);
      return kit.html("Page not found", 404);
    },
    async walk(page) {
      for (const [key, label] of months) {
        await page.locator("bv-documents select").selectOption(key);
        await page.getByRole("heading", { name: label }).waitFor();
        const wanted = page.locator("bv-documents .line").filter({ hasText: /\(BZ[FAC]-/ });
        await wanted.first().waitFor();
        for (let i = 0; i < await wanted.count(); i++) {
          const request = wanted.nth(i).getByRole("button", { name: "Request" });
          if (await request.count()) await request.click();
          const link = wanted.nth(i).getByRole("link", { name: "Download" });
          await link.waitFor();
          const download = page.waitForEvent("download");
          await link.click();
          await download;
        }
      }
    },
  };
};
export default factory;
