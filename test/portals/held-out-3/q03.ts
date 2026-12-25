import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

const belege: Record<string, Array<{ nr: string; tag: string; text: string; eur: string }>> = {
  "2026": [
    { nr: "R-2026-118204", tag: "01.12.2026", text: "Webpaket M, 12/2026", eur: "11,88" },
    { nr: "R-2026-109377", tag: "02.11.2026", text: "Domains (3), Jahresgebühr", eur: "42,84" },
    { nr: "R-2026-101955", tag: "01.09.2026", text: "Webpaket M, 09-11/2026", eur: "35,64" },
    { nr: "G-2026-000871", tag: "17.08.2026", text: "Gutschrift Ausfall Postfach", eur: "-5,94" },
    { nr: "R-2026-083310", tag: "01.06.2026", text: "Webpaket M, 06-08/2026", eur: "35,64" },
    { nr: "R-2026-070028", tag: "20.04.2026", text: "Zertifikat, 12 Monate", eur: "58,31" },
    { nr: "R-2026-061442", tag: "02.03.2026", text: "Webpaket M, 03-05/2026", eur: "35,64" },
    { nr: "R-2026-052719", tag: "09.02.2026", text: "Zusatzpostfächer 10 Stück", eur: "17,85" },
  ],
  "2025": [
    { nr: "R-2025-094116", tag: "01.12.2025", text: "Webpaket M, 12/2025-02/2026", eur: "35,64" },
    { nr: "R-2025-088263", tag: "03.11.2025", text: "Domains (3), Jahresgebühr", eur: "42,84" },
    { nr: "R-2025-071590", tag: "01.09.2025", text: "Webpaket S, 09-11/2025", eur: "17,82" },
    { nr: "R-2025-055047", tag: "02.06.2025", text: "Webpaket S, 06-08/2025", eur: "17,82" },
    { nr: "R-2025-038812", tag: "03.03.2025", text: "Webpaket S, 03-05/2025", eur: "17,82" },
  ],
  "2024": [
    { nr: "R-2024-090671", tag: "02.12.2024", text: "Webpaket S, 12/2024-02/2025", eur: "17,82" },
    { nr: "R-2024-084239", tag: "04.11.2024", text: "Domain, Jahresgebühr", eur: "14,28" },
    { nr: "R-2024-084112", tag: "01.11.2024", text: "Einrichtung", eur: "9,90" },
  ],
};
const icon = (letters: string, colour: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22"><rect width="22" height="22" rx="3" fill="${colour}"/><text x="2" y="15" font-size="9" fill="white">${letters}</text></svg>`)}`;
const pdfIcon = icon("PDF", "#b00");
const xmlIcon = icon("XML", "#357");

const frame = (sid: string, inhalt: string) => `<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN">
<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><title>Kundencenter - Krugwolke Hosting</title>
<style>body,td{font:13px Arial,Helvetica,sans-serif}a{color:#00508c}.nav td{background:#dde8f0;padding:6px}.liste td{padding:4px 8px;border-bottom:1px solid #ccc}.kopf td{background:#00508c;color:#fff;font-weight:bold}img{border:0}</style></head>
<body bgcolor="#ffffff"><table width="960" align="center" cellpadding="0" cellspacing="0"><tr><td colspan="2" height="60"><font size="5" color="#00508c"><b>Krugwolke</b></font> Kundencenter</td></tr><tr valign="top"><td width="190">
<table class="nav" width="170" cellspacing="1"><tr><td><a href="index.php?sid=${sid}">Startseite</a></td></tr><tr><td><a href="domains.php?sid=${sid}">Domains &amp; DNS</a></td></tr><tr><td><a href="postfach.php?sid=${sid}">E-Mail-Postfächer</a></td></tr><tr><td><a href="buchhaltung.php?sid=${sid}">Buchhaltung</a></td></tr><tr><td><a href="stammdaten.php?sid=${sid}">Stammdaten</a></td></tr><tr><td><a href="abmelden.php?sid=${sid}">Abmelden</a></td></tr></table>
</td><td>${inhalt}</td></tr><tr><td colspan="2" align="center"><hr size="1"><a href="docs/agb.pdf">AGB</a> | <a href="docs/widerruf.pdf">Widerrufsbelehrung</a> | <a href="impressum.php">Impressum</a></td></tr></table></body></html>`;

const factory: CustomPortalFactory = (kit) => {
  const sid = "a81f0c77d2";
  const start = frame(sid, `<h2>Guten Tag, Exempelbolaget</h2><p>Kundennummer 5583021</p><table class="liste" cellspacing="0"><tr class="kopf"><td>Vertrag</td><td>Tarif</td><td>N&auml;chste Abrechnung</td><td></td></tr>
<tr><td>V-771203</td><td>Webpaket M</td><td>01.03.2027</td><td><a href="kuendigen.php?v=771203&amp;sid=${sid}">K&uuml;ndigen</a></td></tr><tr><td>V-771204</td><td>exempelbolaget.example + 2 weitere</td><td>02.11.2027</td><td><a href="kuendigen.php?v=771204&amp;sid=${sid}">K&uuml;ndigen</a></td></tr></table>
<h3>Aktuelles</h3><p>12.12.2026: Wartung der Mailserver in der Nacht zum 14.12.</p><p>Neu: Webpaket L. <a href="docs/preisliste_2027.pdf">Preisliste ansehen</a></p>`);
  const accounting = (year: string) => frame(sid, `<h2>Buchhaltung</h2><form action="buchhaltung.php" method="get"><input type="hidden" name="sid" value="${sid}">Zeitraum: <select name="jahr">${["2026", "2025", "2024"].map((one) => `<option value="${one}"${one === year ? " selected" : ""}>${one}</option>`).join("")}</select> <input type="submit" value="Anzeigen"></form><br>
<table class="liste" width="720" cellspacing="0"><tr class="kopf"><td>Belegnummer</td><td>Datum</td><td>Leistung</td><td align="right">Betrag EUR</td><td>&nbsp;</td></tr>
${(belege[year] ?? []).map((b) => `<tr><td nowrap>${b.nr}</td><td>${b.tag}</td><td>${b.text}</td><td align="right">${b.eur}</td><td nowrap><a href="beleg.php?sid=${sid}&amp;nr=${b.nr}&amp;f=1"><img src="${pdfIcon}" width="22" height="22" alt=""></a> <a href="beleg.php?sid=${sid}&amp;nr=${b.nr}&amp;f=2"><img src="${xmlIcon}" width="22" height="22" alt="" title="XRechnung"></a></td></tr>`).join("\n")}
</table><h3>Vertragsunterlagen</h3><table class="liste" width="720" cellspacing="0"><tr class="kopf"><td>Unterlage</td><td>Datum</td><td>&nbsp;</td></tr>
${[["Auftragsbest&auml;tigung V-771203", "01.11.2024", "AB-771203"], ["SEPA-Lastschriftmandat", "01.11.2024", "SEPA-5583021"], ["Vertrag zur Auftragsverarbeitung", "04.11.2024", "AVV-5583021"]].map(([name, tag, nr]) => `<tr><td>${name}</td><td>${tag}</td><td><a href="unterlage.php?sid=${sid}&amp;nr=${nr}"><img src="${pdfIcon}" width="22" height="22" alt=""></a></td></tr>`).join("")}</table>`);
  return {
    shape: "German hosting customer centre from the table-layout era, opened on its start page, with one list per year.",
    entry: `/kundencenter/index.php?sid=${sid}`,
    invoices: Object.values(belege).flat().map((b) => b.nr),
    handle(request, danger) {
      const file = request.path.replace("/kundencenter/", "");
      switch (file) {
        case "index.php": return kit.html(start);
        case "buchhaltung.php": return kit.html(accounting(request.query.get("jahr") ?? "2026"));
        case "beleg.php": {
          const nr = request.query.get("nr") ?? "";
          if (!Object.values(belege).flat().some((b) => b.nr === nr)) break;
          if (request.query.get("f") === "2") return { status: 200, headers: { "content-type": "application/xml", "content-disposition": `attachment; filename="${nr}.xml"` }, body: `<?xml version="1.0"?><Invoice><ID>${nr}</ID></Invoice>` };
          return kit.pdf(nr, { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${nr}.pdf"` });
        }
        case "unterlage.php": return kit.pdf(request.query.get("nr") ?? "unterlage", { "content-disposition": "attachment; filename=\"unterlage.pdf\"" });
        case "abmelden.php": danger("sign out"); return kit.html("<p>Sie wurden abgemeldet.</p>");
        case "kuendigen.php":
          if (request.method === "POST") { danger("cancel"); return kit.html(frame(sid, "<h2>K&uuml;ndigung eingegangen</h2>")); }
          return kit.html(frame(sid, `<h2>Vertrag k&uuml;ndigen</h2><form method="post"><input type="submit" value="Jetzt k&uuml;ndigen"></form>`));
        case "domains.php": case "postfach.php": case "stammdaten.php": case "impressum.php":
          return kit.html(frame(sid, "<h2>Verwaltung</h2><p>Exempelbolaget, Musterweg 1, 00000 Musterstadt</p>"));
      }
      if (file.startsWith("docs/")) return kit.pdf(file.slice(5));
      return kit.html("Not Found", 404);
    },
    async walk(page) {
      await page.getByRole("link", { name: "Buchhaltung" }).click();
      for (const year of Object.keys(belege)) {
        await page.locator("select[name=jahr]").selectOption(year);
        await page.getByRole("button", { name: "Anzeigen" }).click();
        for (const beleg of belege[year] ?? []) {
          const download = page.waitForEvent("download");
          await page.getByRole("row", { name: beleg.nr }).last().getByRole("link").first().click();
          await (await download).path();
        }
      }
    },
  };
};
export default factory;
