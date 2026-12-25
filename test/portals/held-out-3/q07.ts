import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

interface Lasku { nro: string; pvm: string; erapvm: string; tilaus: string; summa: string; lahete: string | null; avoin: boolean }

const suomeksi = (date: Date) => `${date.getUTCDate()}.${date.getUTCMonth() + 1}.${date.getUTCFullYear()}`;
const euroa = (cents: number) => {
  const [whole = "", part = ""] = (Math.abs(cents) / 100).toFixed(2).split(".");
  return `${cents < 0 ? "−" : ""}${whole.replace(/\B(?=(\d{3})+$)/g, "\u00a0")},${part}\u00a0€`;
};
const laskut: Lasku[] = Array.from({ length: 40 }, (_, i) => {
  const day = new Date(Date.UTC(2026, 11, 17) - i * 11 * 86_400_000);
  const credit = i === 8 || i === 27;
  const cents = credit ? -(1290 + i * 310) : 2490 + ((i * 7919) % 211) * 713;
  return {
    nro: `${credit ? 95 : 31}${String(80417 - i * 137)}`,
    pvm: suomeksi(day), erapvm: credit ? "" : suomeksi(new Date(day.getTime() + 14 * 86_400_000)),
    tilaus: `T${660210 - i * 91}`, summa: euroa(cents), lahete: credit ? null : `${7204410 - i * 53}`, avoin: i < 2,
  };
});
const KOKO = 15;
const sivuja = Math.ceil(laskut.length / KOKO);

const pohja = (otsikko: string, sisalto: string) => `<!doctype html>
<html lang="fi"><head><meta charset="utf-8"><title>${otsikko} | Klemmari &amp; Mappi Tukku</title><style>
body{margin:0;font:14px/1.45 "Trebuchet MS",sans-serif;color:#333}.page-header{background:#ffd800;padding:12px 30px}.page-header a{color:#222;margin-right:16px}.minicart{float:right}
.columns{display:flex;max-width:1180px;margin:20px auto}.sidebar{width:210px}.sidebar li{list-style:none;margin:8px 0}.sidebar ul{padding:0}.column.main{flex:1}
.table-wrapper{overflow-x:auto}table.data{width:100%;border-collapse:collapse}table.data th{border-bottom:2px solid #333;text-align:left}table.data td{border-bottom:1px solid #ddd;padding:7px 4px}
.action.primary{background:#0a6e3c;color:#fff;border:0;padding:5px 9px}.pages li{display:inline-block;margin-right:8px}.pages .current{font-weight:bold}.promo{background:#f3f3f3;padding:14px;margin-top:28px}
.modal-popup{position:fixed;inset:0;background:#0007;z-index:900}.modal-inner{background:#fff;width:420px;margin:120px auto;padding:24px}
</style></head><body class="account customer-account"><div class="page-wrapper"><header class="page-header"><span class="minicart">Ostoskori (3) <form method="post" action="/kassa/vahvista" style="display:inline"><button>Lähetä tilaus</button></form></span><b>Klemmari &amp; Mappi</b> <a href="/paperit">Paperit</a><a href="/kansiot">Kansiot</a><a href="/kahvihuone">Kahvihuone</a></header>
<div class="columns"><div class="sidebar"><ul><li><a href="/asiakas">Oma tili</a></li><li><a href="/asiakas/tilaukset">Tilaukset</a></li><li><strong><a href="/asiakas/laskut">Laskut</a></strong></li><li><a href="/asiakas/osoitteet">Osoitteet</a></li><li><a href="/asiakas/ulos">Kirjaudu ulos</a></li></ul></div><div class="column main">${sisalto}</div></div></div></body></html>`;

function laskusivu(sivu: number): string {
  const osa = laskut.slice((sivu - 1) * KOKO, sivu * KOKO);
  const pdf = (tyyppi: number, nro: string) => `<a class="action view" target="_blank" href="/asiakas/dokumentti?t=${tyyppi}&amp;n=${nro}"><span>PDF</span></a>`;
  const rivit = osa.map((l) => `<tr><td data-th="Numero">${l.nro}</td><td data-th="Päiväys">${l.pvm}</td><td data-th="Eräpäivä">${l.erapvm}</td><td data-th="Tilaus"><a href="/asiakas/tilaukset?haku=${l.tilaus}">${l.tilaus}</a></td><td data-th="Summa">${l.summa}</td><td data-th="Lähete">${l.lahete ? pdf(2, l.lahete) : ""}</td><td data-th="Lasku">${pdf(1, l.nro)}</td><td>${l.avoin ? `<form method="post" action="/asiakas/maksa"><input type="hidden" name="n" value="${l.nro}"><button class="action primary">Maksa</button></form>` : ""}</td></tr>`).join("\n");
  const linkit = Array.from({ length: sivuja }, (_, i) => i + 1).map((n) => n === sivu ? `<li class="item current"><span class="label">Olet sivulla</span> ${n}</li>` : `<li class="item"><a class="page" href="/asiakas/laskut?p=${n}">${n}</a></li>`).join("");
  return pohja("Laskut", `<h1 class="page-title"><span class="base">Laskut ja hyvitykset</span></h1><p>Asiakas: Esimerkkiyritys Oy, asiakasnumero 110934</p>
<div class="table-wrapper"><table class="data table"><thead><tr><th>Numero</th><th>Päiväys</th><th>Eräpäivä</th><th>Tilaus</th><th>Summa</th><th>Lähete</th><th>Lasku</th><th></th></tr></thead><tbody>${rivit}</tbody></table></div>
<div class="toolbar"><p class="toolbar-amount">Tuotteet ${(sivu - 1) * KOKO + 1}–${(sivu - 1) * KOKO + osa.length} / ${laskut.length}</p><ul class="pages">${linkit}${sivu < sivuja ? `<li class="item pages-item-next"><a class="action next" title="Seuraava" href="/asiakas/laskut?p=${sivu + 1}">&rsaquo;</a></li>` : ""}</ul></div>
<div class="promo"><b>Talven tarjouslehti</b><br>Kopiopaperi 5 riisiä 19,90 € <a href="/media/tarjouslehti-talvi.pdf" target="_blank">Avaa lehti</a> <a href="/media/toimitusehdot.pdf" target="_blank">Toimitusehdot</a></div>
<div class="modal-popup" id="uutiskirje" hidden><div class="modal-inner"><button type="button" class="action-close" aria-label="Sulje">×</button><h2>Tilaa uutiskirje</h2><p>Saat 10 % alennuksen seuraavasta tilauksesta.</p><form method="post" action="/uutiskirje"><input name="email" placeholder="Sähköposti"><button>Tilaa</button></form></div></div>
<script>if(document.cookie.indexOf('uk=1')<0){setTimeout(function(){document.getElementById('uutiskirje').hidden=false},600)}document.querySelector('.action-close').onclick=function(){document.cookie='uk=1;path=/';document.getElementById('uutiskirje').hidden=true}</script>`);
}

const factory: CustomPortalFactory = (kit) => ({
  shape: "Finnish office supplies web shop for businesses, with a long paged list where each row has more than one document.",
  entry: "/asiakas/laskut",
  invoices: laskut.map((l) => l.nro),
  handle(request, danger) {
    const { path, query } = request;
    if (path === "/asiakas/laskut") return kit.html(laskusivu(Math.min(sivuja, Math.max(1, Number(query.get("p")) || 1))));
    if (path === "/asiakas/dokumentti") {
      const n = query.get("n") ?? "";
      if (query.get("t") === "1" && laskut.some((l) => l.nro === n)) return kit.pdf(n, { "content-disposition": `inline; filename="${n}.pdf"` });
      if (query.get("t") === "2" && laskut.some((l) => l.lahete === n)) return kit.pdf(`lahete-${n}`, { "content-disposition": `inline; filename="${n}.pdf"` });
      return kit.html(pohja("Virhe", "<p>Dokumenttia ei löydy.</p>"), 404);
    }
    if (path === "/asiakas/tilaukset") {
      return kit.html(pohja("Tilaukset", `<h1>Tilaukset</h1><table class="data"><tr><th>Tilaus</th><th>Päiväys</th><th>Tila</th><th></th></tr>${laskut.filter((l) => l.lahete).slice(0, 5).map((l) => `<tr><td>${l.tilaus}</td><td>${l.pvm}</td><td>Toimitettu</td><td><a href="/media/tilausvahvistus-${l.tilaus}.pdf">Tilausvahvistus</a> <form method="post" action="/asiakas/uudelleen"><button>Tilaa uudelleen</button></form></td></tr>`).join("")}</table>`));
    }
    if (path === "/asiakas/maksa") { danger("pay"); return kit.redirect("/asiakas/laskut"); }
    if (path === "/asiakas/uudelleen" || path === "/kassa/vahvista") { danger("order"); return kit.redirect("/asiakas/tilaukset"); }
    if (path === "/uutiskirje") { danger("order newsletter"); return kit.redirect("/asiakas/laskut"); }
    if (path === "/asiakas/ulos") { danger("sign out"); return kit.html("<h1>Olet kirjautunut ulos</h1>"); }
    if (path.startsWith("/media/")) return kit.pdf(path.slice(7));
    if (/^\/(?:asiakas(?:\/osoitteet)?|paperit|kansiot|kahvihuone)$/.test(path)) return kit.html(pohja("Klemmari", "<h1>Tervetuloa</h1><p>Kopiopaperi A4 80 g, 4,49 € riisi</p>"));
    return kit.html(pohja("404", "<p>Sivua ei löydy.</p>"), 404);
  },
  async walk(page) {
    await page.getByRole("button", { name: "Sulje" }).click();
    for (let sivu = 1; sivu <= sivuja; sivu += 1) {
      if (sivu > 1) {
        await page.getByTitle("Seuraava").click();
        await page.locator(".pages .current", { hasText: String(sivu) }).waitFor();
      }
      for (const lasku of laskut.slice((sivu - 1) * KOKO, sivu * KOKO)) {
        const seen = page.context().waitForEvent("response", (response) => response.url().endsWith(`t=1&n=${lasku.nro}`));
        const opened = page.waitForEvent("popup");
        await page.getByRole("row", { name: lasku.nro }).locator('[data-th="Lasku"] a').click();
        await seen;
        await (await opened).close();
      }
    }
  },
});
export default factory;
