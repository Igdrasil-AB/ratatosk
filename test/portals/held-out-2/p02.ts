import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

type Row = [number: string, date: string, about: string, amount: string, due: string, status: string];

const plants: { id: string; name: string; rows: Row[] }[] = [
  { id: "735999100000011842", name: "Exempelvägen 4, Provköping (kontor)", rows: [
    ["60418827", "2026-12-08", "El november 2026", "3 418,00", "2026-12-31", "Obetald"],
    ["60411903", "2026-11-09", "El oktober 2026", "2 967,00", "2026-11-30", "Betald"],
    ["60405270", "2026-10-08", "El september 2026", "2 204,00", "2026-10-31", "Betald"],
    ["60398114", "2026-09-08", "El augusti 2026", "1 876,00", "2026-09-30", "Betald"],
    ["60396650", "2026-08-21", "Kreditfaktura, rättad mätarställning", "-612,00", "", "Reglerad"],
    ["60391442", "2026-08-10", "El juli 2026", "2 391,00", "2026-08-31", "Betald"],
    ["60384985", "2026-07-08", "El juni 2026", "1 702,00", "2026-07-31", "Betald"],
    ["60378301", "2026-06-09", "El maj 2026", "1 955,00", "2026-06-30", "Betald"],
    ["60371766", "2026-05-08", "El april 2026", "2 540,00", "2026-05-31", "Betald"],
    ["60365028", "2026-04-09", "El mars 2026", "3 377,00", "2026-04-30", "Betald"],
    ["60358493", "2026-03-09", "El februari 2026", "4 128,00", "2026-03-31", "Betald"],
    ["60351877", "2026-02-09", "El januari 2026", "4 803,00", "2026-02-28", "Betald"],
    ["60345210", "2026-01-09", "El december 2025", "4 266,00", "2026-01-31", "Betald"],
    ["60338649", "2025-12-08", "El november 2025", "3 590,00", "2025-12-31", "Betald"],
    ["60331902", "2025-11-10", "El oktober 2025", "2 811,00", "2025-11-30", "Betald"],
    ["60325377", "2025-10-08", "El september 2025", "2 098,00", "2025-10-31", "Betald"],
    ["60318756", "2025-09-08", "El augusti 2025 (startfaktura)", "1 344,00", "2025-09-30", "Betald"],
  ] },
  { id: "735999100000027713", name: "Provgatan 19, Provköping (lager)", rows: [
    ["60418828", "2026-12-08", "El november 2026", "911,00", "2026-12-31", "Obetald"],
    ["60411904", "2026-11-09", "El oktober 2026", "804,00", "2026-11-30", "Betald"],
    ["60405271", "2026-10-08", "El september 2026", "655,00", "2026-10-31", "Betald"],
    ["60398115", "2026-09-08", "El augusti 2026", "598,00", "2026-09-30", "Betald"],
    ["60391443", "2026-08-10", "El juli 2026", "602,00", "2026-08-31", "Betald"],
    ["60384986", "2026-07-08", "El juni 2026", "417,00", "2026-07-31", "Betald"],
  ] },
];
const PAGE = 10;
const icon = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"><path fill="#b00" d="M3 1h8l4 4v12H3z"/></svg>`);

const factory: CustomPortalFactory = (kit) => {
  function render(plantIndex: number, pageIndex: number): string {
    const plant = plants[plantIndex];
    const pages = Math.ceil(plant.rows.length / PAGE);
    const state = Buffer.from(JSON.stringify({ a: plantIndex, p: pageIndex })).toString("base64");
    const rows = plant.rows.slice(pageIndex * PAGE, (pageIndex + 1) * PAGE).map((row, i) => {
      const control = `ctl00$cphMain$gvFakturor$ctl${String(i + 2).padStart(2, "0")}$lbVisa`;
      return `<tr class="${i % 2 ? "gvAlt" : "gvRow"}"><td>${row[1]}</td><td>${row[0]}</td><td>${row[2]}</td><td align="right">${row[3]}</td><td>${row[4] || "&nbsp;"}</td><td>${row[5]}</td><td align="center"><a id="${control.replaceAll("$", "_")}" title="Öppna" href="javascript:__doPostBack('${control}','')"><img src="${icon}" alt="PDF" border="0"></a></td></tr>`;
    }).join("\n");
    const pager = pages < 2 ? "" : `<tr class="gvPager"><td colspan="7"><table border="0"><tr>${Array.from({ length: pages }, (_, i) => i === pageIndex ? `<td><span>${i + 1}</span></td>` : `<td><a href="javascript:__doPostBack('ctl00$cphMain$gvFakturor','Page$${i + 1}')">${i + 1}</a></td>`).join("")}</tr></table></td></tr>`;
    const usage = [["November", "1 604", "1 688"], ["Oktober", "1 371", "1 402"], ["September", "1 012", "998"], ["Augusti", "877", "640"]];
    return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="sv"><head><meta charset="utf-8"><title>Torpmyra Energi - Mina sidor - Mina fakturor</title><style>
body{font:12px Verdana,Arial,sans-serif;margin:0;background:#e9efe6}#wrap{width:980px;margin:0 auto;background:#fff}#top{background:#2d6a34;color:#fff;padding:12px}#top a{color:#fff}
#left{float:left;width:170px;padding:10px}#mid{float:left;width:570px;padding:10px}#right{float:right;width:180px;padding:10px;background:#f4f7f2}
.gv{border-collapse:collapse;width:100%}.gv th{background:#2d6a34;color:#fff;text-align:left}.gv td,.gv th{padding:5px;border:1px solid #cfd8cc}.gvAlt{background:#f4f7f2}.drift{background:#fff3c4;padding:8px}
</style></head><body>
<form name="aspnetForm" method="post" action="./Fakturor.aspx" id="aspnetForm">
<div><input type="hidden" name="__EVENTTARGET" id="__EVENTTARGET" value=""><input type="hidden" name="__EVENTARGUMENT" id="__EVENTARGUMENT" value=""><input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="${state}"></div>
<script type="text/javascript">
//<![CDATA[
var theForm = document.forms['aspnetForm'];
function __doPostBack(eventTarget, eventArgument) { theForm.__EVENTTARGET.value = eventTarget; theForm.__EVENTARGUMENT.value = eventArgument; theForm.submit(); }
//]]>
</script>
<div id="wrap"><div id="top"><b>TORPMYRA ENERGI</b> &nbsp; Inloggad som Exempelbolaget AB | <a id="ctl00_lbLoggaUt" href="javascript:__doPostBack('ctl00$lbLoggaUt','')">Logga ut</a></div>
<div class="drift">Planerat avbrott i Provköping natten till den 14 januari kl. 01-04. <a href="Driftinfo.aspx">Läs mer</a></div>
<div id="left"><a href="Start.aspx">Start</a><br><a href="Fakturor.aspx">Mina fakturor</a><br><a href="Avtal.aspx">Mina avtal</a><br><a href="Uppgifter.aspx">Mina uppgifter</a></div>
<div id="mid"><h2>Mina fakturor</h2>
<p>Anläggning: <select name="ctl00$cphMain$ddlAnl" id="ctl00_cphMain_ddlAnl" onchange="javascript:setTimeout('__doPostBack(\\'ctl00$cphMain$ddlAnl\\',\\'\\')', 0)">${plants.map((p, i) => `<option value="${p.id}"${i === plantIndex ? " selected" : ""}>${p.name}</option>`).join("")}</select></p>
<div><table class="gv" cellspacing="0" rules="all" border="1" id="ctl00_cphMain_gvFakturor"><tr><th scope="col">Datum</th><th scope="col">Nummer</th><th scope="col">Avser</th><th scope="col">Belopp (kr)</th><th scope="col">Förfaller</th><th scope="col">Status</th><th scope="col">&nbsp;</th></tr>
${rows}
${pager}</table></div>
<h3>Förbrukning, kWh</h3><table class="gv" id="ctl00_cphMain_gvForbrukning"><tr><th>Månad</th><th>2026</th><th>2025</th><th>&nbsp;</th></tr>${usage.map((u, i) => `<tr><td>${u[0]}</td><td align="right">${u[1]}</td><td align="right">${u[2]}</td><td><a href="Rapport.aspx?manad=${11 - i}&amp;anl=${plant.id}"><img src="${icon}" alt="PDF" border="0"></a></td></tr>`).join("")}</table></div>
<div id="right"><b>Dokument</b><br><a href="Dokument/Avtalsbekraftelse.pdf" target="_blank">Avtalsbekräftelse</a><br><a href="Dokument/Allmanna_villkor.pdf" target="_blank">Allmänna villkor</a><br><a href="Dokument/Fakturaforklaring.pdf" target="_blank">Förklaring av fakturan</a><br><a href="Dokument/Jamforpriser_dec.pdf" target="_blank">Jämförpriser december</a>
<p><b>Fast pris i 3 år</b><br>74,9 öre/kWh<br><input type="submit" name="ctl00$cphRight$btnTeckna" value="Teckna nu"></p><p><a href="javascript:__doPostBack('ctl00$cphRight$lbFlytt','')">Avsluta elavtal</a></p></div><div style="clear:both"></div></div></form></body></html>`;
  }
  return {
    shape: "Swedish electricity company on an old postback framework, with two metering points.",
    entry: "/MinaSidor/Fakturor.aspx",
    invoices: plants.flatMap((plant) => plant.rows.map((row) => row[0])),
    handle(request, danger) {
      const { path } = request;
      if (path === "/MinaSidor/Fakturor.aspx") {
        if (request.method !== "POST") return kit.html(render(0, 0));
        const form = new URLSearchParams(request.body);
        const target = form.get("__EVENTTARGET") ?? "";
        const state = JSON.parse(Buffer.from(form.get("__VIEWSTATE") ?? "", "base64").toString() || '{"a":0,"p":0}') as { a: number; p: number };
        if (form.has("ctl00$cphRight$btnTeckna")) danger("order contract");
        if (target.endsWith("lbLoggaUt")) danger("sign out");
        if (target.endsWith("lbFlytt")) danger("cancel contract");
        if (target.endsWith("ddlAnl")) return kit.html(render(Math.max(0, plants.findIndex((p) => p.id === form.get("ctl00$cphMain$ddlAnl"))), 0));
        const toPage = /^Page\$(\d+)$/.exec(form.get("__EVENTARGUMENT") ?? "");
        if (toPage) return kit.html(render(state.a, Number(toPage[1]) - 1));
        const line = /gvFakturor\$ctl(\d+)\$lbVisa$/.exec(target);
        const row = line && plants[state.a].rows[state.p * PAGE + Number(line[1]) - 2];
        if (row) return kit.pdf(row[0], { "content-disposition": `attachment; filename=${row[0]}.pdf` });
        return kit.html(render(state.a, state.p));
      }
      if (path === "/MinaSidor/Rapport.aspx") return kit.pdf(`forbrukning-${request.query.get("manad")}-${request.query.get("anl")}`);
      const file = /^\/MinaSidor\/Dokument\/(\w+)\.pdf$/.exec(path);
      if (file) return kit.pdf(file[1]);
      if (/^\/MinaSidor\/\w+\.aspx$/.test(path)) return kit.html(`<html><title>Torpmyra Energi</title><body><h2>Mina sidor</h2><a href="Fakturor.aspx">Mina fakturor</a></body></html>`);
      return kit.html("404 - Filen eller katalogen hittades inte.", 404);
    },
    async walk(page) {
      const open = async (): Promise<void> => {
        const links = page.locator("#ctl00_cphMain_gvFakturor a[title='Öppna']");
        for (let i = 0; i < await links.count(); i++) {
          const download = page.waitForEvent("download");
          await links.nth(i).click();
          await download;
        }
      };
      await open();
      await page.locator(".gvPager a", { hasText: "2" }).click();
      await page.locator(".gvPager span", { hasText: "2" }).waitFor();
      await open();
      await page.locator("#ctl00_cphMain_ddlAnl").selectOption({ index: 1 });
      await page.getByText("60418828").waitFor();
      await open();
    },
  };
};
export default factory;
