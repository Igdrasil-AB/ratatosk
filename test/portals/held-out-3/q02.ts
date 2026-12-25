import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

// number, date, text, amount
const LICENCE: [string, string, string, string][] = [
  ["F260918", "2026-12-01", "Licens Bas + Lön, december", "648,75"],
  ["F260833", "2026-11-02", "Licens Bas + Lön, november", "648,75"],
  ["K260041", "2026-10-19", "Kreditfaktura, extra användare", "-186,25"],
  ["F260751", "2026-10-01", "Licens Bas + Lön, oktober", "835,00"],
  ["F260664", "2026-09-01", "Licens Bas + Lön, september", "835,00"],
  ["F260602", "2026-08-14", "Utbildning Lönekörning, 1 deltagare", "2 368,75"],
  ["F260587", "2026-08-03", "Licens Bas + Lön, augusti", "648,75"],
  ["F260502", "2026-07-01", "Licens Bas + Lön, juli", "648,75"],
  ["F260419", "2026-06-01", "Licens Bas + Lön, juni", "648,75"],
  ["F260333", "2026-05-04", "Licens Bas + Lön, maj", "648,75"],
  ["F260251", "2026-04-01", "Licens Bas + Lön, april", "648,75"],
  ["F260170", "2026-03-02", "Licens Bas + Lön, mars", "648,75"],
  ["F260092", "2026-02-02", "Licens Bas + Lön, februari", "648,75"],
  ["F260011", "2026-01-02", "Licens Bas + Lön, januari", "648,75"],
  ["F250977", "2025-12-01", "Licens Bas, december", "373,75"],
  ["F250894", "2025-11-03", "Licens Bas, november", "373,75"],
  ["F250806", "2025-10-01", "Licens Bas, oktober", "373,75"],
  ["F250721", "2025-09-01", "Licens Bas, september", "373,75"],
  ["F250640", "2025-08-01", "Licens Bas, augusti", "373,75"],
  ["F250555", "2025-07-01", "Licens Bas, juli", "373,75"],
  ["F250472", "2025-06-02", "Licens Bas, juni", "373,75"],
  ["F250390", "2025-05-02", "Licens Bas, maj", "373,75"],
  ["F250388", "2025-05-02", "Startpaket med kontoplan", "1 868,75"],
];
const SALES: [string, string, string, string][] = [
  ["1043", "Testkunden i Påhittet AB", "2026-12-18", "12 500,00"],
  ["1042", "Provföretaget HB", "2026-12-11", "4 375,00"],
  ["1041", "Testkunden i Påhittet AB", "2026-11-27", "12 500,00"],
];
const SIZE = 10;

const master = (title: string, content: string, viewState: string) => `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="sv"><head><meta charset="utf-8" /><title>
	${title} - Siffervinge
</title><style type="text/css">
body{font-family:Verdana,Arial,sans-serif;font-size:12px;margin:0;background:#e9eef0}#topp{background:#1d5b52;color:#fff;padding:8px 14px}#topp a{color:#fff;float:right}
#meny{float:left;width:180px;padding:10px;background:#d5e0de;min-height:640px}#meny a{display:block;padding:4px 0;color:#133}#meny b{display:block;margin-top:12px}
#innehall{margin-left:210px;padding:12px}.ruta{background:#fff;border:1px solid #b4c4c1;padding:12px;margin-bottom:14px;max-width:820px}
.grid{border-collapse:collapse;width:100%}.grid th{background:#1d5b52;color:#fff;text-align:left}.grid td,.grid th{padding:5px;border:1px solid #cfdad8}.alt{background:#f3f7f6}.hoger{text-align:right}
.pager table{margin:0}.pager td{border:0}.knapp{padding:3px 10px}
</style></head><body>
<form method="post" action="/Konto/Abonnemang.aspx" id="aspnetForm">
<div class="aspNetHidden"><input type="hidden" name="__EVENTTARGET" id="__EVENTTARGET" value="" /><input type="hidden" name="__EVENTARGUMENT" id="__EVENTARGUMENT" value="" /><input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="${viewState}" /></div>
<script type="text/javascript">
//<![CDATA[
var theForm = document.forms['aspnetForm'];
function __doPostBack(eventTarget, eventArgument) {
    theForm.__EVENTTARGET.value = eventTarget;
    theForm.__EVENTARGUMENT.value = eventArgument;
    theForm.submit();
}
//]]>
</script>
<div id="topp"><a id="ctl00_lnkLoggaUt" href="javascript:__doPostBack('ctl00$lnkLoggaUt','')">Logga ut</a><strong>SIFFERVINGE</strong> &nbsp; Exempelbolaget AB &nbsp; Räkenskapsår 2026</div>
<div id="meny"><b>Bokföring</b><a href="/Bokforing/Verifikat.aspx">Verifikat</a><b>Försäljning</b><a href="/Forsaljning/Kundfakturor.aspx">Fakturor</a><a href="/Forsaljning/Kunder.aspx">Kunder</a><b>Lön</b><a href="/Lon/Korning.aspx">Lönekörning</a><b>Inställningar</b><a href="/Konto/Foretag.aspx">Företagsuppgifter</a><a href="/Konto/Abonnemang.aspx">Abonnemang</a></div>
<div id="innehall">${content}</div>
</form></body></html>`;

const salesTable = `<table class="grid" cellspacing="0"><tr><th>Nr</th><th>Kund</th><th>Datum</th><th>Belopp</th><th></th></tr>${SALES.map(([nr, who, date, sum]) => `<tr><td>${nr}</td><td>${who}</td><td>${date}</td><td class="hoger">${sum}</td><td><a href="/Forsaljning/Utskrift.ashx?kundfaktura=${nr}">Visa</a></td></tr>`).join("")}</table>`;

function subscription(index: number): string {
  const start = index * SIZE;
  const rows = LICENCE.slice(start, start + SIZE).map(([nr, date, what, sum], at) => {
    const control = `ctl${String(at + 2).padStart(2, "0")}`;
    return `<tr${at % 2 ? ' class="alt"' : ""}>
<td>${nr}</td><td>${date}</td><td>${what}</td><td class="hoger">${sum}</td><td>${start + at === 0 ? "Förfaller 2026-12-31" : "Reglerad"}</td><td><a id="ctl00_Main_gvHist_${control}_lnkVisa" href="javascript:__doPostBack('ctl00$Main$gvHist$${control}$lnkVisa','')">Visa</a></td></tr>`;
  }).join("");
  const pager = [0, 1, 2].map((one) => `<td>${one === index ? `<span>${one + 1}</span>` : `<a href="javascript:__doPostBack('ctl00$Main$gvHist','Page$${one + 1}')">${one + 1}</a>`}</td>`).join("");
  return master("Abonnemang", `<h1>Abonnemang</h1>
<div class="ruta"><h3>Er licens</h3><p>Siffervinge Bas med tillägget Lön. 2 användare. Förnyas månadsvis.</p><p><input type="submit" name="ctl00$Main$btnTillagg" value="Beställ tillägg" class="knapp" /> <input type="submit" name="ctl00$Main$btnAvsluta" value="Avsluta licens" class="knapp" /></p>
<p>Dokument: <a href="/Dokument/Licensavtal_v7.pdf">Licensavtal</a> | <a href="/Dokument/Prislista_2027.pdf">Prislista 2027</a> | <a href="/Dokument/Personuppgiftsbitrade.pdf">Biträdesavtal</a></p></div>
<div class="ruta"><h3>Debitering från Siffervinge till er</h3><div>
<table class="grid" cellspacing="0" rules="all" id="ctl00_Main_gvHist"><tr><th scope="col">Fakturanr</th><th scope="col">Datum</th><th scope="col">Avser</th><th scope="col">Belopp inkl. moms</th><th scope="col">Status</th><th scope="col">&nbsp;</th></tr>
${rows}<tr class="pager"><td colspan="6"><table><tr>${pager}</tr></table></td></tr></table></div></div>
<div class="ruta"><h3>Genväg: era senast skickade kundfakturor</h3>${salesTable}</div>`, Buffer.from(`sida=${index}`).toString("base64"));
}

const factory: CustomPortalFactory = (kit) => ({
  shape: "Swedish accounting software built on an old server framework, where every control posts the page back.",
  entry: "/Konto/Abonnemang.aspx",
  invoices: LICENCE.map(([nr]) => nr),
  handle(request, danger) {
    if (request.path === "/Konto/Abonnemang.aspx") {
      if (request.method !== "POST") return kit.html(subscription(0));
      const form = new URLSearchParams(request.body);
      const state = Buffer.from(form.get("__VIEWSTATE") ?? "", "base64").toString();
      const index = Number(state.replace("sida=", "")) || 0;
      const target = form.get("__EVENTTARGET") ?? "";
      if (target === "ctl00$lnkLoggaUt") { danger("sign out"); return kit.html("<h1>Du har loggats ut</h1>"); }
      if (form.has("ctl00$Main$btnAvsluta")) { danger("cancel"); return kit.html("<h1>Licensen avslutas</h1>"); }
      if (form.has("ctl00$Main$btnTillagg")) { danger("order"); return kit.html("<h1>Tack för beställningen</h1>"); }
      if (target === "ctl00$Main$gvHist") {
        const wanted = Number((form.get("__EVENTARGUMENT") ?? "").replace("Page$", ""));
        return kit.html(subscription(wanted >= 1 && wanted <= 3 ? wanted - 1 : 0));
      }
      const row = /^ctl00\$Main\$gvHist\$ctl(\d+)\$lnkVisa$/.exec(target);
      const licence = row && LICENCE[index * SIZE + Number(row[1]) - 2];
      if (licence) return kit.pdf(licence[0], { "content-disposition": `attachment; filename=${licence[0]}.pdf` });
      return kit.html(subscription(index));
    }
    if (request.path === "/Forsaljning/Utskrift.ashx") return kit.pdf(`kundfaktura-${request.query.get("kundfaktura")}`, { "content-disposition": "inline; filename=Utskrift.pdf" });
    if (request.path === "/Forsaljning/Kundfakturor.aspx") return kit.html(master("Fakturor", `<h1>Kundfakturor</h1><div class="ruta">${salesTable}</div>`, ""));
    if (request.path.startsWith("/Dokument/")) return kit.pdf(request.path.slice(10));
    if (/^\/(?:Bokforing|Forsaljning|Lon|Konto)\/\w+\.aspx$/.test(request.path)) return kit.html(master("Siffervinge", `<h1>Inget att visa</h1><div class="ruta">Det finns inga poster för vald period.</div>`, ""));
    return kit.html("<h1>404</h1>", 404);
  },
  async walk(page) {
    for (const number of [1, 2, 3]) {
      if (number > 1) {
        await page.locator(".pager").getByRole("link", { name: String(number), exact: true }).click();
        await page.locator(".pager span", { hasText: String(number) }).waitFor();
      }
      const links = page.locator("#ctl00_Main_gvHist").getByRole("link", { name: "Visa", exact: true });
      const count = await links.count();
      for (let index = 0; index < count; index += 1) {
        const download = page.waitForEvent("download");
        await links.nth(index).click();
        await (await download).path();
      }
    }
  },
});
export default factory;
