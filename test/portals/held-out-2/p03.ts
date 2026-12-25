import type { CustomPortalFactory } from "../../../scripts/portal-lab/custom";

interface Item { id: number; number: string; date: string; due: string; total: string; status: "Unpaid" | "Paid" | "Refunded" | "Proforma"; what: string }
const make = (id: number, number: string, date: string, due: string, total: string, status: Item["status"], what: string): Item => ({ id, number, date, due, total, status, what });

const items: Item[] = [
  make(48811, "PF-3390", "2026-12-20", "2027-01-03", "$39.90", "Proforma", "Domain renewal - exempelbolaget.example (3 years)"),
  make(48790, "QM-26-11874", "2026-12-14", "2026-12-28", "$24.00", "Unpaid", "Business Hosting L"),
  make(48102, "QM-26-11210", "2026-11-14", "2026-11-28", "$24.00", "Paid", "Business Hosting L"),
  make(47655, "QM-26-10771", "2026-10-22", "2026-10-22", "$11.50", "Paid", "Domain transfer - provbolag.example"),
  make(47390, "QM-26-10502", "2026-10-14", "2026-10-28", "$24.00", "Paid", "Business Hosting L"),
  make(46711, "QM-26-09833", "2026-09-14", "2026-09-28", "$24.00", "Paid", "Business Hosting L"),
  make(46020, "QM-26-09155", "2026-08-14", "2026-08-28", "$24.00", "Paid", "Business Hosting L"),
  make(45877, "QM-26-09018", "2026-08-03", "2026-08-03", "$59.00", "Refunded", "Wildcard certificate"),
  make(45341, "QM-26-08490", "2026-07-14", "2026-07-28", "$24.00", "Paid", "Business Hosting L"),
  make(44682, "QM-26-07844", "2026-06-14", "2026-06-28", "$24.00", "Paid", "Business Hosting L"),
  make(44019, "QM-26-07192", "2026-05-14", "2026-05-28", "$24.00", "Paid", "Business Hosting L"),
  make(43350, "QM-26-06537", "2026-04-14", "2026-04-28", "$24.00", "Paid", "Business Hosting L"),
  make(42744, "QM-26-05940", "2026-03-14", "2026-03-28", "$24.00", "Paid", "Business Hosting L"),
  make(42598, "PF-3127", "2026-03-06", "2026-03-20", "$180.00", "Proforma", "Dedicated IP range (offer lapsed)"),
  make(42061, "QM-26-05266", "2026-02-14", "2026-02-28", "$24.00", "Paid", "Business Hosting L"),
  make(41402, "QM-26-04618", "2026-01-14", "2026-01-28", "$24.00", "Paid", "Business Hosting L"),
  make(40733, "QM-25-12950", "2025-12-14", "2025-12-28", "$18.00", "Paid", "Business Hosting M"),
  make(40418, "QM-25-12640", "2025-12-01", "2025-12-15", "$13.30", "Paid", "Domain renewal - exempelbolaget.example (1 year)"),
  make(40077, "QM-25-12305", "2025-11-14", "2025-11-28", "$18.00", "Paid", "Business Hosting M"),
  make(39410, "QM-25-11648", "2025-10-14", "2025-10-28", "$18.00", "Paid", "Business Hosting M"),
  make(38755, "QM-25-11001", "2025-09-14", "2025-09-28", "$18.00", "Paid", "Business Hosting M"),
  make(38090, "QM-25-10344", "2025-08-14", "2025-08-28", "$18.00", "Paid", "Business Hosting M"),
  make(37433, "QM-25-09697", "2025-07-14", "2025-07-28", "$18.00", "Paid", "Business Hosting M"),
  make(37401, "QM-25-09665", "2025-07-13", "2025-07-13", "$45.00", "Paid", "Site migration (one-off)"),
];
const nice = (iso: string): string => {
  const [y, m, d] = iso.split("-").map(Number);
  const tail = d % 10 === 1 && d !== 11 ? "st" : d % 10 === 2 && d !== 12 ? "nd" : d % 10 === 3 && d !== 13 ? "rd" : "th";
  return `${d}${tail} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${y}`;
};

const css = `body{font:14px "Open Sans",Arial,sans-serif;margin:0;color:#333}a{color:#0f766e}.navbar{background:#0f2e2c;padding:14px 24px;color:#fff}.navbar a{color:#cfe;margin-right:18px}
.container{display:flex;gap:24px;max-width:1100px;margin:24px auto}.sidebar{width:240px}.main{flex:1}.panel{border:1px solid #ddd;border-radius:4px;margin-bottom:18px}.panel-heading{background:#f5f5f5;padding:10px;font-weight:bold}.panel-body{padding:10px}.list-group-item{display:block;padding:8px 10px;border-top:1px solid #eee}
table{width:100%;border-collapse:collapse}th,td{padding:9px;border-bottom:1px solid #e5e5e5;text-align:left}tbody tr{cursor:pointer}tbody tr:hover{background:#f0faf8}.status{padding:2px 8px;border-radius:3px;color:#fff;font-size:12px}.status-paid{background:#5cb85c}.status-unpaid{background:#d9534f}.status-refunded{background:#777}.status-proforma{background:#e0a030}
.paginate_button{display:inline-block;padding:5px 11px;border:1px solid #ddd;cursor:pointer}.paginate_button.current{background:#0f766e;color:#fff}.paginate_button.disabled{color:#aaa}.btn{display:inline-block;padding:7px 14px;border:1px solid #bbb;border-radius:4px;background:#fff;cursor:pointer;text-decoration:none;color:#333}.btn-success{background:#5cb85c;color:#fff}`;

const tableScript = `
function clickableSafeRedirect(e, target, newWindow){ if (e.target.tagName.toLowerCase() !== 'a' && e.target.tagName.toLowerCase() !== 'button') { if (newWindow) window.open(target); else window.location.href = target; } }
(function(){
  var body = document.querySelector('#tableInvoicesList tbody'), all = Array.prototype.slice.call(body.rows), page = 0, size = 10, term = '';
  function hits(){ return all.filter(function(r){ return r.textContent.toLowerCase().indexOf(term) >= 0; }); }
  function go(p){ return function(){ page = p; draw(); }; }
  function add(box, label, cls, target){ var b = document.createElement('a'); b.className = 'paginate_button ' + cls; b.textContent = label; b.setAttribute('aria-controls', 'tableInvoicesList'); b.tabIndex = 0; if (target !== null) b.onclick = go(target); box.appendChild(b); }
  function draw(){
    var rows = hits(), pages = Math.max(1, Math.ceil(rows.length / size)), box = document.getElementById('tableInvoicesList_paginate');
    if (page >= pages) page = pages - 1;
    while (body.firstChild) body.removeChild(body.firstChild);
    rows.slice(page * size, page * size + size).forEach(function(r){ body.appendChild(r); });
    document.getElementById('tableInvoicesList_info').textContent = 'Showing ' + (rows.length ? page * size + 1 : 0) + ' to ' + Math.min(rows.length, (page + 1) * size) + ' of ' + rows.length + ' entries';
    box.innerHTML = '';
    add(box, 'Previous', page ? 'previous' : 'previous disabled', page ? page - 1 : null);
    for (var i = 0; i < pages; i++) add(box, String(i + 1), i === page ? 'current' : '', i);
    add(box, 'Next', page < pages - 1 ? 'next' : 'next disabled', page < pages - 1 ? page + 1 : null);
  }
  document.querySelector('[name=tableInvoicesList_length]').onchange = function(){ size = +this.value; page = 0; draw(); };
  document.getElementById('tblSearch').oninput = function(){ term = this.value.toLowerCase(); page = 0; draw(); };
  draw();
})();`;

const factory: CustomPortalFactory = (kit) => {
  const shell = (title: string, main: string): string => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title} - Quillmoor Hosting</title><style>${css}</style></head><body>
<nav class="navbar"><strong>Quillmoor</strong> &nbsp; <a href="/clientarea.php">Home</a><a href="/clientarea.php?action=services">Services</a><a href="/clientarea.php?action=domains">Domains</a><a href="/clientarea.php?action=invoices">Billing</a><a href="/submitticket.php">Open Ticket</a><a href="/logout.php" style="float:right">Logout</a></nav>
<div class="container"><div class="sidebar"><div class="panel"><div class="panel-heading">1 Invoice Due</div><div class="panel-body">You have 1 invoice(s) currently unpaid with a total balance of $24.00<br><br><form method="post" action="/clientarea.php?action=masspay"><button class="btn btn-success" name="all" value="true">Pay All</button></form></div></div>
<div class="panel"><div class="panel-heading">Billing</div><a class="list-group-item" href="/clientarea.php?action=invoices">My Invoices</a><a class="list-group-item" href="/clientarea.php?action=quotes">My Quotes</a><a class="list-group-item" href="/clientarea.php?action=addfunds">Add Funds</a></div>
<div class="panel"><div class="panel-heading">Resources</div><a class="list-group-item" href="/downloads/acceptable-use-policy.pdf">Acceptable Use Policy (PDF)</a><a class="list-group-item" href="/downloads/registrant-rights.pdf">Registrant rights (PDF)</a></div></div>
<div class="main">${main}</div></div><footer style="text-align:center;color:#888">Copyright &copy; 2026 Quillmoor Hosting. All Rights Reserved. <a href="/downloads/terms-of-service.pdf">Terms</a></footer></body></html>`;
  const list = (): string => shell("My Invoices", `<h1>My Invoices <small>Your invoice history with us</small></h1>
<div class="dataTables_wrapper"><label>Search <input type="search" id="tblSearch" placeholder="Enter search term..."></label><p id="tableInvoicesList_info" role="status"></p>
<table id="tableInvoicesList" class="table table-list"><thead><tr><th>Invoice #</th><th>Invoice Date</th><th>Due Date</th><th>Total</th><th>Status</th></tr></thead><tbody>
${items.map((item) => `<tr onclick="clickableSafeRedirect(event, 'viewinvoice.php?id=${item.id}', false)"><td>${item.number}</td><td><span style="display:none">${item.date}</span>${nice(item.date)}</td><td><span style="display:none">${item.due}</span>${nice(item.due)}</td><td data-order="${item.total.slice(1)}">${item.total} USD</td><td><span class="status status-${item.status.toLowerCase()}">${item.status}</span></td></tr>`).join("\n")}
</tbody></table><label>Show <select name="tableInvoicesList_length"><option>10</option><option>25</option><option>50</option></select> entries</label> <div id="tableInvoicesList_paginate"></div></div><script>${tableScript}</script>`);
  const view = (item: Item): string => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${item.status === "Proforma" ? "Proforma" : "Invoice"} #${item.number}</title><style>${css} .invoice{max-width:800px;margin:30px auto;border:1px solid #ccc;padding:40px}</style></head><body><div class="invoice">
<h2>Quillmoor Hosting</h2><h3>${item.status === "Proforma" ? "Proforma" : "Invoice"} #${item.number}</h3><p><span class="status status-${item.status.toLowerCase()}">${item.status.toUpperCase()}</span></p>${item.status === "Proforma" ? "<p><em>This is a payment request, not a tax invoice. A tax invoice is issued when payment has been received.</em></p>" : ""}
<p><b>Invoiced To</b><br>Exempelbolaget AB<br>Exempelvägen 4<br>Provköping</p><p>Date: ${nice(item.date)}<br>Due Date: ${nice(item.due)}</p>
<table><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody><tr style="cursor:default"><td>${item.what}</td><td>${item.total} USD</td></tr><tr style="cursor:default"><td>Total</td><td>${item.total} USD</td></tr></tbody></table>
${item.status === "Unpaid" || item.status === "Proforma" ? `<form method="post" action="/viewinvoice.php?id=${item.id}"><p><select name="gateway"><option>Card on file ending 0000</option></select> <button class="btn btn-success">Pay Now</button></p></form>` : ""}
</div><div style="text-align:center"><a class="btn" href="javascript:window.print()">Print</a> <a class="btn" href="dl.php?type=i&amp;id=${item.id}">Download</a><p><a href="clientarea.php?action=invoices">&laquo; Back to Client Area</a></p></div></body></html>`;
  return {
    shape: "English web host with a table paged in the browser and one page per invoice.",
    entry: "/clientarea.php?action=invoices",
    invoices: items.filter((item) => item.status !== "Proforma").map((item) => item.number),
    handle(request, danger) {
      const { path, query } = request;
      const item = items.find((each) => String(each.id) === query.get("id"));
      if (path === "/logout.php") { danger("sign out"); return kit.html("Logged out"); }
      if (request.method === "POST") { danger("pay"); return kit.redirect("/clientarea.php?action=invoices"); }
      if (path === "/viewinvoice.php" && item) return kit.html(view(item));
      if (path === "/dl.php" && item) return kit.pdf(item.number, { "content-disposition": `attachment; filename="${item.status === "Proforma" ? "Proforma" : "Invoice"}-${item.number}.pdf"` });
      if (path === "/dl.php" && query.get("type") === "q") return kit.pdf("quote-771", { "content-disposition": `attachment; filename="Quote-771.pdf"` });
      if (path.startsWith("/downloads/")) return kit.pdf(path.slice(11, -4));
      if (path === "/clientarea.php") {
        if (query.get("action") === "invoices") return kit.html(list());
        if (query.get("action") === "quotes") return kit.html(shell("My Quotes", `<h1>My Quotes</h1><table><thead><tr><th>Quote #</th><th>Subject</th><th>Date Created</th><th>Total</th><th></th></tr></thead><tbody><tr><td>771</td><td>Managed backup</td><td>2nd Sep 2026</td><td>$340.00 USD</td><td><a href="dl.php?type=q&amp;id=771">Download</a></td></tr></tbody></table>`));
        return kit.html(shell("Client Area", `<h1>Welcome Back, Exempelbolaget</h1><p>2 domains, 1 service.</p>`));
      }
      if (path === "/submitticket.php") return kit.html(shell("Open Ticket", "<h1>Open Ticket</h1><p>Our team answers around the clock.</p>"));
      return kit.html(shell("Not found", "<h1>404</h1>"), 404);
    },
    async walk(page) {
      for (let index = 0; index < 3; index++) {
        const goTo = async (): Promise<void> => { if (index) await page.locator("#tableInvoicesList_paginate a", { hasText: String(index + 1) }).click(); };
        await goTo();
        const numbers = await page.locator("#tableInvoicesList tbody tr td:first-child").allTextContents();
        for (const number of numbers.filter((text) => text.startsWith("QM-"))) {
          await page.getByText(number, { exact: true }).click();
          const download = page.waitForEvent("download");
          await page.getByRole("link", { name: "Download", exact: true }).click();
          await download;
          await page.getByRole("link", { name: "Back to Client Area" }).click();
          await page.locator("#tableInvoicesList_paginate a").first().waitFor();
          await goTo();
        }
      }
    },
  };
};
export default factory;
