import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

interface Bill { no: string; month: string; due: string; ocr: string; sum: string; open?: boolean }

const months = ["december 2026", "november 2026", "oktober 2026", "september 2026", "augusti 2026", "juli 2026", "juni 2026", "maj 2026", "april 2026", "mars 2026", "februari 2026", "januari 2026", "december 2025", "november 2025", "oktober 2025", "september 2025"];
const sums = ["1 147", "1 098", "1 098", "1 236,50", "1 098", "2 011,25", "1 098", "1 098", "1 104", "998", "998", "998", "1 312,75", "998", "998", "1 247"];
const bills: Bill[] = months.map((month, i) => {
  const year = i < 12 ? 2026 : 2025;
  const m = ((11 - i) % 12 + 12) % 12 + 1;
  const no = String(774120931 - i * 1187);
  return { no, month: month[0].toUpperCase() + month.slice(1), due: `${year}-${String(m).padStart(2, "0")}-28`, ocr: `${no}0${i % 10}4`, sum: `${sums[i]} kr`, open: i === 0 };
});

const css = `
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#1c1330;background:#f6f3fa}
.Header_root__a81Zq{background:#3d1a78;color:#fff;display:flex;gap:28px;align-items:center;padding:14px 32px}
.Header_root__a81Zq a,.Header_root__a81Zq button{color:#fff;background:none;border:0;font:inherit;text-decoration:none;cursor:pointer}
.Layout_main__9Kd2e{max-width:760px;margin:32px auto;padding:0 16px}
.Card_card__pQ71x{background:#fff;border-radius:16px;padding:24px;margin-bottom:20px}
.InvoiceList_list__c0Pfm{list-style:none;margin:0;padding:0}
.InvoiceList_item__x3Ka9{border-bottom:1px solid #e4ddf0}
.InvoiceList_trigger__Tn4s1{width:100%;display:flex;justify-content:space-between;align-items:center;padding:16px 4px;background:none;border:0;font:inherit;text-align:left;cursor:pointer}
.InvoiceList_sub__m2Wq0{display:block;font-size:13px;color:#6b6180}
.InvoiceList_panel__Lz8yb{padding:0 4px 20px}
.Button_btn__0aQf4{border:2px solid #3d1a78;background:#fff;color:#3d1a78;border-radius:24px;padding:8px 18px;font:inherit;cursor:pointer;margin:4px 8px 4px 0}
.Button_primary__7uYh2{background:#3d1a78;color:#fff}
.Consent_backdrop__q9{position:fixed;inset:0;background:#0008;display:flex;align-items:flex-end;z-index:50}
.Consent_box__q9{background:#fff;padding:28px;width:100%}
.Chat_bubble__h1{position:fixed;right:20px;bottom:20px;width:56px;height:56px;border-radius:50%;background:#ff7a59;border:0;color:#fff;z-index:20}
.Badge_ok__1{color:#1a7f4b}.Badge_open__1{color:#b45309}`;

const script = `
(function(){
var state = JSON.parse(document.getElementById('__DATA__').textContent);
var list = document.getElementById('invoice-list'), more = document.getElementById('more'), status = document.getElementById('status');
function el(tag, cls, text){ var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
function button(label, cls, run){ var b = el('button', 'Button_btn__0aQf4 ' + (cls || ''), label); b.type = 'button'; b.addEventListener('click', function(){ run(b); }); return b; }
function file(kind, no, b){
  b.disabled = true; var old = b.textContent; b.textContent = 'Hämtar…';
  fetch('/api/selfservice/v3/documents', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + state.accessToken }, body: JSON.stringify({ documentType: kind, reference: no }) })
    .then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function(d){
      var raw = atob(d.content), bytes = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: d.mimeType })); a.download = d.fileName;
      document.body.appendChild(a); a.click(); a.remove();
    }).catch(function(){ status.textContent = 'Något gick fel. Försök igen om en stund.'; })
    .then(function(){ b.disabled = false; b.textContent = old; });
}
function pay(path){ return function(b){ fetch(path, { method: 'POST' }).then(function(){ b.textContent = 'Klart'; }); }; }
function panel(inv){
  var p = el('div', 'InvoiceList_panel__Lz8yb'), dl = el('dl');
  [['Fakturanummer', inv.no], ['OCR-nummer', inv.ocr], ['Förfallodatum', inv.due], ['Abonnemang', '3 st']].forEach(function(x){ dl.appendChild(el('dt', '', x[0])); dl.appendChild(el('dd', '', x[1])); });
  p.appendChild(dl);
  if (inv.open) { p.appendChild(button('Betala ' + inv.sum, 'Button_primary__7uYh2', pay('/api/selfservice/v3/pay'))); p.appendChild(button('Skjut upp betalningen', '', pay('/api/selfservice/v3/defer'))); }
  p.appendChild(button('Samtalsspecifikation', '', function(b){ file('CALL_SPEC', inv.no, b); }));
  p.appendChild(button('Visa som PDF', '', function(b){ file('BILL', inv.no, b); }));
  return p;
}
function add(inv){
  var li = el('li', 'InvoiceList_item__x3Ka9'), t = el('button', 'InvoiceList_trigger__Tn4s1'), l = el('span'), r = el('span'), open = null;
  t.type = 'button'; t.setAttribute('aria-expanded', 'false');
  l.appendChild(el('strong', '', inv.month)); l.appendChild(el('span', 'InvoiceList_sub__m2Wq0', 'Förfaller ' + inv.due));
  r.appendChild(el('span', '', inv.sum)); r.appendChild(el('span', 'InvoiceList_sub__m2Wq0 ' + (inv.open ? 'Badge_open__1' : 'Badge_ok__1'), inv.open ? 'Att betala' : 'Betald'));
  t.appendChild(l); t.appendChild(r); li.appendChild(t);
  t.addEventListener('click', function(){
    if (open) { open.remove(); open = null; } else { open = panel(inv); li.appendChild(open); }
    t.setAttribute('aria-expanded', String(!!open));
  });
  list.appendChild(li);
}
state.invoices.forEach(add);
more.addEventListener('click', function(){
  more.disabled = true;
  fetch('/api/selfservice/v3/invoices?offset=' + list.children.length, { headers: { authorization: 'Bearer ' + state.accessToken } }).then(function(r){ return r.json(); }).then(function(d){
    setTimeout(function(){ d.items.forEach(add); more.disabled = false; if (!d.hasMore) more.remove(); }, 350);
  });
});
document.querySelectorAll('[data-consent]').forEach(function(b){ b.addEventListener('click', function(){ document.getElementById('consent').remove(); }); });
document.getElementById('chat').addEventListener('click', function(){ this.textContent = 'Hej!'; });
})();`;

const factory: CustomPortalFactory = (kit) => {
  const token = "sess-4f0c2b77";
  const first = JSON.stringify({ accessToken: token, invoices: bills.slice(0, 5) });
  const page = `<!DOCTYPE html><html lang="sv"><head><meta charset="utf-8"><title>Fakturor | Mitt Fjällpip</title><style>${css}</style></head><body><div id="__app">
<header class="Header_root__a81Zq"><strong>fjällpip</strong><a href="/mitt">Översikt</a><a href="/mitt/abonnemang">Abonnemang</a><a href="/mitt/fakturor" aria-current="page">Fakturor</a><a href="/mitt/surf">Surf &amp; tillägg</a><a href="/logga-ut" style="margin-left:auto">Logga ut</a></header>
<main class="Layout_main__9Kd2e"><h1>Fakturor</h1>
<section class="Card_card__pQ71x"><h2>Aktuellt saldo</h2><p>Du har <b>1</b> faktura att betala. Exempelbolaget AB, kundnummer 30 118 204.</p><p>Betalsätt: e-faktura. <a href="/mitt/betalsatt">Ändra betalsätt</a></p></section>
<section class="Card_card__pQ71x"><h2>Dina fakturor</h2><ul class="InvoiceList_list__c0Pfm" id="invoice-list"></ul><p role="status" id="status"></p><button type="button" id="more" class="Button_btn__0aQf4">Visa äldre</button></section>
<section class="Card_card__pQ71x"><h2>Bra att veta</h2><ul><li><a href="/media/sa-laser-du-din-faktura.pdf">Så läser du din faktura (PDF)</a></li><li><a href="/media/prislista-foretag-2026.pdf">Prislista företag (PDF, 214 kB)</a></li><li><a href="/mitt/fragor">Vanliga frågor om fakturan</a></li></ul></section>
<section class="Card_card__pQ71x"><h2>Mer surf i jul?</h2><p>Lägg till 50 GB för 99 kr.</p><form method="post" action="/mitt/tillagg/50gb"><button class="Button_btn__0aQf4 Button_primary__7uYh2">Köp nu</button></form></section></main></div>
<button id="chat" class="Chat_bubble__h1" aria-label="Öppna chatten">Chatt</button>
<div id="consent" class="Consent_backdrop__q9"><div role="dialog" aria-label="Kakor" class="Consent_box__q9"><h2>Vi använder kakor</h2><p>En del behövs för att sidan ska fungera, andra hjälper oss att bli bättre.</p><button class="Button_btn__0aQf4" data-consent="min">Bara nödvändiga</button><button class="Button_btn__0aQf4 Button_primary__7uYh2" data-consent="all">Godkänn alla</button></div></div>
<script id="__DATA__" type="application/json">${first}</script><script>${script}</script></body></html>`;
  return {
    shape: "Swedish mobile operator with an expandable list and documents delivered inside an API answer.",
    entry: "/mitt/fakturor",
    invoices: bills.map((bill) => bill.no),
    handle(request, danger) {
      const { path, method } = request;
      if (path === "/mitt/fakturor") return kit.html(page);
      if (path === "/logga-ut") { danger("sign out"); return kit.html("<p>Du är utloggad.</p>"); }
      if (path === "/mitt/tillagg/50gb" && method === "POST") { danger("buy data"); return kit.redirect("/mitt/fakturor"); }
      if (path === "/api/selfservice/v3/pay") { danger("pay"); return kit.json({}); }
      if (path === "/api/selfservice/v3/defer") { danger("defer payment"); return kit.json({}); }
      if (path.startsWith("/media/")) return kit.pdf(path.slice(7, -4));
      if (path.startsWith("/api/") && request.headers.authorization !== `Bearer ${token}`) return kit.json({ error: "unauthorized" }, 401);
      if (path === "/api/selfservice/v3/invoices") {
        const offset = Number(request.query.get("offset") ?? 0);
        return kit.json({ items: bills.slice(offset, offset + 6), hasMore: offset + 6 < bills.length });
      }
      if (path === "/api/selfservice/v3/documents" && method === "POST") {
        const wanted = JSON.parse(request.body) as { documentType: string; reference: string };
        if (!bills.some((bill) => bill.no === wanted.reference)) return kit.json({ error: "not found" }, 404);
        const isBill = wanted.documentType === "BILL";
        const file = kit.pdf(isBill ? wanted.reference : `samtalsspecifikation-${wanted.reference}`);
        return kit.json({ mimeType: "application/pdf", fileName: `${isBill ? "faktura" : "specifikation"}_${wanted.reference}.pdf`, content: Buffer.from(file.body).toString("base64") });
      }
      if (path.startsWith("/mitt")) return kit.html(`<!DOCTYPE html><html lang="sv"><title>Mitt Fjällpip</title><h1>Mitt Fjällpip</h1><p>Exempelbolaget AB</p><a href="/mitt/fakturor">Fakturor</a></html>`);
      return kit.html("Sidan finns inte", 404);
    },
    async walk(page) {
      await page.getByRole("button", { name: "Bara nödvändiga" }).click();
      const items = page.locator("#invoice-list > li");
      while (await page.locator("#more").count()) {
        const before = await items.count();
        await page.locator("#more").click();
        await items.nth(before).waitFor();
      }
      for (let i = 0; i < await items.count(); i++) {
        await items.nth(i).locator("button").first().click();
        // Chromium holds back downloads a script starts after the tenth on one page, so later ones are proved by the answer alone.
        const done = i < 10 ? page.waitForEvent("download") : page.waitForResponse((response) => response.url().endsWith("/documents"));
        await items.nth(i).getByRole("button", { name: "Visa som PDF" }).click();
        await done;
      }
    },
  };
};
export default factory;
