import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

interface Paper { id: string; label: string; heading: string; sum: string }
interface Trip { ref: string; from: string; to: string; day: string; note?: string; papers: Paper[] }

const receipt = (id: string, sum: string): Paper => ({ id, label: "Receipt", heading: "Payment receipt", sum });
const upcoming: Trip[] = [
  { ref: "KXW4TP", from: "Aldermouth", to: "Penny Cross", day: "Tue 12 Jan 2027", papers: [receipt("RC-7710924", "£64.20")] },
];
const past: Trip[] = [
  { ref: "JH2MRV", from: "Penny Cross", to: "Aldermouth", day: "Fri 4 Dec 2026", papers: [receipt("RC-7655031", "£58.90")] },
  { ref: "PL9QDA", from: "Aldermouth", to: "Wexcombe Junction", day: "Wed 11 Nov 2026", papers: [receipt("RC-7590218", "£31.00"), { id: "RC-7591140", label: "Receipt for seat upgrade", heading: "Payment receipt", sum: "£12.50" }] },
  { ref: "TB6NCE", from: "Aldermouth", to: "Great Harrow Sands", day: "Mon 19 Oct 2026", note: "Cancelled", papers: [receipt("RC-7502877", "£112.40"), { id: "CN-0048816", label: "Refund note", heading: "Credit note", sum: "-£102.40" }] },
  { ref: "MV8ZKS", from: "Wexcombe Junction", to: "Aldermouth", day: "Thu 3 Sep 2026", papers: [receipt("RC-7388460", "£29.75")] },
  { ref: "RD3GYF", from: "Aldermouth", to: "Penny Cross", day: "Sat 8 Aug 2026", note: "Reward trip, 4,000 points", papers: [] },
  { ref: "WN7EXB", from: "Lower Tarn", to: "Aldermouth", day: "Wed 17 Jun 2026", papers: [receipt("RC-7141906", "£52.35")] },
  { ref: "FQ5LHU", from: "Penny Cross", to: "Lower Tarn", day: "Tue 16 Jun 2026", papers: [receipt("RC-7141905", "£47.10")] },
  { ref: "CG1VPJ", from: "Aldermouth", to: "Wexcombe Junction", day: "Mon 9 Mar 2026", papers: [receipt("RC-6820553", "£31.00")] },
];
const every = [...upcoming, ...past];
const papers = every.flatMap((trip) => trip.papers);

const wrap = (title: string, inner: string) => `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><title>${title} | Larkhollow Rail</title><style>
body{margin:0;font:17px/1.5 "Gill Sans",Calibri,sans-serif;color:#14213d}.c-masthead{background:#14213d;padding:16px 5%}.c-masthead a{color:#fff;margin-right:24px;text-decoration:none}.o-wrapper{max-width:860px;margin:30px auto;padding:0 16px}
.c-trip{border:1px solid #c9cfdd;border-radius:6px;margin:14px 0;display:block;color:inherit;text-decoration:none}.c-trip__body{padding:16px 20px;display:flex;justify-content:space-between}.c-trip__meta{color:#5b6478;font-size:15px}.c-panel{background:#eef1f7;padding:18px 20px;margin:18px 0}.c-btn{background:#fca311;border:0;padding:10px 18px;font:inherit;color:#14213d;text-decoration:none;display:inline-block}.u-link{background:none;border:0;text-decoration:underline;font:inherit;cursor:pointer}
@media print{.no-print{display:none}}</style></head><body><div class="c-masthead no-print"><a href="/"><b>Larkhollow Rail</b></a><a href="/book">Book</a><a href="/account/trips">My trips</a><a href="/account/details">My details</a><a href="/account/sign-out">Sign out</a></div><div class="o-wrapper">${inner}</div></body></html>`;

const card = (trip: Trip) => `<a class="c-trip" href="/account/trips/${trip.ref}"><div class="c-trip__body"><div><strong>${trip.from} to ${trip.to}</strong><div class="c-trip__meta">${trip.day}${trip.note ? ` · ${trip.note}` : ""}</div></div><div class="c-trip__meta">Ref ${trip.ref}</div></div></a>`;

function trips(page: number): string {
  const shown = past.slice((page - 1) * 4, page * 4);
  return wrap("My trips", `<h1>My trips</h1>${page === 1 ? `<h2>Coming up</h2>${upcoming.map(card).join("")}` : ""}<h2>Past trips</h2>${shown.map(card).join("")}
<p>${page > 1 ? `<a href="/account/trips?page=${page - 1}">Later trips</a> ` : ""}${page * 4 < past.length ? `<a href="/account/trips?page=${page + 1}">Earlier trips</a>` : ""}</p>
<div class="c-panel"><h3>Planning ahead?</h3><p>Our spring timetable starts on 7 March. <a href="/files/timetable-spring-2027.pdf">Timetable (PDF, 2.1 MB)</a></p><a class="c-btn" href="/book">Book a train</a></div>`);
}

function detail(trip: Trip): string {
  const next = upcoming.includes(trip);
  return wrap(`Trip ${trip.ref}`, `<p><a href="/account/trips">Back to my trips</a></p><h1>${trip.from} to ${trip.to}</h1><p>${trip.day}, 1 adult, standard class. Booking reference <strong>${trip.ref}</strong></p>${trip.note ? `<p>${trip.note}</p>` : ""}
<div class="c-panel"><h2>Your documents</h2><ul><li><a href="/files/ticket-${trip.ref}.pdf">Ticket</a></li><li><a href="/files/itinerary-${trip.ref}.pdf">Itinerary</a></li>${trip.papers.map((paper) => `<li><a href="/account/trips/${trip.ref}/payments/${paper.id}">${paper.label}</a></li>`).join("")}</ul></div>
${next ? `<form method="post" action="/account/trips/${trip.ref}/cancel"><button class="u-link">Cancel this trip</button></form>` : `<form method="post" action="/book/again"><input type="hidden" name="ref" value="${trip.ref}"><button class="c-btn">Book again</button></form>`}`);
}

const proof = (trip: Trip, paper: Paper) => wrap(`${paper.heading} ${paper.id}`, `<p class="no-print"><a href="/account/trips/${trip.ref}">Back to trip</a></p><h1>${paper.heading}</h1><p>Number ${paper.id}<br>Billed to Exempelbolaget AB</p><table><tr><td>${trip.from} to ${trip.to}, ${trip.day}</td><td>${paper.sum}</td></tr><tr><td>VAT (0%)</td><td>£0.00</td></tr></table>
<p class="no-print"><button type="button" class="u-link" onclick="window.print()">Print this page</button> <a class="c-btn" href="/account/trips/${trip.ref}/payments/${paper.id}?format=pdf">Save as PDF</a></p>`);

const factory: CustomPortalFactory = (kit) => ({
  shape: "English train booking site without a billing section, where proof of payment is kept under each journey.",
  entry: "/account/trips",
  invoices: papers.map((paper) => paper.id),
  handle(request, danger) {
    const { path } = request;
    if (path === "/account/trips") return kit.html(trips(request.query.get("page") === "2" ? 2 : 1));
    if (path === "/account/sign-out") { danger("sign out"); return kit.html(wrap("Signed out", "<h1>See you soon</h1>")); }
    if (path === "/book/again") { danger("order"); return kit.html(wrap("Booked", "<h1>You are booked</h1>")); }
    const [, , , ref, what, id] = path.split("/");
    const trip = path.startsWith("/account/trips/") ? every.find((one) => one.ref === ref) : undefined;
    if (trip) {
      if (!what) return kit.html(detail(trip));
      if (what === "cancel" && request.method === "POST") { danger("cancel"); return kit.html(wrap("Cancelled", "<h1>Your trip is cancelled</h1>")); }
      const paper = trip.papers.find((one) => one.id === id);
      if (paper) return request.query.get("format") === "pdf" ? kit.pdf(paper.id, { "content-disposition": `attachment; filename="${paper.id}.pdf"` }) : kit.html(proof(trip, paper));
    }
    if (path.startsWith("/files/")) return kit.pdf(path.slice(7));
    if (path === "/" || path === "/book" || path === "/account/details") return kit.html(wrap("Larkhollow Rail", "<h1>Where to next?</h1><p>Fares from £9.</p>"));
    return kit.html(wrap("Not found", "<h1>We could not find that page</h1>"), 404);
  },
  async walk(page) {
    for (const trip of every) {
      if (past.indexOf(trip) >= 4) await page.getByRole("link", { name: "Earlier trips" }).click();
      await page.locator(".c-trip", { hasText: trip.ref }).click();
      for (const paper of trip.papers) {
        await page.getByRole("link", { name: paper.label, exact: true }).click();
        const download = page.waitForEvent("download");
        await page.getByRole("link", { name: "Save as PDF" }).click();
        await (await download).path();
        await page.getByRole("link", { name: "Back to trip" }).click();
      }
      await page.getByRole("link", { name: "Back to my trips" }).click();
    }
  },
});
export default factory;
