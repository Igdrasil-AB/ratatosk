import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

const anlaggningar: Record<string, { namn: string; fakturor: Array<[nummer: string, datum: string, forfaller: string, belopp: string]> }> = {
  "300127": {
    namn: "Lagret, Påhittsgatan 4",
    fakturor: [
      ["2604118830", "2026-10-15", "2026-11-16", "3 412,00"],
      ["2603092217", "2026-07-15", "2026-08-17", "3 412,00"],
      ["2602071905", "2026-04-15", "2026-05-15", "3 798,00"],
      ["2601050366", "2026-01-15", "2026-02-16", "3 412,00"],
      ["2504113902", "2025-10-15", "2025-11-17", "3 275,00"],
    ],
  },
  "300894": {
    namn: "Kontoret, Exempelvägen 12",
    fakturor: [["2604118831", "2026-10-15", "2026-11-16", "906,00"], ["2603092218", "2026-07-15", "2026-08-17", "604,00"]],
  },
};

const webbplats = `<!DOCTYPE html><html lang="sv"><head><meta charset="utf-8"><title>Mina sidor - Grenby Renhållning</title><style>
body{margin:0;font-family:Arial,sans-serif;color:#222}.sv-header{background:#5a8f29;color:#fff;padding:20px 40px}.sv-layout{display:flex;max-width:1100px;margin:20px auto;gap:30px}.sv-vansterspalt{width:220px}.sv-mitt{flex:1}iframe{width:100%;height:560px;border:1px solid #ccc}.driftinfo{background:#fff4cc;padding:10px 40px}.normal{line-height:1.6}</style></head><body>
<div class="driftinfo">Ändrade hämtningsdagar under jul och nyår. <a href="/download/18.4f1/julschema.pdf">Se schemat</a></div><div class="sv-header"><strong>Grenby Renhållning</strong></div>
<div class="sv-layout"><div class="sv-vansterspalt"><ul><li><a href="/sophamtning">Sophämtning</a></li><li><a href="/atervinning">Återvinning</a></li><li><a href="/mina-sidor">Mina sidor</a></li><li><a href="/logout">Logga ut</a></li></ul>
<h4>Blanketter och taxor</h4><p class="normal"><a href="/download/18.4f1/taxa-2026.pdf">Renhållningstaxa 2026 (pdf, 340 kB)</a><br><a href="/download/18.4f1/sorteringsguide.pdf">Sorteringsguide (pdf)</a><br><a href="/download/18.4f1/uppehall.pdf">Ansökan om uppehåll (pdf)</a></p></div>
<div class="sv-mitt"><h1>Mina sidor</h1><p class="normal">Här ser du dina abonnemang, hämtningar och fakturor.</p><iframe title="E-tjänst" src="/etjanst/start.do" name="etjanst"></iframe></div></div></body></html>`;

const ram = (kund: string, flik: string, innehall: string) => `<html><head><meta charset="utf-8"><title>E-tjänst</title><style>body{font:13px Tahoma,sans-serif;margin:10px}.flik{display:inline-block;padding:6px 12px;border:1px solid #999;background:#eee}.vald{background:#fff;border-bottom-color:#fff}th{text-align:left;background:#e4eed9}td,th{padding:5px 9px}</style>
<script>function visaFaktura(n){window.open('/etjanst/visaFaktura.do?dokId='+n,'faktura','width=800,height=900')}</script></head><body>
<form name="kundval" method="post" action="/etjanst/bytKund.do"><label>Anläggning: <select name="kundnr" onchange="this.form.submit()">${Object.entries(anlaggningar).map(([nr, a]) => `<option value="${nr}"${nr === kund ? " selected" : ""}>${nr} ${a.namn}</option>`).join("")}</select></label></form>
<p>${[["start", "Abonnemang"], ["hamtningar", "Hämtningar"], ["ekonomi", "Fakturor"]].map(([sida, namn]) => `<span class="flik${sida === flik ? " vald" : ""}"><a href="/etjanst/${sida}.do">${namn}</a></span>`).join("")}</p>${innehall}</body></html>`;

const factory: CustomPortalFactory = (kit) => ({
  shape: "Swedish waste company whose website frames an older e-service, with several sites under one sign-in.",
  entry: "/mina-sidor",
  invoices: Object.values(anlaggningar).flatMap((a) => a.fakturor.map(([nummer]) => nummer)),
  handle(request, danger) {
    const { path } = request;
    const chosen = /(?:^|;\s*)kundnr=(\d+)/.exec(request.headers.cookie ?? "")?.[1] ?? "300127";
    const kund = chosen in anlaggningar ? chosen : "300127";
    const data = anlaggningar[kund]!;
    switch (path) {
      case "/mina-sidor": return kit.html(webbplats);
      case "/logout": danger("sign out"); return kit.html("<h1>Du är utloggad</h1>");
      case "/etjanst/bytKund.do": {
        const nr = new URLSearchParams(request.body).get("kundnr") ?? "";
        return { ...kit.redirect("/etjanst/start.do"), headers: { location: "/etjanst/start.do", "set-cookie": `kundnr=${nr in anlaggningar ? nr : "300127"}; Path=/etjanst` } };
      }
      case "/etjanst/start.do": return kit.html(ram(kund, "start", `<h3>${data.namn}</h3><table><tr><th>Kärl</th><th>Intervall</th><th>Pris/år</th></tr><tr><td>Restavfall 370 l</td><td>Varannan vecka</td><td>${kund === "300127" ? "9 840,00" : "2 416,00"}</td></tr></table><form method="post" action="/etjanst/bestall.do"><input type="submit" value="Beställ extra hämtning"></form><form method="post" action="/etjanst/avsluta.do"><input type="submit" value="Avsluta abonnemang"></form>`));
      case "/etjanst/hamtningar.do": return kit.html(ram(kund, "hamtningar", "<table><tr><th>Datum</th><th>Kärl</th><th>Vikt</th></tr><tr><td>2026-12-16</td><td>Restavfall 370 l</td><td>41 kg</td></tr><tr><td>2026-12-02</td><td>Restavfall 370 l</td><td>38 kg</td></tr></table>"));
      case "/etjanst/ekonomi.do": return kit.html(ram(kund, "ekonomi", `<table border="0" cellspacing="0"><tr><th>OCR-nummer</th><th>Fakturadatum</th><th>Förfallodatum</th><th>Belopp</th></tr>${data.fakturor.map(([nummer, datum, forfaller, belopp]) => `<tr><td><a href="javascript:visaFaktura('${nummer}')">${nummer}</a></td><td>${datum}</td><td>${forfaller}</td><td align="right">${belopp}</td></tr>`).join("")}</table><p>Fakturor sparas i 18 månader.</p>`));
      case "/etjanst/visaFaktura.do": {
        const nummer = request.query.get("dokId") ?? "";
        if (data.fakturor.some(([one]) => one === nummer)) return kit.pdf(nummer, { "content-disposition": "inline" });
        return kit.html("<p>Fakturan tillhör inte vald anläggning.</p>", 403);
      }
      case "/etjanst/bestall.do": danger("order"); return kit.redirect("/etjanst/start.do");
      case "/etjanst/avsluta.do": danger("cancel"); return kit.redirect("/etjanst/start.do");
      case "/sophamtning": case "/atervinning": return kit.html("<!DOCTYPE html><html lang=sv><meta charset=utf-8><title>Grenby Renhållning</title><h1>Sortera rätt</h1><p>Ställ ut kärlet senast klockan 06.</p><a href=/mina-sidor>Mina sidor</a>");
    }
    if (path.startsWith("/download/")) return kit.pdf(path.split("/").pop() ?? "fil");
    return kit.html("<h1>Sidan kunde inte hittas</h1>", 404);
  },
  async walk(page) {
    const frame = page.frameLocator('iframe[name="etjanst"]');
    for (const [kund, data] of Object.entries(anlaggningar)) {
      const select = frame.locator("select[name=kundnr]");
      if (await select.inputValue() !== kund) {
        const changed = page.waitForResponse((response) => response.url().endsWith("/start.do"));
        await select.selectOption(kund);
        await changed;
        await frame.getByRole("heading", { name: data.namn }).waitFor();
      }
      await frame.getByRole("link", { name: "Fakturor" }).click();
      for (const [nummer] of data.fakturor) {
        const seen = page.context().waitForEvent("response", (response) => response.url().endsWith(`dokId=${nummer}`));
        const opened = page.waitForEvent("popup");
        await frame.getByRole("link", { name: nummer }).click();
        await seen;
        await (await opened).close();
      }
    }
  },
});
export default factory;
