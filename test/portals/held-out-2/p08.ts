import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

interface Bill { no: string; date: string; due: string; amount: string; credit?: boolean; open?: boolean; litres: string }
const years: Record<string, Bill[]> = {
  "2026": [
    { no: "9026412", date: "30-11-2026", due: "20-12-2026", amount: "7.418,22", litres: "512,4", open: true },
    { no: "9024107", date: "31-10-2026", due: "20-11-2026", amount: "6.903,75", litres: "478,0" },
    { no: "9021833", date: "30-09-2026", due: "20-10-2026", amount: "7.122,10", litres: "495,1" },
    { no: "9020960", date: "11-09-2026", due: "", amount: "-389,50", litres: "-27,0", credit: true },
    { no: "9019542", date: "31-08-2026", due: "20-09-2026", amount: "5.210,36", litres: "361,9" },
    { no: "9017208", date: "31-07-2026", due: "20-08-2026", amount: "2.874,00", litres: "201,3" },
    { no: "9014915", date: "30-06-2026", due: "20-07-2026", amount: "6.688,47", litres: "466,2" },
    { no: "9012630", date: "31-05-2026", due: "20-06-2026", amount: "6.941,90", litres: "484,8" },
    { no: "9010344", date: "30-04-2026", due: "20-05-2026", amount: "6.015,28", litres: "421,7" },
    { no: "9008051", date: "31-03-2026", due: "20-04-2026", amount: "7.330,64", litres: "517,3" },
    { no: "9005766", date: "28-02-2026", due: "20-03-2026", amount: "6.477,15", litres: "458,8" },
    { no: "9003470", date: "31-01-2026", due: "20-02-2026", amount: "6.820,09", litres: "483,0" },
  ],
  "2025": [
    { no: "8926611", date: "31-12-2025", due: "20-01-2026", amount: "4.912,33", litres: "349,1" },
    { no: "8924320", date: "30-11-2025", due: "20-12-2025", amount: "6.604,81", litres: "468,9" },
    { no: "8922018", date: "31-10-2025", due: "20-11-2025", amount: "6.377,40", litres: "452,0" },
    { no: "8919725", date: "30-09-2025", due: "20-10-2025", amount: "6.590,02", litres: "467,7" },
    { no: "8917431", date: "31-08-2025", due: "20-09-2025", amount: "4.808,55", litres: "342,2" },
    { no: "8915140", date: "31-07-2025", due: "20-08-2025", amount: "2.501,16", litres: "178,6" },
    { no: "8912853", date: "30-06-2025", due: "20-07-2025", amount: "5.977,93", litres: "427,0" },
    { no: "8910562", date: "31-05-2025", due: "20-06-2025", amount: "6.103,70", litres: "436,1" },
    { no: "8908277", date: "30-04-2025", due: "20-05-2025", amount: "5.622,45", litres: "402,3" },
    { no: "8905980", date: "31-03-2025", due: "20-04-2025", amount: "6.218,38", litres: "444,2" },
  ],
  "2024": [
    { no: "8826904", date: "31-12-2024", due: "20-01-2025", amount: "3.140,27", litres: "224,9" },
    { no: "8824617", date: "30-11-2024", due: "20-12-2024", amount: "3.988,60", litres: "285,1" },
    { no: "8822340", date: "31-10-2024", due: "20-11-2024", amount: "1.206,95", litres: "86,4" },
  ],
};

const css = `body{font:14px/1.43 "Helvetica Neue",Helvetica,Arial,sans-serif;margin:0;color:#333}.navbar{background:#ffd100;padding:12px 30px}.navbar a{margin-left:20px;color:#222}.container{width:1000px;margin:20px auto}.nav-tabs{list-style:none;display:flex;padding:0;border-bottom:1px solid #ddd}.nav-tabs a{display:block;padding:9px 16px;text-decoration:none;color:#555}.nav-tabs .active a{border:1px solid #ddd;border-bottom-color:#fff;font-weight:bold}
.table{width:100%;border-collapse:collapse}.table td,.table th{border-top:1px solid #ddd;padding:7px;text-align:left}.text-right{text-align:right!important}.btn{border:1px solid #ccc;background:#fff;border-radius:3px;padding:3px 10px;cursor:pointer;color:#333;text-decoration:none}.btn-primary{background:#222;color:#ffd100}.btn-danger{background:#c9302c;color:#fff}
.modal{display:none;position:fixed;inset:0;background:#0007}.modal.in{display:block}.modal-dialog{width:420px;margin:90px auto;background:#fff;border-radius:5px;padding:18px}.close{float:right;border:0;background:none;font-size:20px}.well{background:#f5f5f5;border:1px solid #e3e3e3;padding:14px;margin:16px 0}`;

const factory: CustomPortalFactory = (kit) => {
  const all = Object.values(years).flat();
  const page = (year: string): string => `<!DOCTYPE html><html lang="da"><head><meta charset="utf-8"><title>Fakturaer ${year} - Tankvang Erhverv</title><style>${css}</style></head><body>
<div class="navbar"><b>TANKVANG ERHVERV</b><a href="/erhverv/forside">Forside</a><a href="/erhverv/kort">Kort</a><a href="/erhverv/tankninger">Tankninger</a><a href="/erhverv/fakturaer">Fakturaer</a><a href="/erhverv/logud">Log ud</a></div>
<div class="container"><h2>Fakturaer</h2><p>Kunde 55-20418, Eksempelfirmaet ApS</p>
<ul class="nav nav-tabs">${Object.keys(years).sort().reverse().map((each) => `<li${each === year ? ` class="active"` : ""}><a href="?aar=${each}">${each}</a></li>`).join("")}</ul>
<table class="table table-striped"><thead><tr><th>Dato</th><th>Bilagsnr.</th><th>Type</th><th class="text-right">Liter</th><th class="text-right">Beløb DKK</th><th>Forfald</th><th>Status</th><th></th></tr></thead><tbody>
${years[year].map((bill) => `<tr><td>${bill.date}</td><td>${bill.no}</td><td>${bill.credit ? "Kreditnota" : "Faktura"}</td><td class="text-right">${bill.litres}</td><td class="text-right">${bill.amount}</td><td>${bill.due || "-"}</td><td>${bill.open ? "Åben" : "Udlignet"}</td><td class="text-right"><a class="btn btn-xs" href="/erhverv/tankninger/liste.pdf?bilag=${bill.no}">Tankninger</a> <button type="button" class="btn btn-xs" data-toggle="modal" data-target="#hentModal" data-bilag="${bill.no}">Hent</button></td></tr>`).join("\n")}
</tbody></table><p class="text-right"><a href="/erhverv/kontoudtog.pdf?aar=${year}">Kontoudtog ${year}</a></p>
<div class="well"><b>Dine kort</b><table class="table"><tr><td>Kort **** 0001</td><td>Varevogn 1</td><td><button class="btn btn-danger" data-post="/erhverv/kort/spaer">Spær</button></td></tr><tr><td>Kort **** 0002</td><td>Varevogn 2</td><td><button class="btn btn-danger" data-post="/erhverv/kort/spaer">Spær</button></td></tr></table><button class="btn btn-primary" data-post="/erhverv/kort/bestil">Bestil nyt kort</button></div>
<p><a href="/dok/prisliste-uge-52.pdf">Prisliste uge 52</a> | <a href="/dok/forretningsbetingelser.pdf">Forretningsbetingelser</a> | <a href="/dok/stationsoversigt.pdf">Stationsoversigt</a></p></div>
<div class="modal fade" id="hentModal" role="dialog"><div class="modal-dialog"><button type="button" class="close" data-dismiss="modal" aria-label="Luk">&times;</button><h4>Vælg format</h4>
<form method="post" action="/erhverv/bilag/hent"><input type="hidden" name="bilag" value=""><input type="hidden" name="__token" value="c71f0a">
<div class="radio"><label><input type="radio" name="format" value="pdf" checked> PDF</label></div><div class="radio"><label><input type="radio" name="format" value="oioubl"> OIOUBL (XML)</label></div><div class="radio"><label><input type="radio" name="format" value="csv"> Regneark (CSV)</label></div>
<button type="button" class="btn" data-dismiss="modal">Fortryd</button> <button type="submit" class="btn btn-primary">OK</button></form></div></div>
<script>
(function(){var m=document.getElementById('hentModal'),f=m.querySelector('form');
document.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;
if(b.getAttribute('data-toggle')==='modal'){f.bilag.value=b.getAttribute('data-bilag');m.className='modal fade in';}
if(b.getAttribute('data-dismiss'))m.className='modal fade';
if(b.getAttribute('data-post')){fetch(b.getAttribute('data-post'),{method:'POST'}).then(function(){b.disabled=true;});}});
f.addEventListener('submit',function(){setTimeout(function(){m.className='modal fade';},50);});})();
</script></body></html>`;
  return {
    shape: "Danish fuel card company with yearly tabs and a format dialog before each file.",
    entry: "/erhverv/fakturaer",
    invoices: all.map((bill) => bill.no),
    handle(request, danger) {
      const { path, query } = request;
      if (path === "/erhverv/fakturaer") return kit.html(page(years[query.get("aar") ?? ""] ? query.get("aar")! : "2026"));
      if (path === "/erhverv/logud") { danger("sign out"); return kit.html("Du er logget ud."); }
      if (path === "/erhverv/kort/spaer") { danger("block card"); return kit.json({}); }
      if (path === "/erhverv/kort/bestil") { danger("order card"); return kit.json({}); }
      if (path === "/erhverv/bilag/hent" && request.method === "POST") {
        const form = new URLSearchParams(request.body);
        const bill = all.find((each) => each.no === form.get("bilag"));
        if (!bill || form.get("__token") !== "c71f0a") return kit.html("Ugyldig forespørgsel", 400);
        if (form.get("format") === "pdf") return kit.pdf(bill.no, { "content-disposition": `attachment; filename="bilag_${bill.no}.pdf"` });
        const xml = form.get("format") === "oioubl";
        return { status: 200, headers: { "content-type": xml ? "application/xml" : "text/csv", "content-disposition": `attachment; filename="bilag_${bill.no}.${xml ? "xml" : "csv"}"` }, body: xml ? `<?xml version="1.0"?><Invoice><ID>${bill.no}</ID></Invoice>` : `${bill.no};${bill.date};${bill.amount}` };
      }
      if (path === "/erhverv/tankninger/liste.pdf") return kit.pdf(`tankninger-${query.get("bilag")}`, { "content-disposition": "attachment; filename=tankninger.pdf" });
      if (path === "/erhverv/kontoudtog.pdf") return kit.pdf(`kontoudtog-${query.get("aar")}`);
      if (path.startsWith("/dok/")) return kit.pdf(path.slice(5, -4));
      if (path.startsWith("/erhverv/")) return kit.html(`<!DOCTYPE html><html lang="da"><title>Tankvang Erhverv</title><h2>Tankvang Erhverv</h2><a href="/erhverv/fakturaer">Fakturaer</a></html>`);
      return kit.html("Siden findes ikke", 404);
    },
    async walk(page) {
      for (const year of ["2026", "2025", "2024"]) {
        await page.locator(".nav-tabs").getByRole("link", { name: year }).click();
        await page.locator(".nav-tabs .active", { hasText: year }).waitFor();
        const buttons = page.getByRole("button", { name: "Hent", exact: true });
        for (let i = 0; i < await buttons.count(); i++) {
          await buttons.nth(i).click();
          const download = page.waitForEvent("download");
          await page.getByRole("button", { name: "OK", exact: true }).click();
          await download;
          await page.locator("#hentModal").waitFor({ state: "hidden" });
        }
      }
    },
  };
};
export default factory;
