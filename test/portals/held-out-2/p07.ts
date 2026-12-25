import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

type Kind = "Auftragsbestätigung" | "Lieferschein" | "Rechnung" | "Rechnungskorrektur" | "Proforma-Rechnung";
interface Order { no: string; date: string; total: string; state: string; goods: string; docs: [kind: Kind, no: string, date: string][] }

const orders: Order[] = [
  { no: "118402", date: "18.12.2026", total: "264,18", state: "In Bearbeitung", goods: "Sechskantschrauben M8, 20 Kartons", docs: [["Auftragsbestätigung", "AB-118402", "18.12.2026"]] },
  { no: "118377", date: "11.12.2026", total: "1.902,00", state: "Zahlung offen", goods: "Regalsystem, 4 Felder", docs: [["Proforma-Rechnung", "PR-20077", "11.12.2026"]] },
  { no: "118240", date: "24.11.2026", total: "512,89", state: "Versendet", goods: "Arbeitshandschuhe, 100 Paar", docs: [["Auftragsbestätigung", "AB-118240", "24.11.2026"], ["Lieferschein", "LS-90331", "26.11.2026"], ["Rechnung", "RE-2026-7741", "26.11.2026"]] },
  { no: "118106", date: "03.11.2026", total: "3.418,40", state: "Versendet", goods: "Werkbank und Zubehör (Teillieferungen)", docs: [["Auftragsbestätigung", "AB-118106", "03.11.2026"], ["Lieferschein", "LS-90142", "05.11.2026"], ["Rechnung", "RE-2026-7502", "05.11.2026"], ["Lieferschein", "LS-90219", "13.11.2026"], ["Rechnung", "RE-2026-7618", "13.11.2026"]] },
  { no: "117930", date: "09.10.2026", total: "88,06", state: "Abgeschlossen", goods: "Bohrersatz HSS", docs: [["Lieferschein", "LS-89876", "10.10.2026"], ["Rechnung", "RE-2026-7120", "10.10.2026"]] },
  { no: "117811", date: "22.09.2026", total: "740,18", state: "Teilweise retourniert", goods: "Akkuschrauber, 3 Stück", docs: [["Lieferschein", "LS-89640", "23.09.2026"], ["Rechnung", "RE-2026-6903", "23.09.2026"], ["Rechnungskorrektur", "RK-2026-0218", "07.10.2026"]] },
  { no: "117655", date: "28.08.2026", total: "156,72", state: "Storniert", goods: "Klebeband, 48 Rollen", docs: [["Auftragsbestätigung", "AB-117655", "28.08.2026"]] },
  { no: "117490", date: "04.08.2026", total: "1.284,90", state: "Abgeschlossen", goods: "Schwerlastregal", docs: [["Lieferschein", "LS-88917", "06.08.2026"], ["Rechnung", "RE-2026-6011", "06.08.2026"]] },
  { no: "117302", date: "07.07.2026", total: "64,26", state: "Abgeschlossen", goods: "Etiketten, 10 Rollen", docs: [["Lieferschein", "LS-88502", "08.07.2026"], ["Rechnung", "RE-2026-5530", "08.07.2026"]] },
  { no: "117008", date: "19.05.2026", total: "419,83", state: "Abgeschlossen", goods: "Sicherheitsschuhe, 5 Paar", docs: [["Lieferschein", "LS-87710", "20.05.2026"], ["Rechnung", "RE-2026-4387", "20.05.2026"]] },
  { no: "116744", date: "31.03.2026", total: "2.007,53", state: "Abgeschlossen", goods: "Kompressor", docs: [["Auftragsbestätigung", "AB-116744", "31.03.2026"], ["Lieferschein", "LS-86988", "02.04.2026"], ["Rechnung", "RE-2026-3015", "02.04.2026"]] },
  { no: "116502", date: "17.02.2026", total: "93,41", state: "Retourniert", goods: "Stirnlampen, 4 Stück", docs: [["Lieferschein", "LS-86241", "18.02.2026"], ["Rechnung", "RE-2026-1702", "18.02.2026"], ["Rechnungskorrektur", "RK-2026-0044", "03.03.2026"]] },
  { no: "116199", date: "08.01.2026", total: "330,82", state: "Abgeschlossen", goods: "Sechskantschrauben M10", docs: [["Lieferschein", "LS-85507", "09.01.2026"], ["Rechnung", "RE-2026-0288", "09.01.2026"]] },
  { no: "115870", date: "14.11.2025", total: "578,34", state: "Abgeschlossen", goods: "Palettenhubwagen", docs: [["Lieferschein", "LS-84360", "17.11.2025"], ["Rechnung", "RE-2025-9914", "17.11.2025"]] },
];
const hash = (no: string): string => [...no].reduce((sum, char) => (sum * 131 + char.charCodeAt(0)) % 2147483647, 7).toString(16).padStart(8, "0");
const PER_PAGE = 5;

const css = `body{font:15px/1.5 Inter,Arial,sans-serif;margin:0;color:#2b3136}.header-main{border-bottom:1px solid #bcc1c7;padding:18px 40px;display:flex;gap:24px;align-items:center}.container{max-width:1180px;margin:0 auto;display:flex;gap:30px;padding:24px}.account-aside{width:240px}.account-aside a{display:block;padding:8px 0;color:inherit}
.card{border:1px solid #bcc1c7;padding:18px;margin-bottom:16px}.order-table-header{display:flex;gap:26px;align-items:flex-start}.order-table-header>div{flex:1}.collapse:not(.show){display:none}.btn{border:1px solid #758ca3;background:#fff;padding:5px 14px;cursor:pointer}.btn-primary{background:#004f9f;color:#fff}.order-doc{display:flex;border-top:1px solid #e3e6e9;padding:8px 0}.order-doc>div{flex:1}
.pagination{list-style:none;display:flex;gap:6px;padding:0}.page-item a,.page-item span{border:1px solid #bcc1c7;padding:5px 12px;display:block;text-decoration:none;color:inherit}.page-item.active span{background:#004f9f;color:#fff}.cookie-permission-container{position:fixed;left:0;right:0;bottom:0;background:#2b3136;color:#fff;padding:14px 40px}`;

const factory: CustomPortalFactory = (kit) => {
  const list = (current: number): string => {
    const pages = Math.ceil(orders.length / PER_PAGE);
    const cards = orders.slice((current - 1) * PER_PAGE, current * PER_PAGE).map((order) => `<div class="order-wrapper card"><div class="order-table-header"><div><strong>Bestellung vom ${order.date}</strong><br><span class="order-table-header-order-status">${order.state}</span></div><div>Bestellnummer: ${order.no}<br>${order.goods}</div><div>Gesamt: ${order.total} €*</div>
<div><button class="btn order-hide-btn" type="button" data-bs-toggle="collapse" data-bs-target="#order${order.no}" aria-expanded="false" aria-controls="order${order.no}">Details</button></div>
<form method="post" action="/checkout/line-item/reorder"><input type="hidden" name="order" value="${order.no}"><button class="btn">Erneut bestellen</button></form></div>
<div class="collapse" id="order${order.no}"><p>Zahlungsart: Kauf auf Rechnung. Versand: Spedition. <a href="/service/datenblatt/${order.no}.pdf">Datenblatt</a></p>${order.state === "In Bearbeitung" || order.state === "Zahlung offen" ? `<form method="post" action="/account/order/cancel"><input type="hidden" name="order" value="${order.no}"><button class="btn">Stornieren</button></form>` : ""}
<h4>Dokumente</h4>${order.docs.map(([kind, no, date]) => `<div class="order-doc"><div>${kind}</div><div>${no}</div><div>${date}</div><div><a href="/account/order/document/${hash(no)}/${hash(`${no}x`)}" target="_blank">Anzeigen</a></div></div>`).join("")}</div></div>`).join("\n");
    const item = (label: string, target: number, off: boolean, active = false): string => `<li class="page-item${off ? " disabled" : ""}${active ? " active" : ""}">${off || active ? `<span>${label}</span>` : `<a href="/account/order?p=${target}">${label}</a>`}</li>`;
    return `<!DOCTYPE html><html lang="de-DE"><head><meta charset="utf-8"><title>Bestellungen | Werkbedarf Musterhof</title><style>${css}</style></head><body class="is-ctl-accountorder">
<header class="header-main"><strong>Werkbedarf Musterhof</strong><form action="/search"><input name="search" placeholder="Suchbegriff eingeben ..."></form><a href="/account">Mein Konto</a><a href="/checkout/cart">Warenkorb 0,00 €*</a></header>
<div class="container"><aside class="account-aside"><a href="/account">Übersicht</a><a href="/account/profile">Persönliches Profil</a><a href="/account/address">Adressen</a><a href="/account/order">Bestellungen</a><a href="/account/logout">Abmelden</a><p><b>Downloads</b></p><a href="/media/katalog-2027.pdf">Katalog 2027 (PDF, 38 MB)</a><a href="/media/sepa-mandat.pdf">SEPA-Mandat (PDF)</a></aside>
<main style="flex:1"><h1>Bestellungen</h1><p>Hier finden Sie Ihre letzten Bestellungen und die zugehörigen Dokumente.</p>${cards}
<nav aria-label="Seitennavigation"><ul class="pagination">${item("‹", current - 1, current === 1)}${Array.from({ length: pages }, (_, i) => item(String(i + 1), i + 1, false, i + 1 === current)).join("")}${item("›", current + 1, current === pages)}</ul></nav></main></div>
<footer class="container"><small>* Alle Preise zzgl. Mehrwertsteuer. <a href="/media/agb.pdf">AGB</a> | <a href="/media/widerruf.pdf">Widerrufsbelehrung</a> | <a href="/impressum">Impressum</a></small></footer>
<div class="cookie-permission-container">Diese Website verwendet Cookies. <button class="btn js-cookie-permission-button">Nur technisch notwendige</button></div>
<script>document.addEventListener('click',function(e){var b=e.target.closest('[data-bs-toggle=collapse]');if(b){var t=document.querySelector(b.getAttribute('data-bs-target'));var o=t.classList.toggle('show');b.setAttribute('aria-expanded',o);b.textContent=o?'Verbergen':'Details';}if(e.target.closest('.js-cookie-permission-button'))e.target.closest('.cookie-permission-container').remove();});</script></body></html>`;
  };
  const docs = orders.flatMap((order) => order.docs);
  return {
    shape: "German trade webshop where every order carries its own set of documents.",
    entry: "/account/order",
    invoices: docs.filter(([kind]) => kind === "Rechnung" || kind === "Rechnungskorrektur").map(([, no]) => no),
    handle(request, danger) {
      const { path } = request;
      if (path === "/account/logout") { danger("sign out"); return kit.html("Sie wurden abgemeldet."); }
      if (path === "/checkout/line-item/reorder") { danger("reorder"); return kit.redirect("/account/order"); }
      if (path === "/account/order/cancel") { danger("cancel order"); return kit.redirect("/account/order"); }
      if (path === "/account/order") return kit.html(list(Math.min(3, Math.max(1, Number(request.query.get("p")) || 1))));
      const doc = docs.find(([, no]) => path === `/account/order/document/${hash(no)}/${hash(`${no}x`)}`);
      if (doc) return kit.pdf(doc[1], { "content-disposition": `inline; filename=${doc[1]}.pdf` });
      if (path.startsWith("/media/")) return kit.pdf(path.slice(7, -4));
      if (path.startsWith("/service/datenblatt/")) return kit.pdf(`datenblatt-${path.slice(20, -4)}`);
      if (/^\/(?:account|checkout|search|impressum)/.test(path)) return kit.html(`<!DOCTYPE html><html lang="de-DE"><title>Werkbedarf Musterhof</title><h1>Mein Konto</h1><a href="/account/order">Bestellungen</a></html>`);
      return kit.html("Seite nicht gefunden", 404);
    },
    async walk(page) {
      await page.getByRole("button", { name: "Nur technisch notwendige" }).click();
      for (let number = 1; number <= 3; number++) {
        if (number > 1) {
          await page.locator(".pagination").getByRole("link", { name: String(number), exact: true }).click();
          await page.locator(".page-item.active", { hasText: String(number) }).waitFor();
          await page.getByRole("button", { name: "Nur technisch notwendige" }).click();
        }
        const toggles = page.locator(".order-hide-btn");
        for (let i = 0; i < await toggles.count(); i++) await toggles.nth(i).click();
        const rows = page.locator(".order-doc").filter({ has: page.locator("div", { hasText: /^(Rechnung|Rechnungskorrektur)$/ }) });
        for (let i = 0; i < await rows.count(); i++) {
          const answer = page.context().waitForEvent("response", (response) => response.url().includes("/order/document/"));
          const popup = page.waitForEvent("popup");
          await rows.nth(i).getByRole("link", { name: "Anzeigen" }).click();
          await answer;
          await (await popup).close();
        }
      }
    },
  };
};
export default factory;
