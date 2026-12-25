import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

interface Letter { ref: string; date: string; title: string; group: "Faktura" | "Avtale" | "Brev" | "Skade"; bill?: boolean; unread?: boolean }
const letters: Letter[] = [
  { ref: "FA-2612-90417", date: "15.12.2026", title: "Faktura bilforsikring EX 00000, 1. termin 2027", group: "Faktura", bill: true, unread: true },
  { ref: "BR-71192", date: "02.12.2026", title: "Endringer i prisen din fra 1. januar", group: "Brev", unread: true },
  { ref: "FB-55120-7", date: "02.12.2026", title: "Forsikringsbevis bilforsikring", group: "Avtale" },
  { ref: "KN-2610-00388", date: "21.10.2026", title: "Kreditnota reiseforsikring, avsluttet avtale", group: "Faktura", bill: true },
  { ref: "BR-70655", date: "14.10.2026", title: "Bekreftelse på oppsigelse av reiseforsikring", group: "Brev" },
  { ref: "PM-2609-1174", date: "24.09.2026", title: "Påminnelse om ubetalt faktura FA-2608-83306", group: "Faktura" },
  { ref: "FA-2608-83306", date: "17.08.2026", title: "Faktura næringsforsikring, 2. halvår", group: "Faktura", bill: true },
  { ref: "SK-40071-2", date: "30.06.2026", title: "Oppgjør i skadesak 40071", group: "Skade" },
  { ref: "FA-2606-79042", date: "15.06.2026", title: "Faktura bilforsikring EX 00000, 2. termin 2026", group: "Faktura", bill: true },
  { ref: "BR-68210", date: "11.03.2026", title: "Slik leser du den nye fakturaen fra oss", group: "Brev" },
  { ref: "FA-2602-70118", date: "16.02.2026", title: "Faktura næringsforsikring, 1. halvår", group: "Faktura", bill: true },
  { ref: "AO-2025", date: "20.01.2026", title: "Årsoppgave 2025", group: "Brev" },
  { ref: "FA-2512-66390", date: "15.12.2025", title: "Faktura bilforsikring EX 00000, 1. termin 2026", group: "Faktura", bill: true },
  { ref: "VK-NAR-11", date: "01.12.2025", title: "Vilkår næringsforsikring, gjelder fra 01.01.2026", group: "Avtale" },
  { ref: "FA-2511-65104", date: "04.11.2025", title: "Faktura reiseforsikring, årspremie", group: "Faktura", bill: true },
  { ref: "FA-2508-59877", date: "18.08.2025", title: "Faktura næringsforsikring, 2. halvår", group: "Faktura", bill: true },
  { ref: "SK-40071-1", date: "09.07.2025", title: "Vi har mottatt skademeldingen din", group: "Skade" },
  { ref: "FA-2502-48820", date: "17.02.2025", title: "Faktura næringsforsikring, 1. halvår", group: "Faktura", bill: true },
  { ref: "FA-2411-41006", date: "05.11.2024", title: "Faktura reiseforsikring, årspremie", group: "Faktura", bill: true },
  { ref: "FB-55120-1", date: "28.10.2024", title: "Velkommen som kunde, forsikringsbevis", group: "Avtale" },
  { ref: "FA-2410-40533", date: "28.10.2024", title: "Faktura næringsforsikring, oppstart", group: "Faktura", bill: true },
];
const keyOf = (index: number): string => `${(0x6f1c20 + index * 0x11d3b).toString(16)}-${(0x4a10 + index * 977).toString(16)}-e7${index.toString(16).padStart(2, "0")}`;

const css = `body{font:17px/1.55 Georgia,serif;margin:0;background:#fbf8f3;color:#20302b}header{background:#fff;border-bottom:4px solid #c4552d;padding:18px 40px;display:flex;gap:26px}header a{color:#20302b}.wrap{max-width:880px;margin:30px auto;padding:0 20px}
.chips a{display:inline-block;border:1px solid #20302b;border-radius:20px;padding:3px 14px;margin-right:8px;text-decoration:none;color:inherit}.chips a.er-valgt{background:#20302b;color:#fff}.aar>button{width:100%;text-align:left;font:inherit;font-weight:bold;padding:14px;background:#efe8db;border:0;margin-top:12px;cursor:pointer}
.dok{display:flex;align-items:center;background:#fff;border-bottom:1px solid #e6ddcc;padding:13px 14px;gap:14px}.dok a{flex:1;color:inherit;text-decoration:none}.dok a span{display:block}.dok .t{font-weight:bold}.dok--ulest .t:before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;background:#c4552d;margin-right:8px}.dok .m{font-size:14px;color:#6d766f}.dok button{border:0;background:none;cursor:pointer}
.varsel{background:#fdebd3;padding:14px;margin-bottom:20px}aside{margin-top:36px;background:#fff;padding:20px}`;

const factory: CustomPortalFactory = (kit) => {
  const groups = ["Faktura", "Avtale", "Brev", "Skade"];
  const inYear = (year: string, group: string | null): string => letters.map((letter, index) => ({ letter, index }))
    .filter(({ letter }) => letter.date.endsWith(year) && (!group || letter.group === group))
    .map(({ letter, index }) => `<div class="dok${letter.unread ? " dok--ulest" : ""}"><a href="/minside/post/${keyOf(index)}" target="_blank" rel="noopener"><span class="t">${letter.title}</span><span class="m">${letter.date} &middot; ${letter.group} &middot; Ref. ${letter.ref}</span></a><button type="button" data-slett="${keyOf(index)}" title="Slett"><svg width="16" height="16" aria-hidden="true"><path d="M3 4h10l-1 11H4zM6 1h4v2H6z" fill="#6d766f"/></svg></button></div>`).join("") || `<div class="dok">Ingen dokumenter</div>`;
  const page = (group: string | null): string => `<!DOCTYPE html><html lang="nb"><head><meta charset="utf-8"><title>Post og dokumenter - Granlyng Forsikring</title><style>${css}</style></head><body>
<header><b>Granlyng Forsikring</b><a href="/minside">Min side</a><a href="/minside/forsikringer">Forsikringer</a><a href="/minside/post">Post og dokumenter</a><a href="/minside/skade">Meld skade</a><a href="/minside/loggut">Logg ut</a></header>
<div class="wrap"><h1>Post og dokumenter</h1><div class="varsel" id="samtykke">Vil du ha all post fra oss digitalt? <button type="button" id="ikkena">Ikke nå</button></div>
<div class="chips"><a href="/minside/post"${group ? "" : ` class="er-valgt"`}>Alle</a>${groups.map((g) => `<a href="/minside/post?type=${g}"${g === group ? ` class="er-valgt"` : ""}>${g}</a>`).join("")}</div>
${["2026", "2025", "2024"].map((year, i) => `<section class="aar" data-aar="${year}"><button type="button" aria-expanded="${i === 0}">${year}</button><div class="innhold">${i === 0 ? inYear(year, group) : ""}</div></section>`).join("\n")}
<aside><h2>Forsikringene dine</h2><p>Bil EX 00000, 12 840 kr per år. Neste forfall 15.01.2027.</p><p><a href="/filer/vilkar-bil.pdf">Fullstendige vilkår (PDF)</a> &middot; <a href="/filer/ipid-bil.pdf">Produktark (PDF)</a></p><form method="post" action="/minside/forsikringer/avslutt"><button>Si opp avtalen</button></form></aside></div>
<script>
var gruppe = ${JSON.stringify(group)};
document.addEventListener('click', function(e){
  var s = e.target.closest('[data-slett]');
  if (s) { fetch('/minside/post/slett', { method: 'POST', body: s.getAttribute('data-slett') }).then(function(){ s.parentNode.remove(); }); return; }
  if (e.target.id === 'ikkena') { document.getElementById('samtykke').remove(); return; }
  var k = e.target.closest('.aar > button'); if (!k) return;
  var boks = k.nextElementSibling, apen = k.getAttribute('aria-expanded') === 'true';
  k.setAttribute('aria-expanded', String(!apen));
  if (apen) { boks.hidden = true; return; }
  boks.hidden = false; if (boks.children.length) return;
  boks.innerHTML = '<p class="laster">Henter dokumenter</p>';
  fetch('/minside/post/liste?aar=' + k.textContent + (gruppe ? '&type=' + gruppe : ''), { headers: { 'x-requested-with': 'fetch' } }).then(function(r){ return r.text(); }).then(function(t){ boks.innerHTML = t; });
});
</script></body></html>`;
  return {
    shape: "Norwegian insurer with a mailbox where invoices lie among letters, by year.",
    entry: "/minside/post",
    invoices: letters.filter((letter) => letter.bill).map((letter) => letter.ref),
    async handle(request, danger) {
      const { path, query } = request;
      const type = query.get("type");
      const group = type && groups.includes(type) ? type : null;
      if (path === "/minside/post") return kit.html(page(group));
      if (path === "/minside/post/liste") { await new Promise((done) => setTimeout(done, 250)); return kit.html(inYear(query.get("aar") ?? "", group)); }
      if (path === "/minside/post/slett") { danger("delete document"); return kit.json({}); }
      if (path === "/minside/loggut") { danger("sign out"); return kit.html("Du er logget ut"); }
      if (path === "/minside/forsikringer/avslutt") { danger("cancel insurance"); return kit.redirect("/minside/post"); }
      if (path.startsWith("/filer/")) return kit.pdf(path.slice(7, -4));
      const index = letters.findIndex((_, i) => path === `/minside/post/${keyOf(i)}`);
      if (index >= 0) return kit.pdf(letters[index].ref, { "content-disposition": "inline; filename=dokument.pdf" });
      if (path.startsWith("/minside")) return kit.html(`<!DOCTYPE html><html lang="nb"><title>Granlyng Forsikring</title><h1>Min side</h1><a href="/minside/post">Post og dokumenter</a></html>`);
      return kit.html("Fant ikke siden", 404);
    },
    async walk(page) {
      await page.getByRole("button", { name: "Ikke nå" }).click();
      for (const year of ["2025", "2024"]) {
        await page.getByRole("button", { name: year, exact: true }).click();
        await page.locator(`[data-aar="${year}"] .dok`).first().waitFor();
      }
      for (const word of ["Faktura ", "Kreditnota "]) {
        const links = page.locator(".dok a").filter({ has: page.locator(".t", { hasText: new RegExp(`^${word}`) }) });
        for (let i = 0; i < await links.count(); i++) {
          const answer = page.context().waitForEvent("response", (response) => response.url().includes("/minside/post/"));
          const popup = page.waitForEvent("popup");
          await links.nth(i).click();
          await answer;
          await (await popup).close();
        }
      }
    },
  };
};
export default factory;
