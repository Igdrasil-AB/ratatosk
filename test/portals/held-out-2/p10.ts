import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

const css = `body{margin:0;font:16px/1.6 "Gill Sans",Calibri,sans-serif;background:#f3efe9;color:#2a2a2a}.elementor-header{background:#2a2a2a;color:#fff;padding:20px 40px;display:flex;gap:24px}.elementor-header a{color:#fff}.elementor-section{max-width:1040px;margin:24px auto;display:grid;grid-template-columns:2fr 1fr;gap:24px}.elementor-widget{background:#fff;padding:22px;margin-bottom:20px}iframe{width:100%;height:560px;border:0}.knapp{background:#a3472f;color:#fff;border:0;padding:9px 18px;cursor:pointer}`;

const embedded = `<!DOCTYPE html><html lang="sv"><head><meta charset="utf-8"><title>Hyresgästekonomi</title><style>body{font:14px/1.5 Arial,sans-serif;margin:0;color:#223}.rad{display:flex;padding:12px;border-bottom:1px solid #dde;gap:18px;align-items:center}.rad.klickbar{cursor:pointer}.rad.klickbar:hover{background:#f2f6ff}.vaxla{flex:1}.dov{color:#778}.flik{display:inline-block;padding:8px 14px;cursor:pointer}.flik.vald{border-bottom:3px solid #2b5db8}.verktyg a,.verktyg button{display:inline-block;border:1px solid #2b5db8;color:#2b5db8;background:#fff;padding:6px 14px;text-decoration:none;font:inherit;margin-right:8px;cursor:pointer}</style></head><body>
<app-root ng-version="15.2.0"><app-ekonomi _nghost-kxq-c41><div _ngcontent-kxq-c41 id="yta"><p class="dov">Laddar...</p></div></app-ekonomi></app-root>
<script>
(function(){
  var yta = document.getElementById('yta'), data = null, vy = 'avier';
  function lista(){
    var h = '<div><span class="flik' + (vy === 'avier' ? ' vald' : '') + '" data-flik="avier">Avier</span><span class="flik' + (vy === 'avtal' ? ' vald' : '') + '" data-flik="avtal">Avtal och bilagor</span></div>';
    if (vy === 'avier') {
      data.avier.forEach(function(a){ h += '<div class="rad klickbar" data-avi="' + a.id + '"><div class="vaxla"><b>' + a.period + '</b><div class="dov">Lokal 0312, plan 3</div></div><div>' + a.belopp + '</div><div>Förfaller ' + a.forfall + '</div><div>&rsaquo;</div></div>'; });
      h += '<div class="rad dov"><div class="vaxla"><b>' + data.kommande.period + '</b><div>Preliminär, aviseras ' + data.kommande.aviseras + '</div></div><div>' + data.kommande.belopp + '</div></div>';
    } else data.bilagor.forEach(function(b){ h += '<div class="rad"><div class="vaxla">' + b.namn + '</div><div class="dov">' + b.datum + '</div><a href="' + b.fil + '" target="_blank">Öppna</a></div>'; });
    yta.innerHTML = h;
  }
  function detalj(id){
    yta.innerHTML = '<p class="dov">Laddar...</p>';
    fetch('/inbaddat/ekonomi/avi/' + id).then(function(r){ return r.json(); }).then(function(a){
      yta.innerHTML = '<p><span class="flik" data-flik="avier">&lsaquo; Tillbaka</span></p><h2>Hyresavi ' + a.nummer + '</h2><p>' + a.period + '</p>' + a.rader.map(function(r){ return '<div class="rad"><div class="vaxla">' + r[0] + '</div><div>' + r[1] + '</div></div>'; }).join('') + '<div class="rad"><div class="vaxla"><b>Att betala</b></div><b>' + a.belopp + '</b></div><p class="verktyg"><button data-autogiro="1">Anmäl autogiro</button><a href="' + a.fil + '" target="_blank" rel="noopener">Skriv ut</a></p>';
    });
  }
  document.addEventListener('click', function(e){
    var f = e.target.closest('[data-flik]'), a = e.target.closest('[data-avi]');
    if (f) { vy = f.getAttribute('data-flik'); lista(); } else if (a) detalj(a.getAttribute('data-avi'));
    else if (e.target.closest('[data-autogiro]')) fetch('/inbaddat/ekonomi/autogiro', { method: 'POST' });
  });
  fetch('/inbaddat/ekonomi/data').then(function(r){ return r.json(); }).then(function(d){ data = d; setTimeout(lista, 300); });
})();
</script></body></html>`;

const factory: CustomPortalFactory = (kit) => {
  const number = "2027010312";
  const page = `<!DOCTYPE html><html lang="sv-SE"><head><meta charset="utf-8"><title>Min lokal &#8211; Tegelgränden Kontorshus</title><style>${css}</style></head><body class="page-template-default page page-id-418 elementor-default">
<header class="elementor-header"><b>Tegelgränden Kontorshus</b><a href="/min-lokal/">Min lokal</a><a href="/lediga-lokaler/">Lediga lokaler</a><a href="/kontakt/">Kontakt</a><a href="/logga-ut/">Logga ut</a></header>
<div class="elementor-section"><div><div class="elementor-widget"><h1>Hej Exempelbolaget!</h1><p>Välkommen som ny hyresgäst sedan den 1 december 2026. December är hyresfri. Här hittar du allt om din lokal.</p></div>
<div class="elementor-widget elementor-widget-html"><h2>Hyra och ekonomi</h2><iframe src="/inbaddat/ekonomi?hg=55018" title="Hyresgästekonomi" loading="eager"></iframe></div></div>
<div><div class="elementor-widget"><h3>Mötesrum Ugnen</h3><p>Ledigt i dag kl. 13-16. 250 kr per timme, läggs på nästa avi.</p><form method="post" action="/boka/"><button class="knapp">Boka</button></form></div>
<div class="elementor-widget"><h3>Bra att ha</h3><p><a href="/wp-content/uploads/2026/11/ordningsregler.pdf">Ordningsregler</a><br><a href="/wp-content/uploads/2026/11/valkomstbrev.pdf">Välkomstbrev</a><br><a href="/wp-content/uploads/2025/03/sopsortering.pdf">Sopsortering</a><br><a href="/wp-content/uploads/2026/10/prislista-tillval.pdf">Prislista tillval</a></p></div>
<div class="elementor-widget"><h3>Felanmälan</h3><p>Ring 000-00 00 00 eller <a href="/felanmalan/">fyll i formuläret</a>.</p></div>
<div class="elementor-widget"><form method="post" action="/uppsagning/"><button class="knapp">Säg upp lokalen</button></form></div></div></div></body></html>`;
  return {
    shape: "Swedish office landlord whose rent system is embedded in an ordinary website, with one rent invoice.",
    entry: "/min-lokal/",
    invoices: [number],
    handle(request, danger) {
      const { path } = request;
      if (request.host === "files") {
        if (path === "/hg/55018/a/9f31c0") return kit.pdf(number, { "content-disposition": "inline; filename=avi.pdf" });
        const extra = /^\/hg\/55018\/b\/([\w-]+)$/.exec(path);
        return extra ? kit.pdf(extra[1]) : kit.html("Saknas", 404);
      }
      if (path === "/min-lokal/") return kit.html(page);
      if (path === "/logga-ut/") { danger("sign out"); return kit.html("Du är utloggad."); }
      if (path === "/boka/") { danger("book room"); return kit.redirect("/min-lokal/"); }
      if (path === "/uppsagning/") { danger("terminate lease"); return kit.redirect("/min-lokal/"); }
      if (path === "/inbaddat/ekonomi/autogiro") { danger("sign up for direct debit"); return kit.json({}); }
      if (path === "/inbaddat/ekonomi") return kit.html(embedded);
      if (path === "/inbaddat/ekonomi/data") return kit.json({
        avier: [{ id: 88121, period: "1 januari - 31 mars 2027", belopp: "48 250 kr", forfall: "2026-12-31" }],
        kommande: { period: "1 april - 30 juni 2027", belopp: "48 250 kr", aviseras: "2027-03-01" },
        bilagor: [["Hyreskontrakt lokal 0312", "2026-11-04", "hyreskontrakt"], ["Bilaga 1, planritning", "2026-11-04", "planritning"], ["Besiktningsprotokoll vid inflyttning", "2026-12-01", "besiktning"]].map(([namn, datum, fil]) => ({ namn, datum, fil: `${kit.filesOrigin}/hg/55018/b/${fil}` })),
      });
      if (path === "/inbaddat/ekonomi/avi/88121") return kit.json({ nummer: number, period: "1 januari - 31 mars 2027", belopp: "48 250 kr", rader: [["Bashyra", "36 000 kr"], ["Fastighetsskatt", "2 600 kr"], ["Moms 25 %", "9 650 kr"]], fil: `${kit.filesOrigin}/hg/55018/a/9f31c0` });
      if (path.startsWith("/wp-content/uploads/")) return kit.pdf(path.split("/").at(-1)!.replace(".pdf", ""));
      if (/^\/(?:lediga-lokaler|kontakt|felanmalan)\/$/.test(path)) return kit.html(`<!DOCTYPE html><html lang="sv-SE"><title>Tegelgränden Kontorshus</title><h1>Tegelgränden Kontorshus</h1><a href="/min-lokal/">Min lokal</a></html>`);
      return kit.html("Sidan kunde inte hittas", 404);
    },
    async walk(page) {
      const frame = page.frameLocator("iframe[title='Hyresgästekonomi']");
      await frame.locator("[data-avi]").click();
      const answer = page.context().waitForEvent("response", (response) => response.url().includes("/hg/55018/a/"));
      await frame.getByRole("link", { name: "Skriv ut" }).click();
      await answer;
    },
  };
};
export default factory;
