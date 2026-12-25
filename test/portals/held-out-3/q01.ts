import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

interface Bill { nr: string; month: string; date: string; due: string; amount: string; state: string }

const bills: Bill[] = [
  ["7740318821", "December 2026", "2026-12-04", "2026-12-30", "1 079 kr", "Ej betald"],
  ["7740305514", "November 2026", "2026-11-04", "2026-11-30", "1 079 kr", "Betald"],
  ["7740291180", "Oktober 2026", "2026-10-05", "2026-10-30", "1 128 kr", "Betald"],
  ["7740277943", "September 2026", "2026-09-04", "2026-09-30", "1 079 kr", "Betald"],
  ["7740263302", "Augusti 2026", "2026-08-04", "2026-08-31", "1 079 kr", "Betald"],
  ["7740250076", "Juli 2026", "2026-07-03", "2026-07-31", "1 079 kr", "Betald"],
  ["7740236619", "Juni 2026", "2026-06-04", "2026-06-30", "1 079 kr", "Betald"],
  ["7740222958", "Maj 2026", "2026-05-05", "2026-05-29", "1 354 kr", "Betald"],
  ["7740209447", "April 2026", "2026-04-07", "2026-04-30", "979 kr", "Betald"],
  ["7740195730", "Mars 2026", "2026-03-04", "2026-03-31", "979 kr", "Betald"],
  ["7740182265", "Februari 2026", "2026-02-04", "2026-02-27", "979 kr", "Betald"],
  ["7740168801", "Januari 2026", "2026-01-05", "2026-01-30", "979 kr", "Betald"],
  ["7740155172", "December 2025", "2025-12-04", "2025-12-30", "979 kr", "Betald"],
  ["7740141689", "November 2025", "2025-11-04", "2025-11-28", "1 474 kr", "Betald"],
].map(([nr, month, date, due, amount, state]) => ({ nr, month, date, due, amount, state }) as Bill);

const css = `
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#f3f1fa;color:#221a3d}
.sc-bdVaJa{background:#3a1f8f;color:#fff}.sc-bwzfXH{max-width:1040px;margin:0 auto;padding:16px;display:flex;gap:24px;align-items:center}
.sc-bwzfXH a{color:#fff;text-decoration:none}.sc-htpNat{max-width:1040px;margin:24px auto;padding:0 16px;display:grid;grid-template-columns:1fr 300px;gap:24px}
.sc-bxivhb{background:#fff;border-radius:16px;padding:24px;margin-bottom:16px}.sc-ifAKCX{border-top:1px solid #ddd6f3}
.sc-EHOje{all:unset;cursor:pointer;display:grid;grid-template-columns:1fr 120px 100px 24px;width:100%;padding:16px 0}.sc-EHOje:focus-visible{outline:2px solid #3a1f8f}
.sc-bZQynM{padding:0 0 20px}.sc-gzVnrw{background:#3a1f8f;color:#fff;border:0;border-radius:24px;padding:10px 20px;cursor:pointer}
.sc-htoDjs{background:none;border:0;color:#3a1f8f;text-decoration:underline;cursor:pointer;padding:10px 0;margin-right:20px;font:inherit}
.sc-dnqmqq{position:fixed;inset:0;background:#0008;display:flex;align-items:flex-end;z-index:50}.sc-dnqmqq>div{background:#fff;padding:24px;width:100%}
.sc-iwsKbI{position:fixed;right:20px;bottom:20px;border-radius:50%;width:56px;height:56px;border:0;background:#e5407c;color:#fff}`;

const script = `
(function(){
  var root=document.getElementById('fakturalista'), more=document.getElementById('mer'), next=0;
  function el(html){var t=document.createElement('template');t.innerHTML=html.trim();return t.content.firstChild}
  function visaPdf(nr,btn){
    btn.disabled=true;var old=btn.textContent;btn.textContent='Hämtar…';
    fetch('/bff/ekonomi/fakturor/'+nr+'/dokument',{headers:{accept:'application/json'}}).then(function(r){return r.json()}).then(function(d){
      var raw=atob(d.innehall),b=new Uint8Array(raw.length);for(var i=0;i<raw.length;i++)b[i]=raw.charCodeAt(i);
      window.open(URL.createObjectURL(new Blob([b],{type:d.mimeTyp})),'_blank');btn.disabled=false;btn.textContent=old;
    });
  }
  function rad(f){
    var li=el('<div class="sc-ifAKCX eTpRNh"><button type="button" class="sc-EHOje kLmQwz" aria-expanded="false"><span>'+f.manad+'</span><span>'+f.belopp+'</span><span>'+f.status+'</span><span aria-hidden="true">+</span></button></div>');
    var head=li.firstChild;
    head.addEventListener('click',function(){
      var open=head.getAttribute('aria-expanded')==='true';
      root.querySelectorAll('.sc-EHOje').forEach(function(h){h.setAttribute('aria-expanded','false');h.lastChild.textContent='+';var p=h.nextSibling;if(p)p.remove()});
      if(open)return;
      head.setAttribute('aria-expanded','true');head.lastChild.textContent='–';
      var panel=el('<div class="sc-bZQynM hXyTre"><div role="status">Laddar…</div></div>');li.appendChild(panel);
      fetch('/bff/ekonomi/fakturor/'+f.id).then(function(r){return r.json()}).then(function(d){
        panel.innerHTML='<p>Fakturanummer '+d.nummer+'<br>Fakturadatum '+d.datum+'<br>Förfallodatum '+d.forfall+'</p><ul>'+d.rader.map(function(x){return '<li>'+x+'</li>'}).join('')+'</ul>';
        var b=el('<button type="button" class="sc-htoDjs">Öppna som pdf</button>');b.onclick=function(){visaPdf(f.id,b)};panel.appendChild(b);
        if(d.obetald){var p=el('<button type="button" class="sc-gzVnrw">Betala med kort</button>');p.onclick=function(){fetch('/bff/ekonomi/betalningar',{method:'POST',body:f.id}).then(function(){p.textContent='Tack!'})};panel.appendChild(p)}
      });
    });
    return li;
  }
  function hamta(){
    more.disabled=true;
    fetch('/bff/ekonomi/fakturor?hoppa='+next).then(function(r){return r.json()}).then(function(d){
      var s=root.querySelector('.skel');if(s)s.remove();
      d.poster.forEach(function(f){root.appendChild(rad(f))});next=d.nasta;more.disabled=false;more.hidden=next===null;
    });
  }
  more.onclick=hamta;setTimeout(hamta,300);
  var c=document.getElementById('kakor');
  if(localStorage.getItem('kakval'))c.remove();
  c.querySelectorAll('button').forEach(function(b){b.onclick=function(){localStorage.setItem('kakval','1');c.remove()}});
  document.getElementById('uppgradera').onclick=function(){fetch('/bff/bestallning',{method:'POST'})};
  document.getElementById('chatt').onclick=function(){alert('Chatten öppnar kl. 08.00')};
})();`;

const page = `<!doctype html><html lang="sv"><head><meta charset="utf-8"><title>Fakturor | Mina sidor | Norrbågen</title><style>${css}</style></head><body><div id="__app">
<header class="sc-bdVaJa iKxLpo"><div class="sc-bwzfXH"><strong>norrbågen</strong><a href="/mina-sidor">Översikt</a><a href="/mina-sidor/tjanster">Mina tjänster</a><a href="/mina-sidor/fakturor">Fakturor</a><a href="/mina-sidor/logga-ut">Logga ut</a></div></header>
<main class="sc-htpNat"><div><section class="sc-bxivhb"><h1>Fakturor</h1><p>Kund: Exempelbolaget AB, kundnummer 40028817</p>
<div id="fakturalista"><div class="skel">Vi hämtar dina fakturor…</div></div><p><button id="mer" type="button" class="sc-htoDjs">Visa äldre</button></p></section>
<section class="sc-bxivhb"><h2>Vanliga frågor</h2><details><summary>Varför varierar beloppet?</summary><p>Hyrfilm och samtal läggs på månaden efter.</p></details>
<details open><summary>Hur läser jag min faktura?</summary><p>Vi har gjort en guide. <a href="/media/9f2c/exempelfaktura.pdf" target="_blank">Så läser du fakturan (pdf)</a></p></details></section></div>
<aside><section class="sc-bxivhb"><h2>Ditt abonnemang</h2><p>Fiber 250/250<br>TV Mellan, 42 kanaler</p><p><a href="/media/11ab/kanallista-tv-mellan.pdf">Kanallista (pdf)</a><br><a href="/media/77d0/allmanna-villkor.pdf">Allmänna villkor (pdf)</a></p></section>
<section class="sc-bxivhb"><h2>Fiber 1000</h2><p>Bara 100 kr mer per månad.</p><button class="sc-gzVnrw" id="uppgradera" type="button">Uppgradera nu</button></section></aside></main>
<button class="sc-iwsKbI" id="chatt" type="button" aria-label="Öppna chatt">?</button>
<div class="sc-dnqmqq" id="kakor" role="dialog" aria-label="Kakor"><div><h2>Vi använder kakor</h2><p>En del behövs för att sidan ska fungera, andra hjälper oss att förbättra den.</p><button type="button" class="sc-htoDjs">Bara nödvändiga</button><button type="button" class="sc-gzVnrw">Godkänn alla</button></div></div>
</div><script>${script}</script></body></html>`;

const factory: CustomPortalFactory = (kit) => ({
  shape: "Swedish broadband and TV customer pages with expandable monthly rows and documents delivered inside JSON.",
  entry: "/mina-sidor/fakturor",
  invoices: bills.map((bill) => bill.nr),
  handle(request, danger) {
    const { path } = request;
    if (path === "/mina-sidor/fakturor") return kit.html(page);
    if (path === "/mina-sidor" || path === "/mina-sidor/tjanster") {
      return kit.html(`<!doctype html><html lang="sv"><meta charset="utf-8"><title>Mina sidor | Norrbågen</title><h1>Hej Exempelbolaget!</h1><p>Allt fungerar som det ska på din adress.</p><p><a href="/mina-sidor/fakturor">Till fakturorna</a></p>`);
    }
    if (path === "/mina-sidor/logga-ut") { danger("sign out"); return kit.html("<h1>Du är utloggad</h1>"); }
    if (path === "/bff/ekonomi/betalningar") { danger("pay"); return kit.json({ ok: true }); }
    if (path === "/bff/bestallning") { danger("order"); return kit.json({ ok: true }); }
    if (path === "/bff/ekonomi/fakturor") {
      const skip = Number(request.query.get("hoppa") ?? 0);
      const end = skip + 6;
      return kit.json({
        poster: bills.slice(skip, end).map((bill) => ({ id: bill.nr, manad: bill.month, belopp: bill.amount, status: bill.state })),
        nasta: end < bills.length ? end : null,
      });
    }
    const match = /^\/bff\/ekonomi\/fakturor\/(\d+)(\/dokument)?$/.exec(path);
    const bill = match && bills.find((one) => one.nr === match[1]);
    if (match && bill) {
      if (match[2]) return kit.json({ mimeTyp: "application/pdf", innehall: Buffer.from(kit.pdf(bill.nr).body).toString("base64") });
      return kit.json({ nummer: bill.nr, datum: bill.date, forfall: bill.due, obetald: bill.state !== "Betald", rader: ["Fiber 250/250", "TV Mellan", "Hyra av tv-box"] });
    }
    if (path.startsWith("/media/")) return kit.pdf(path.split("/").pop() ?? "media");
    return kit.html("<h1>Sidan finns inte</h1>", 404);
  },
  async walk(page) {
    await page.getByRole("button", { name: "Bara nödvändiga" }).click();
    const more = page.getByRole("button", { name: "Visa äldre" });
    const rows = page.locator("#fakturalista .sc-EHOje");
    for (const count of [6, 12, 14]) {
      await rows.nth(count - 1).waitFor();
      if (count < 14) await more.click();
    }
    for (let index = 0; index < bills.length; index += 1) {
      await rows.nth(index).click();
      const popup = page.waitForEvent("popup");
      await page.getByRole("button", { name: "Öppna som pdf" }).click();
      await (await popup).close();
    }
  },
});
export default factory;
