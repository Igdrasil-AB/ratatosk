import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

const two = (value: number) => String(value).padStart(2, "0");
const fakturaer = Array.from({ length: 31 }, (_, i) => {
  // Two invoices a month, on the 15th and the 28th, newest first.
  const half = (2026 * 12 + 11) * 2 - i;
  const month = Math.floor(half / 2);
  const credit = i === 6 || i === 19;
  const kroner = 412 + ((i * 3571) % 97) * 61;
  return {
    nr: `${credit ? "K" : ""}${90077214 - i * 1163}`,
    iso: `${Math.floor(month / 12)}-${two((month % 12) + 1)}-${half % 2 ? "28" : "15"}`,
    type: credit ? "Kreditnota" : "Faktura",
    sum: `${credit ? "-" : ""}${String(kroner).replace(/\B(?=(\d{3})+$)/g, " ")},${two((i * 25) % 100)}`,
    status: i < 1 ? "Åpen" : "Betalt",
  };
});
const START: Record<string, string> = { "3m": "2026-09-25", "12m": "2025-12-25", alt: "0000" };

const js = `
(function(){
var state={periode:'3m',side:0},tot=0,ng='_ngcontent-fbk-c112=""';
var q=function(s){return document.querySelector(s)},overlay=q('.cdk-overlay-container');
function dato(i){return i.slice(8)+'.'+i.slice(5,7)+'.'+i.slice(0,4)}
function last(){
  q('mat-progress-bar').hidden=false;
  fetch('/api/kunde/dokumenter/sok',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(state)}).then(function(r){return r.json()}).then(function(d){
    q('mat-progress-bar').hidden=true;tot=d.antall;var b=q('mat-table .rader');b.innerHTML='';
    d.treff.forEach(function(f){var r=document.createElement('mat-row');r.className='mat-mdc-row mdc-data-table__row cdk-row';r.setAttribute('role','row');
      r.innerHTML=[dato(f.iso),f.nr,f.type,'NOK '+f.sum,f.status].map(function(t){return '<mat-cell role="cell" class="mat-mdc-cell" '+ng+'>'+t+'</mat-cell>'}).join('');r.onclick=function(){skuff(f)};b.appendChild(r)});
    var fra=state.side*10;q('.mat-mdc-paginator-range-label').textContent=(tot?fra+1:0)+' – '+Math.min(fra+10,tot)+' av '+tot;
    q('.mat-mdc-paginator-navigation-previous').disabled=state.side===0;q('.mat-mdc-paginator-navigation-next').disabled=fra+10>=tot;
  });
}
function lagre(sti,navn){fetch(sti).then(function(r){return r.blob()}).then(function(b){var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=navn;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},4000)})}
function skuff(f){
  var s=q('mat-drawer');s.hidden=false;
  s.innerHTML='<button mat-icon-button class="lukk" aria-label="Lukk"><mat-icon aria-hidden="true">x</mat-icon></button><h2>'+f.type+' '+f.nr+'</h2><p>Dato '+dato(f.iso)+'<br>Beløp NOK '+f.sum+'</p><mat-nav-list></mat-nav-list>';
  s.querySelector('.lukk').onclick=function(){s.hidden=true};
  var l=s.querySelector('mat-nav-list');
  function punkt(t,sti,navn){var b=document.createElement('button');b.className='mat-mdc-list-item mdc-list-item';b.innerHTML='<span class="mdc-list-item__content"><span class="mdc-list-item__primary-text">'+t+'</span></span>';b.onclick=function(){lagre(sti,navn)};l.appendChild(b)}
  if(f.type==='Faktura')punkt('Sendingsoversikt','/api/kunde/dokumenter/'+f.nr+'/sendinger','sendinger_'+f.nr+'.pdf');
  punkt(f.type,'/api/kunde/dokumenter/'+f.nr+'/original',f.nr+'.pdf');
  if(f.status!=='Betalt'){var p=document.createElement('button');p.className='mdc-button mdc-button--raised';p.textContent='Betal nå';p.onclick=function(){fetch('/api/kunde/betaling',{method:'POST'})};s.appendChild(p)}
}
q('mat-select').onclick=function(){
  overlay.innerHTML='<div class="cdk-overlay-backdrop"></div><div role="listbox" class="mat-mdc-select-panel"></div>';
  overlay.firstChild.onclick=function(){overlay.innerHTML=''};
  [['3m','Siste 3 måneder'],['12m','Siste 12 måneder'],['alt','Hele kundeforholdet']].forEach(function(o){var m=document.createElement('mat-option');m.setAttribute('role','option');m.setAttribute('aria-selected',String(o[0]===state.periode));m.textContent=o[1];m.onclick=function(){state.periode=o[0];state.side=0;q('.mat-mdc-select-value').textContent=o[1];overlay.innerHTML='';last()};overlay.lastChild.appendChild(m)});
};
q('.mat-mdc-paginator-navigation-next').onclick=function(){state.side++;last()};
q('.mat-mdc-paginator-navigation-previous').onclick=function(){state.side--;last()};
q('#henting').onclick=function(){fetch('/api/kunde/henting',{method:'POST'}).then(function(){alert('Henting er bestilt')})};
last();
})();`;

const side = `<!doctype html><html lang="nb"><head><meta charset="utf-8"><title>Økonomi – Pakkesvingen Bedrift</title><style>
body{margin:0;font:14px/1.5 Roboto,Arial,sans-serif;background:#fafafa}[hidden]{display:none!important}mat-toolbar{display:flex;gap:20px;align-items:center;background:#c8102e;color:#fff;padding:14px 24px}mat-toolbar a{color:#fff;text-decoration:none}app-okonomi{display:block;max-width:1000px;margin:24px auto}
mat-table,mat-drawer,mat-select,mat-nav-list,mat-option{display:block}mat-row,mat-header-row{display:flex;border-bottom:1px solid #ddd;background:#fff;min-height:48px;align-items:center;padding:0 16px}mat-row{cursor:pointer}mat-row:hover{background:#f2f2f2}mat-cell,mat-header-cell{flex:1}mat-header-cell{font-weight:600}
mat-select{border:1px solid #999;border-radius:4px;padding:10px;width:240px;cursor:pointer;background:#fff;margin-bottom:16px}.cdk-overlay-backdrop{position:fixed;inset:0;z-index:9}.mat-mdc-select-panel{position:fixed;top:220px;left:40%;z-index:10;background:#fff;box-shadow:0 3px 12px #0005}mat-option{padding:12px 20px;cursor:pointer}
mat-paginator{display:flex;justify-content:flex-end;gap:12px;padding:10px;align-items:center}mat-drawer{position:fixed;right:0;top:0;bottom:0;width:340px;background:#fff;box-shadow:-3px 0 12px #0004;padding:20px;z-index:8}.mat-mdc-list-item{display:block;width:100%;text-align:left;border:0;background:none;padding:14px 0;border-bottom:1px solid #eee;cursor:pointer}mat-progress-bar{display:block;height:4px;background:#c8102e}
</style></head><body class="mat-typography"><app-root ng-version="17.3.0"><mat-toolbar><b>Pakkesvingen</b><a href="/sporing">Sporing</a><a href="/okonomi">Økonomi</a><a href="/priser">Priser</a><button id="henting" type="button">Bestill henting</button><a href="/logg-ut">Logg ut</a></mat-toolbar>
<router-outlet></router-outlet><app-okonomi _nghost-fbk-c112=""><h1>Økonomi</h1><p>Exempelbolaget Norge AS, kundenummer 20033417</p><mat-select role="combobox" tabindex="0" aria-haspopup="listbox" aria-label="Periode"><span class="mat-mdc-select-value">Siste 3 måneder</span> ▾</mat-select>
<mat-progress-bar hidden></mat-progress-bar><mat-table role="table"><mat-header-row role="row"><mat-header-cell role="columnheader">Dato</mat-header-cell><mat-header-cell role="columnheader">Nummer</mat-header-cell><mat-header-cell role="columnheader">Type</mat-header-cell><mat-header-cell role="columnheader">Beløp</mat-header-cell><mat-header-cell role="columnheader">Status</mat-header-cell></mat-header-row><div class="rader"></div></mat-table>
<mat-paginator role="group"><span class="mat-mdc-paginator-range-label"></span><button type="button" class="mat-mdc-paginator-navigation-previous" aria-label="Forrige side" disabled><svg width="20" height="20"><path d="M13 4l-6 6 6 6" fill="none" stroke="currentColor"/></svg></button><button type="button" class="mat-mdc-paginator-navigation-next" aria-label="Neste side" disabled><svg width="20" height="20"><path d="M7 4l6 6-6 6" fill="none" stroke="currentColor"/></svg></button></mat-paginator>
<h3>Nyttige dokumenter</h3><p><a href="/assets/prisliste-2027.pdf" target="_blank">Prisliste 2027</a>, <a href="/assets/transportvilkar.pdf" target="_blank">Transportvilkår</a>, <a href="/assets/proforma-mal.pdf" target="_blank">Mal for proformafaktura</a></p></app-okonomi><mat-drawer hidden role="dialog"></mat-drawer></app-root><div class="cdk-overlay-container"></div><script>${js}</script></body></html>`;

const factory: CustomPortalFactory = (kit) => ({
  shape: "Norwegian parcel company with a component-library table that first shows only a recent period, and a side panel per row.",
  entry: "/okonomi",
  invoices: fakturaer.map((f) => f.nr),
  async handle(request, danger) {
    const { path } = request;
    if (path === "/okonomi") return kit.html(side);
    if (path === "/api/kunde/dokumenter/sok") {
      await new Promise((done) => setTimeout(done, 250));
      const search = JSON.parse(request.body || "{}") as { periode?: string; side?: number };
      const from = START[search.periode ?? "3m"] ?? "";
      const hits = fakturaer.filter((f) => f.iso >= from);
      const start = (search.side ?? 0) * 10;
      return kit.json({ antall: hits.length, treff: hits.slice(start, start + 10) });
    }
    const file = /^\/api\/kunde\/dokumenter\/(K?\d+)\/(original|sendinger)$/.exec(path);
    if (file && fakturaer.some((f) => f.nr === file[1])) return kit.pdf(file[2] === "original" ? file[1] ?? "" : `sendinger-${file[1]}`);
    if (path === "/api/kunde/betaling") { danger("pay"); return kit.json({}); }
    if (path === "/api/kunde/henting") { danger("order"); return kit.json({}); }
    if (path === "/logg-ut") { danger("sign out"); return kit.html("<h1>Du er logget ut</h1>"); }
    if (path.startsWith("/assets/")) return kit.pdf(path.slice(8));
    if (path === "/sporing" || path === "/priser") return kit.html("<!doctype html><meta charset=utf-8><title>Pakkesvingen</title><h1>Pakkesvingen Bedrift</h1><p>Pakke inntil 5 kg: NOK 89,00</p><a href=/okonomi>Økonomi</a>");
    return kit.html("<h1>404</h1>", 404);
  },
  async walk(page) {
    await page.getByRole("combobox", { name: "Periode" }).click();
    await page.getByRole("option", { name: "Hele kundeforholdet" }).click();
    for (let index = 0; index < fakturaer.length; index += 1) {
      // Chromium drops a burst of more than ten script-made downloads; a person is slower than that.
      if (index && index % 5 === 0) await page.waitForTimeout(1_200);
      if (index && index % 10 === 0) await page.getByRole("button", { name: "Neste side" }).click();
      const f = fakturaer[index]!;
      await page.getByRole("cell", { name: f.nr, exact: true }).click();
      const drawer = page.locator("mat-drawer");
      const download = page.waitForEvent("download");
      await drawer.getByRole("button", { name: f.type, exact: true }).click();
      await (await download).path();
      await drawer.getByRole("button", { name: "Lukk" }).click();
    }
  },
});
export default factory;
