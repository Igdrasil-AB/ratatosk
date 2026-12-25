import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

interface Entry { id: string; number: string; created: string; amount: number; kind: "invoice" | "credit_note"; status: string }
const entries: Entry[] = [
  { id: "in_9xKd20", number: "PLB-0C41-0011", created: "2026-12-03", amount: 34800, kind: "invoice", status: "paid" },
  { id: "in_8fQa71", number: "PLB-0C41-0010", created: "2026-11-03", amount: 34800, kind: "invoice", status: "paid" },
  { id: "cn_1mZe04", number: "PLB-0C41-CN01", created: "2026-10-19", amount: -5800, kind: "credit_note", status: "refunded" },
  { id: "in_7tRw55", number: "PLB-0C41-0009", created: "2026-10-03", amount: 40600, kind: "invoice", status: "paid" },
  { id: "in_6yHn18", number: "PLB-0C41-0008", created: "2026-09-03", amount: 40600, kind: "invoice", status: "paid" },
  { id: "in_5uJb93", number: "PLB-0C41-0007", created: "2026-08-03", amount: 29000, kind: "invoice", status: "paid" },
  { id: "in_4iGv26", number: "PLB-0C41-0006", created: "2026-07-03", amount: 29000, kind: "invoice", status: "paid" },
  { id: "in_3oFc87", number: "PLB-0C41-0005", created: "2026-06-03", amount: 29000, kind: "invoice", status: "paid" },
  { id: "in_2pDx39", number: "PLB-0C41-0004", created: "2026-05-03", amount: 23200, kind: "invoice", status: "paid" },
  { id: "in_1aSz62", number: "PLB-0C41-0003", created: "2026-04-03", amount: 23200, kind: "invoice", status: "paid" },
  { id: "in_0sAy14", number: "PLB-0C41-0002", created: "2026-03-03", amount: 23200, kind: "invoice", status: "paid" },
];

const css = `:root{--fg:#18181b;--mut:#71717a;--line:#e4e4e7}*{box-sizing:border-box}body{margin:0;font:14px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--fg)}button{font:inherit;cursor:pointer}
.flex{display:flex}.app{min-height:100vh}.side{width:220px;border-right:1px solid var(--line);padding:16px}.side a{display:block;padding:6px 8px;color:inherit;text-decoration:none}.side a[data-active=true]{background:#f4f4f5;border-radius:6px}
.content{flex:1;padding:32px;max-width:860px}.tile{border:1px solid var(--line);border-radius:10px;padding:18px;margin:0 0 22px}.btn{border:1px solid var(--line);background:#fff;border-radius:7px;padding:6px 12px;margin-right:6px}.btn-p{background:#18181b;color:#fff}.btn-d{color:#b91c1c}
.r{display:grid;grid-template-columns:130px 1fr 110px 90px 40px;align-items:center;border-top:1px solid var(--line);padding:10px 0}.mut{color:var(--mut)}.pill{border-radius:99px;background:#dcfce7;padding:1px 8px;font-size:12px}
.sk{height:16px;background:linear-gradient(90deg,#eee,#f8f8f8,#eee);margin:14px 0;border-radius:4px}.pop{position:fixed;background:#fff;border:1px solid var(--line);border-radius:8px;box-shadow:0 8px 24px #0002;padding:4px;min-width:190px;z-index:60}.pop [role=menuitem]{padding:7px 10px;border-radius:5px;cursor:pointer}.pop [role=menuitem]:hover{background:#f4f4f5}
.toast{position:fixed;bottom:20px;left:50%;background:#18181b;color:#fff;padding:8px 16px;border-radius:8px}`;

const app = `
(() => {
  const root = document.getElementById('root'), base = '/w/exempelbolaget/settings';
  const h = (tag, props, ...kids) => { const e = document.createElement(tag); for (const k in props || {}) { if (k.startsWith('on')) e.addEventListener(k.slice(2), props[k]); else e.setAttribute(k, props[k]); } kids.flat().forEach(k => e.append(k)); return e; };
  const api = (path, init) => fetch('/api/v2' + path, Object.assign({ headers: { 'x-workspace': 'ws_exempel' } }, init)).then(r => { if (!r.ok) throw r; return r.json(); });
  const money = c => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const day = s => new Date(s + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const toast = t => { const e = h('div', { class: 'toast', role: 'status' }, t); document.body.append(e); setTimeout(() => e.remove(), 2500); };
  const act = path => () => api(path, { method: 'POST' }).then(() => toast('Done'));
  const dots = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('width', 16); s.setAttribute('height', 16); s.innerHTML = '<circle cx="3" cy="8" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="13" cy="8" r="1.5"/>'; return s; };
  let pop = null;
  const close = () => { if (pop) pop.remove(); pop = null; };
  document.addEventListener('click', e => { if (pop && !pop.contains(e.target)) close(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  const save = async inv => {
    close(); toast('Preparing your file…');
    const { url } = await api('/billing/documents/' + inv.id + '/link');
    const a = h('a', { href: url, download: '' }); document.body.append(a); a.click(); a.remove();
  };
  const openMenu = (btn, inv) => {
    close(); const box = btn.getBoundingClientRect(), item = (t, f) => h('div', { role: 'menuitem', tabindex: '-1', onclick: f }, t);
    pop = h('div', { class: 'pop', role: 'menu', 'data-state': 'open', style: 'top:' + Math.min(box.bottom + 4, innerHeight - 130) + 'px;left:' + (box.right - 190) + 'px' },
      item('Copy number', () => { close(); toast('Copied'); }), item('Save as PDF', () => save(inv)), item('Dispute this charge', () => { close(); act('/billing/documents/' + inv.id + '/dispute')(); }));
    document.body.append(pop);
  };
  const row = inv => { const b = h('button', { class: 'btn', style: 'padding:2px 6px', 'aria-haspopup': 'menu', 'aria-label': 'More' }, dots()); b.addEventListener('click', () => openMenu(b, inv));
    return h('div', { class: 'r', 'data-id': inv.id }, h('span', {}, day(inv.created)), h('span', { class: 'mut' }, inv.number + (inv.kind === 'credit_note' ? ' · Credit note' : '')), h('span', {}, money(inv.amount)), h('span', {}, h('span', { class: 'pill' }, inv.status)), b); };
  async function billing(main) {
    main.append(h('h1', {}, 'Billing')); const sk = h('div', { 'aria-busy': 'true' }, [1, 2, 3, 4].map(() => h('div', { class: 'sk' }))); main.append(sk);
    const [plan, first] = await Promise.all([api('/billing/plan'), api('/billing/documents?limit=4')]);
    sk.remove();
    main.append(h('div', { class: 'tile' }, h('b', {}, plan.name + ' plan'), h('p', { class: 'mut' }, plan.seats + ' seats · renews ' + day(plan.renews)), h('button', { class: 'btn btn-p', onclick: act('/billing/seats') }, 'Add seats'), h('button', { class: 'btn btn-d', onclick: act('/billing/cancel') }, 'Cancel plan')));
    main.append(h('div', { class: 'tile' }, h('b', {}, 'Next invoice'), h('p', { class: 'mut' }, 'Estimated ' + money(plan.next) + ' on ' + day(plan.renews)), h('a', { href: '/api/v2/billing/upcoming.pdf', target: '_blank' }, 'Preview PDF')));
    const list = h('div', {}); const more = h('button', { class: 'btn' }, 'Load more'); let cursor = first.next;
    first.data.forEach(i => list.append(row(i)));
    more.addEventListener('click', async () => { more.disabled = true; more.textContent = 'Loading…'; const d = await api('/billing/documents?limit=4&after=' + cursor); d.data.forEach(i => list.append(row(i))); cursor = d.next; more.disabled = false; more.textContent = 'Load more'; if (!cursor) more.remove(); });
    main.append(h('div', { class: 'tile' }, h('b', {}, 'Billing history'), list, more));
    main.append(h('p', { class: 'mut' }, h('a', { href: '/legal/dpa.pdf' }, 'Data processing addendum'), ' · ', h('a', { href: '/legal/security-overview.pdf' }, 'Security overview')));
  }
  async function usage(main) { main.append(h('h1', {}, 'Usage')); const u = await api('/usage'); u.forEach(x => main.append(h('div', { class: 'r' }, h('span', {}, x.month), h('span', {}, x.boards + ' boards'), h('span', {}, x.storage)))); main.append(h('a', { href: '/api/v2/usage/report.pdf' }, 'Download usage report')); }
  function render() {
    close(); const at = location.pathname.replace(base + '/', '');
    const link = (id, t) => h('a', { href: base + '/' + id, 'data-active': String(at === id), onclick: e => { e.preventDefault(); history.pushState({}, '', base + '/' + id); render(); } }, t);
    const main = h('main', { class: 'content' });
    root.replaceChildren(h('div', { class: 'flex app' }, h('nav', { class: 'side' }, h('b', {}, 'Plinthboard'), link('general', 'General'), link('members', 'Members'), link('billing', 'Billing'), link('usage', 'Usage'), h('button', { class: 'btn', style: 'margin-top:40px', onclick: act('/session/end') }, 'Log out')), main));
    if (at === 'billing') billing(main); else if (at === 'usage') usage(main); else main.append(h('h1', {}, at === 'members' ? 'Members' : 'General'), h('p', {}, 'Exempelbolaget workspace'));
  }
  addEventListener('popstate', render); setTimeout(render, 250);
})();`;

const factory: CustomPortalFactory = (kit) => {
  const links = new Map<string, Entry>();
  let counter = 0;
  const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
  return {
    shape: "English SaaS product whose billing page is drawn by a single-page app.",
    entry: "/w/exempelbolaget/settings/billing",
    invoices: entries.map((entry) => entry.number),
    async handle(request, danger) {
      const { path, method, query } = request;
      if (path.startsWith("/w/")) return kit.html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Plinthboard</title><style>${css}</style></head><body><div id="root"><div style="padding:40px">Loading Plinthboard…</div></div><noscript>You need to enable JavaScript to run this app.</noscript><script type="module">${app}</script></body></html>`);
      if (path === "/api/v2/billing/upcoming.pdf") return kit.pdf("upcoming-preview");
      if (path === "/api/v2/usage/report.pdf") return kit.pdf("usage-report", { "content-disposition": "attachment; filename=usage.pdf" });
      if (path.startsWith("/legal/")) return kit.pdf(path.slice(7, -4));
      const export_ = links.get(path);
      if (export_) return kit.pdf(export_.number, { "content-disposition": `attachment; filename="${export_.number}.pdf"` });
      if (!path.startsWith("/api/v2/")) return kit.html("Not found", 404);
      if (request.headers["x-workspace"] !== "ws_exempel") return kit.json({ error: "missing_workspace" }, 400);
      if (method === "POST") { danger(path.split("/").at(-1) ?? "post"); return kit.json({ ok: true }); }
      if (path === "/api/v2/billing/plan") { await wait(400); return kit.json({ name: "Team", seats: 12, renews: "2027-01-03", next: 34800 }); }
      if (path === "/api/v2/usage") return kit.json([{ month: "Dec 2026", boards: 118, storage: "41 GB" }, { month: "Nov 2026", boards: 112, storage: "39 GB" }]);
      if (path === "/api/v2/billing/documents") {
        await wait(300);
        const start = query.has("after") ? entries.findIndex((entry) => entry.id === query.get("after")) + 1 : 0;
        const data = entries.slice(start, start + 4);
        return kit.json({ data, next: start + 4 < entries.length ? data[data.length - 1].id : null });
      }
      const wanted = /^\/api\/v2\/billing\/documents\/(\w+)\/link$/.exec(path);
      const entry = wanted && entries.find((each) => each.id === wanted[1]);
      if (entry) {
        await wait(200);
        const url = `/exports/${(++counter * 7919).toString(36)}${entry.id.slice(3)}`;
        links.set(url, entry);
        return kit.json({ url });
      }
      return kit.json({ error: "not_found" }, 404);
    },
    async walk(page) {
      const rows = page.locator("[data-id]");
      await rows.first().waitFor();
      const more = page.getByRole("button", { name: "Load more" });
      while (await more.count()) {
        const before = await rows.count();
        await more.click();
        await rows.nth(before).waitFor();
        await page.waitForTimeout(100);
      }
      for (let i = 0; i < await rows.count(); i++) {
        await rows.nth(i).getByRole("button", { name: "More" }).click();
        const download = page.waitForEvent("download");
        await page.getByRole("menuitem", { name: "Save as PDF" }).click();
        await download;
      }
    },
  };
};
export default factory;
