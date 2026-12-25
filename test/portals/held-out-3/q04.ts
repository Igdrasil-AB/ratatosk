import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

interface Row { id: string; number: string; created: string; total: string; status: "paid" | "past_due" | "upcoming" }

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const rows: Row[] = Array.from({ length: 26 }, (_, back) => {
  const at = 2026 * 12 + 11 - back;
  const seats = back < 7 ? 9 : back < 15 ? 6 : 4;
  return {
    id: `inv_${(987654321 - back * 7654321).toString(36)}`,
    number: `4C1E09-${String(26 - back).padStart(4, "0")}`,
    created: `${MONTHS[at % 12]} 14, ${Math.floor(at / 12)}`,
    total: `$${seats * 16}.00`,
    status: back === 0 ? "past_due" : "paid",
  };
});
const upcoming: Row = { id: "upcoming", number: "—", created: "Jan 14, 2027", total: "$144.00", status: "upcoming" };

const app = `
const $app=document.getElementById('root'), base='/exempelbolaget/settings/';
const nav=[['general','General'],['members','Members'],['billing','Billing'],['integrations','Integrations'],['tokens','API tokens']];
const h=(html)=>{const t=document.createElement('template');t.innerHTML=html.trim();return t.content.firstElementChild};
const go=(p)=>{history.pushState({},'',p);render()};
let menu=null;
const closeMenu=()=>{if(menu){menu.remove();menu=null}};
document.addEventListener('pointerdown',(e)=>{if(menu&&!menu.contains(e.target))closeMenu()});
document.addEventListener('keydown',(e)=>{if(e.key==='Escape')closeMenu()});
const toast=(m)=>{const t=h('<div class="fixed-toast" role="status">'+m+'</div>');document.body.append(t);setTimeout(()=>t.remove(),2500)};
const api=(p,o={})=>fetch('/api/v2/workspaces/exempelbolaget'+p,{...o,headers:{'x-client':'web'}}).then(r=>r.json());
function openMenu(btn,row){
  closeMenu();const r=btn.getBoundingClientRect();
  menu=h('<div data-radix-popper-content-wrapper style="position:absolute;z-index:40;top:'+(r.bottom+scrollY+4)+'px;left:'+(r.right-180)+'px"><div role="menu" class="menu"></div></div>');
  const add=(label,fn,cls='')=>{const i=h('<div role="menuitem" tabindex="-1" class="item '+cls+'">'+label+'</div>');i.addEventListener('click',()=>{closeMenu();fn()});menu.firstElementChild.append(i)};
  add('Copy invoice ID',()=>toast('Copied'));
  add('Download',async()=>{toast('Preparing file…');const {url}=await api('/billing/invoices/'+row.id+'/export',{method:'POST'});location.assign(url)});
  if(row.status==='past_due')add('Retry payment',()=>api('/billing/invoices/'+row.id+'/retry',{method:'POST'}));
  else add('Request refund',()=>api('/billing/invoices/'+row.id+'/refund',{method:'POST'}),'text-red');
  document.body.append(menu);
}
function tr(row){
  const color={paid:'#176b3a',past_due:'#a4320b',upcoming:'#666'}[row.status], label={paid:'Paid',past_due:'Past due',upcoming:'Upcoming'}[row.status];
  const el=h('<div class="grid-row border-b"><div class="truncate">'+row.created+'</div><div class="mono">'+row.number+'</div><div>'+row.total+'</div><div><span class="badge" style="color:'+color+'">'+label+'</span></div><div class="end"></div></div>');
  if(row.status!=='upcoming'){const b=h('<button class="icon-btn" aria-haspopup="menu"><svg width="16" height="16" aria-hidden="true"><circle cx="3" cy="8" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="13" cy="8" r="1.5"/></svg></button>');b.addEventListener('click',()=>openMenu(b,row));el.lastElementChild.append(b)}
  return el;
}
const views={
  general:()=>h('<div><h1>General</h1><label>Workspace name <input value="Exempelbolaget"></label><h2>Danger zone</h2><button class="btn" id="del">Delete workspace</button></div>'),
  members:()=>h('<div><h1>Members</h1><p>9 of 9 seats used.</p><p>Kim Exempel, Owner</p></div>'),
  integrations:()=>h('<div><h1>Integrations</h1><p>No integrations yet.</p></div>'),
  tokens:()=>h('<div><h1>API tokens</h1><p>Tokens are shown once.</p></div>'),
  billing:()=>{
    const v=h('<div><h1>Billing</h1><div role="tablist" class="tabs"><button role="tab" aria-selected="true">Plan</button><button role="tab" aria-selected="false">Invoices</button></div><div role="tabpanel"></div></div>');
    const panel=v.querySelector('[role=tabpanel]'),tabs=[...v.querySelectorAll('[role=tab]')];
    const plan=()=>{panel.replaceChildren(h('<div class="card"><h2>Team plan</h2><p>9 seats at $16 per seat, billed monthly. Card ending 0000.</p><button class="btn" id="add">Add seats</button> <button class="btn" id="down">Downgrade to Free</button><p><a href="/legal/order-form.pdf" target="_blank">Order form</a> · <a href="/legal/dpa.pdf" target="_blank">Data processing addendum</a></p></div>'));
      panel.querySelector('#add').onclick=()=>api('/seats',{method:'POST'});panel.querySelector('#down').onclick=()=>api('/downgrade',{method:'POST'})};
    const list=()=>{
      const box=h('<div><div class="grid-row head"><div>Date</div><div>Number</div><div>Total</div><div>Status</div><div></div></div><div class="body"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div></div>');panel.replaceChildren(box);
      const body=box.querySelector('.body');let more=null;
      const load=async(c)=>{const d=await api('/billing/invoices?limit=10'+(c?'&starting_after='+c:''));body.querySelectorAll('.skeleton').forEach(s=>s.remove());if(more)more.remove();d.data.forEach(x=>body.append(tr(x)));
        if(d.has_more){more=h('<button class="btn">Load more</button>');more.onclick=()=>{more.disabled=true;more.textContent='Loading…';load(d.data.at(-1).id)};box.append(more)}};
      load('');
    };
    tabs.forEach((t,i)=>t.onclick=()=>{tabs.forEach(x=>x.setAttribute('aria-selected',String(x===t)));i?list():plan()});plan();return v;
  }
};
function render(){
  closeMenu();const key=location.pathname.replace(base,'');
  const shell=h('<div class="flex"><aside><b>Tvarnspool</b><p>Exempelbolaget</p><nav></nav></aside><main></main></div>');
  nav.forEach(([k,l])=>{const a=h('<a href="'+base+k+'"'+(k===key?' aria-current="page"':'')+'>'+l+'</a>');a.onclick=(e)=>{e.preventDefault();go(base+k)};shell.querySelector('nav').append(a)});
  const out=h('<button class="btn">Log out</button>');out.onclick=()=>fetch('/api/v2/session',{method:'DELETE'});shell.querySelector('aside').append(out);
  shell.querySelector('main').append((views[key]||views.general)());$app.replaceChildren(shell);
  const del=document.getElementById('del');if(del)del.onclick=()=>api('',{method:'DELETE'});
}
addEventListener('popstate',render);setTimeout(render,250);`;

const shell = `<!doctype html><html lang="en" class="dark"><head><meta charset="utf-8"><title>Settings · Tvarnspool</title><style>
body{margin:0;background:#101114;color:#e8e8ea;font:14px/1.5 ui-sans-serif,system-ui}.flex{display:flex}aside{width:210px;padding:20px;border-right:1px solid #2a2c31;min-height:100vh}aside a{display:block;color:#b5b7bd;text-decoration:none;padding:5px 0}aside a[aria-current]{color:#fff}main{padding:32px;flex:1;max-width:820px}
.grid-row{display:grid;grid-template-columns:1.3fr 1.3fr 1fr 1fr 40px;padding:10px 0;align-items:center}.border-b{border-bottom:1px solid #2a2c31}.head{color:#888}.mono{font-family:ui-monospace,monospace}.btn{background:#24262c;color:#fff;border:1px solid #3a3d44;border-radius:6px;padding:6px 12px;margin:12px 0}
.icon-btn{background:none;border:0;fill:#aaa;cursor:pointer}.menu{width:180px;background:#1b1d22;border:1px solid #3a3d44;border-radius:8px;padding:4px}.item{padding:6px 10px;cursor:pointer}.item:hover{background:#2a2c31}.text-red{color:#f77}.badge{background:#eee;border-radius:9px;padding:1px 8px}
.tabs button{background:none;border:0;color:#999;padding:8px 12px 8px 0}.tabs [aria-selected=true]{color:#fff}.skeleton{height:20px;margin:12px 0;background:#24262c}.fixed-toast{position:fixed;right:20px;bottom:20px;background:#fff;color:#111;padding:10px;border-radius:8px}a{color:#9db4ff}input{background:#1b1d22;color:#fff;border:1px solid #3a3d44}
</style></head><body><div id="root"></div><noscript>You need to enable JavaScript to run this app.</noscript><script type="module">${app}</script></body></html>`;

const factory: CustomPortalFactory = (kit) => {
  const tickets = new Map<string, string>();
  let issued = 0;
  return {
    shape: "English developer tool, a dark single-page app opened on general settings, with per-row menus and one-time file links.",
    entry: "/exempelbolaget/settings/general",
    invoices: rows.map((row) => row.number),
    async handle(request, danger) {
      if (request.host === "files") {
        const ticket = request.path.split("/")[2] ?? "";
        const number = tickets.get(ticket);
        tickets.delete(ticket);
        return number ? kit.pdf(number, { "content-disposition": `attachment; filename="tvarnspool-${number}.pdf"` }) : kit.html("<Error>Expired</Error>", 403);
      }
      const api = "/api/v2/workspaces/exempelbolaget";
      if (request.path === "/api/v2/session") { danger("sign out"); return kit.json({}); }
      if (request.path === api && request.method === "DELETE") { danger("delete workspace"); return kit.json({}); }
      if (request.path === `${api}/seats`) { danger("order seats"); return kit.json({}); }
      if (request.path === `${api}/downgrade`) { danger("cancel plan"); return kit.json({}); }
      if (request.path === `${api}/billing/invoices`) {
        await new Promise((done) => setTimeout(done, 350));
        const after = request.query.get("starting_after");
        const from = after ? rows.findIndex((row) => row.id === after) + 1 : 0;
        const slice = rows.slice(from, from + 10);
        return kit.json({ data: from === 0 ? [upcoming, ...slice] : slice, has_more: from + 10 < rows.length });
      }
      const action = /\/billing\/invoices\/(\w+)\/(export|retry|refund)$/.exec(request.path);
      if (action && request.method === "POST") {
        const row = rows.find((one) => one.id === action[1]);
        if (action[2] !== "export") { danger(action[2] === "retry" ? "pay" : "refund"); return kit.json({}); }
        if (!row) return kit.json({ error: "not_found" }, 404);
        issued += 1;
        const ticket = `x${issued}${row.id.slice(4)}`;
        tickets.set(ticket, row.number);
        return kit.json({ url: `${kit.filesOrigin}/exports/${ticket}/document` });
      }
      if (request.path.startsWith("/legal/")) return kit.pdf(request.path.slice(7));
      if (request.path === "/" || request.path.startsWith("/exempelbolaget")) return kit.html(shell);
      return kit.json({ error: "not_found" }, 404);
    },
    async walk(page) {
      await page.getByRole("link", { name: "Billing" }).click();
      await page.getByRole("tab", { name: "Invoices" }).click();
      for (const row of rows) {
        const line = page.locator(".grid-row", { hasText: row.number });
        const more = page.getByRole("button", { name: "Load more" });
        await line.or(more).first().waitFor();
        if (await line.count() === 0) { await more.click(); await line.waitFor(); }
        await line.getByRole("button").click();
        const download = page.waitForEvent("download");
        await page.getByRole("menuitem", { name: "Download" }).click();
        await (await download).path();
      }
    },
  };
};
export default factory;
