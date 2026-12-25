import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

const PREMIUM = "5510-882417-01";
// guid, title, category, date, name of the file behind it
const dokument = [
  ["5b0e7a14-31c9-4f0e-9d51-0c6a2f8b1e01", "Förnyelseerbjudande 2027", "Erbjudande", "2026-12-08", "fornyelse-2027"],
  ["5b0e7a14-31c9-4f0e-9d51-0c6a2f8b1e02", "Skadeärende 26-4471, beslut", "Skada", "2026-09-22", "skadebeslut"],
  ["5b0e7a14-31c9-4f0e-9d51-0c6a2f8b1e03", "Försäkringsbrev, ändrat antal anställda", "Försäkringsbrev", "2026-06-15", "brev-2"],
  ["5b0e7a14-31c9-4f0e-9d51-0c6a2f8b1e04", "Årspremie 2026, att betala senast 2026-02-28", "Faktura", "2026-01-29", PREMIUM],
  ["5b0e7a14-31c9-4f0e-9d51-0c6a2f8b1e05", "Information om betalning och autogiro", "Information", "2026-01-29", "betalinformation"],
  ["5b0e7a14-31c9-4f0e-9d51-0c6a2f8b1e06", "Försäkringsbrev Företag Bas", "Försäkringsbrev", "2026-01-28", "brev-1"],
  ["5b0e7a14-31c9-4f0e-9d51-0c6a2f8b1e07", "Villkor Företag Bas V112", "Villkor", "2026-01-28", "villkor"],
  ["5b0e7a14-31c9-4f0e-9d51-0c6a2f8b1e08", "Förköpsinformation", "Information", "2026-01-20", "forkop"],
  ["5b0e7a14-31c9-4f0e-9d51-0c6a2f8b1e09", "Offert 88120, preliminär premie 14 208 kr", "Erbjudande", "2026-01-20", "offert"],
] as const;

const komponenter = `
const bas='<style>:host{display:block;font:16px/1.5 Georgia,serif;color:#1c2b22}button{font:inherit;cursor:pointer}</style>';
class GbHeader extends HTMLElement{connectedCallback(){const r=this.attachShadow({mode:'open'});r.innerHTML=bas+'<style>header{background:#24513a;color:#fff;padding:14px 24px;display:flex;gap:22px}a{color:#fff}</style><header><b>Granmo Försäkring</b><slot></slot></header>'}}
class GbRow extends HTMLElement{connectedCallback(){if(this.shadowRoot)return;const r=this.attachShadow({mode:'open'});const d=this.data;
  r.innerHTML=bas+'<style>.rad{all:unset;box-sizing:border-box;display:grid;grid-template-columns:110px 1fr 140px 20px;gap:12px;width:100%;padding:14px 8px;border-bottom:1px solid #cfd8d2;cursor:pointer}.rad:hover{background:#eef4f0}.rad:focus{outline:2px solid #24513a}</style><div class="rad" role="button" tabindex="0"><span>'+d.datum+'</span><span>'+d.rubrik+'</span><span>'+d.kategori+'</span><span aria-hidden="true">›</span></div>';
  r.querySelector('.rad').addEventListener('click',()=>this.dispatchEvent(new CustomEvent('gb-valj',{detail:d.id,bubbles:true,composed:true})))}}
class GbDokument extends HTMLElement{
  connectedCallback(){this.r=this.attachShadow({mode:'open'});this.addEventListener('gb-valj',e=>{history.pushState({},'','/foretag/dokument/'+e.detail);this.rita()});addEventListener('popstate',()=>this.rita());
    this.r.innerHTML=bas+'<p>Hämtar dokument …</p>';fetch('/foretag/api/dokument').then(x=>x.json()).then(x=>{this.lista=x;this.rita()})}
  rita(){const id=location.pathname.split('/')[3];const d=this.lista.find(x=>x.id===id);if(d)this.visa(d);else this.alla('')}
  alla(val){
    this.r.innerHTML=bas+'<h1>Dokument</h1><p>Här samlar vi brev och handlingar om företagets försäkringar.</p><label>Visa <select><option value="">Alla typer</option>'+[...new Set(this.lista.map(x=>x.kategori))].map(k=>'<option'+(k===val?' selected':'')+'>'+k+'</option>').join('')+'</select></label><div class="lista"></div>';
    this.r.querySelector('select').onchange=e=>this.alla(e.target.value);
    this.lista.filter(x=>!val||x.kategori===val).forEach(x=>{const el=document.createElement('gb-dokumentrad');el.data=x;this.r.querySelector('.lista').append(el)})}
  visa(d){
    this.r.innerHTML=bas+'<style>.k{background:#24513a;color:#fff;border:0;padding:10px 18px}.t{background:none;border:0;text-decoration:underline;padding:0}</style><button class="t">Tillbaka</button><h1>'+d.rubrik+'</h1><dl><dt>Datum</dt><dd>'+d.datum+'</dd><dt>Typ</dt><dd>'+d.kategori+'</dd><dt>Avtal</dt><dd>5510-882417</dd></dl><button class="k">Hämta</button>'+(d.kategori==='Erbjudande'?' <button class="k ja">Godkänn erbjudandet</button>':'');
    this.r.querySelector('.t').onclick=()=>{history.pushState({},'','/foretag/dokument');this.rita()};
    this.r.querySelector('.k').onclick=()=>{const a=document.createElement('a');a.href='/foretag/api/dokument/'+d.id+'/fil';a.download='';a.click()};
    const ja=this.r.querySelector('.ja');if(ja)ja.onclick=()=>fetch('/foretag/api/avtal/godkann',{method:'POST'})}
}
class GbKakor extends HTMLElement{connectedCallback(){if(sessionStorage.kakor){this.remove();return}const r=this.attachShadow({mode:'open'});r.innerHTML=bas+'<style>div{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:3px solid #24513a;padding:18px}</style><div role="region" aria-label="Kakor">Vi använder kakor för statistik. <button>Avböj</button> <button>Tillåt</button></div>';r.querySelectorAll('button').forEach(b=>b.onclick=()=>{sessionStorage.kakor='1';this.remove()})}}
customElements.define('gb-header',GbHeader);customElements.define('gb-dokumentrad',GbRow);customElements.define('gb-dokument',GbDokument);customElements.define('gb-kakor',GbKakor);`;

const sida = (innehall: string) => `<!doctype html><html lang="sv"><head><meta charset="utf-8"><title>Granmo Försäkring – Företag</title><style>body{margin:0;background:#fff}main{max-width:880px;margin:24px auto;padding:0 20px;font:16px/1.5 Georgia,serif}</style></head><body>
<gb-header><a href="/foretag">Start</a><a href="/foretag/forsakringar">Försäkringar</a><a href="/foretag/dokument">Dokument</a><a href="/foretag/skada">Anmäl skada</a><a href="/logga-ut">Logga ut</a></gb-header><main>${innehall}</main><gb-kakor></gb-kakor><script>${komponenter}</script></body></html>`;

const factory: CustomPortalFactory = (kit) => ({
  shape: "Swedish business insurance portal built from web components, with one archive for letters of every type.",
  entry: "/foretag/dokument",
  invoices: [PREMIUM],
  handle(request, danger) {
    const { path } = request;
    if (path === "/foretag/api/dokument") return kit.json(dokument.map(([id, rubrik, kategori, datum]) => ({ id, rubrik, kategori, datum })));
    if (path === "/foretag/api/avtal/godkann") { danger("order"); return kit.json({ ok: true }); }
    const file = /^\/foretag\/api\/dokument\/([\w-]+)\/fil$/.exec(path);
    const hit = file && dokument.find(([id]) => id === file[1]);
    if (hit) return kit.pdf(hit[4], { "content-disposition": `attachment; filename="${hit[0]}.pdf"` });
    if (path === "/logga-ut") { danger("sign out"); return kit.html("<h1>Utloggad</h1>"); }
    if (path === "/foretag/dokument" || path.startsWith("/foretag/dokument/")) return kit.html(sida("<gb-dokument></gb-dokument>"));
    if (path === "/foretag/forsakringar") return kit.html(sida("<h1>Företagets försäkringar</h1><p>Företag Bas, årspremie 14 208 kr, gäller till 2027-01-31.</p>"));
    if (path === "/foretag" || path === "/foretag/skada") return kit.html(sida("<h1>Välkommen, Exempelbolaget AB</h1><p>Ring oss på vardagar mellan 8 och 17.</p>"));
    return kit.html("<h1>Sidan saknas</h1>", 404);
  },
  async walk(page) {
    await page.getByRole("button", { name: "Avböj" }).click();
    await page.getByRole("button", { name: "Årspremie 2026" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Hämta" }).click();
    await (await download).path();
  },
});
export default factory;
