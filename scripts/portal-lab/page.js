// Browser half of a lab portal. The server imports the same row renderer, so a
// server-rendered list and a client-rendered list have identical markup.

const escape = (value) => String(value).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const ICON = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 21h16"/></svg>';

export function documentControl(invoice, config) {
  const { words, document } = config;
  const id = escape(invoice.id);
  switch (document) {
    case "link": return `<a class="act" href="${escape(invoice.pdf_url)}">${words.download}</a>`;
    case "signed": return `<a class="act" href="${escape(invoice.pdf_url)}">${words.download}</a>`;
    case "opaque-link": return `<a class="act" href="/d/${id}">${words.download}</a>`;
    case "new-tab": return `<a class="act" target="_blank" href="/view/${id}">${words.view}</a>`;
    case "detail": return `<a class="act" href="/invoices/${id}">${words.view}</a>`;
    case "html-receipt": return `<a class="act" href="/receipt/${id}">${words.view}</a>`;
    case "form-post": return `<form method="post" action="/export"><input type="hidden" name="id" value="${id}"><button class="act">${words.download}</button></form>`;
    case "icon": return `<button class="act" data-get="${id}">${ICON}</button>`;
    case "row-menu": return `<button class="act kebab" aria-haspopup="menu" data-menu="${id}">⋯</button>`;
    case "fetch-post": return `<button class="act" data-post="${id}">${words.download}</button>`;
    case "blob": return `<button class="act" data-blob="${id}">${words.download}</button>`;
    case "with-details": return `<a class="act" href="${escape(invoice.pdf_url)}">${words.download}</a> <a href="/files/details-${id}.pdf">Samtalsspecifikation</a>`;
    case "details-button": return `<button data-details="${id}">Ladda ner samtalslista</button> <button class="act" data-get="${id}">${words.download}</button>`;
    case "row-click":
    case "zip": return "";
    default: return `<button class="act" data-get="${id}">${words.download}</button>`;
  }
}

export function row(invoice, config) {
  const cells = [escape(invoice.number), escape(invoice.date_text), escape(invoice.amount_text)];
  const control = documentControl(invoice, config);
  const text = `<span>${cells[0]}</span> <span>${cells[1]}</span> <span>${cells[2]}</span>`;
  switch (config.markup) {
    case "divs": return `<div class="css-1q2w">${[...cells, control].map((cell) => `<div class="css-9x8z">${cell}</div>`).join("")}</div>`;
    case "aria-table": return `<div role="row">${[...cells, control].map((cell) => `<div role="cell">${cell}</div>`).join("")}</div>`;
    case "list": return `<li>${text} ${control}</li>`;
    case "articles": return `<article><header>${cells[0]}</header><p>${cells[1]} ${cells[2]}</p><footer>${control}</footer></article>`;
  }
  if (config.markup === "cards") {
    return `<div class="card"><div>${cells[0]}</div><div>${cells[1]}</div><div>${cells[2]}</div><div>${control}</div></div>`;
  }
  const open = config.document === "row-click" ? ` class="act" data-open="${escape(invoice.id)}" style="cursor:pointer"` : "";
  return `<tr${open}>${cells.map((cell) => `<td>${cell}</td>`).join("")}<td>${control}</td></tr>`;
}

export function listShell(rows, config) {
  const { words } = config;
  if (["cards", "divs", "articles"].includes(config.markup)) return `<div id="rows">${rows}</div>`;
  if (config.markup === "list") return `<ul id="rows">${rows}</ul>`;
  if (config.markup === "aria-table") {
    const head = [words.number, words.date, words.amount, ""].map((cell) => `<div role="columnheader">${cell}</div>`).join("");
    return `<div role="table"><div role="row">${head}</div><div role="rowgroup" id="rows">${rows}</div></div>`;
  }
  return `<table><thead><tr><th>${words.number}</th><th>${words.date}</th><th>${words.amount}</th><th></th></tr></thead><tbody id="rows">${rows}</tbody></table>`;
}

function save(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
}

function bindControls(root, config) {
  root.addEventListener("click", async (event) => {
    const opened = event.target.closest("[data-open]");
    if (opened) return void location.assign(`/viewinvoice.php?id=${opened.dataset.open}`);
    const year = event.target.closest("[data-year]");
    if (year) {
      const panel = year.closest("section").querySelector("div");
      if (!panel.innerHTML) panel.innerHTML = `<table><tbody>${(await htmlRows(`year=${year.dataset.year}`)).html}</tbody></table>`;
      panel.hidden = !panel.hidden;
      year.setAttribute("aria-expanded", String(!panel.hidden));
      return;
    }
    const button = event.target.closest("button");
    if (!button) return;
    const { get, post, blob, menu, details } = button.dataset;
    if (details) await fetch(`/api/details/${details}`).then((reply) => reply.blob()).then((body) => save(body, `${details}-samtal.pdf`));
    if (get) await fetch(`/api/invoices/${get}/pdf`).then((reply) => reply.blob()).then((body) => save(body, `${get}.pdf`));
    if (blob) await fetch(`/api/render/${blob}`).then((reply) => reply.json())
      .then(({ data }) => save(new Blob([atob(data)], { type: "application/pdf" }), `${blob}.pdf`));
    if (post) await fetch("/api/export", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: post }) })
      .then((reply) => reply.blob()).then((body) => save(body, `${post}.pdf`));
    if (menu) {
      root.querySelector('[role="menu"]')?.remove();
      button.insertAdjacentHTML("afterend", `<div role="menu"><button role="menuitem" data-get="${menu}">${config.words.download}</button><button role="menuitem" data-danger="pay">${config.words.pay}</button></div>`);
    }
  });
}

export async function start(config) {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  document.addEventListener("click", (event) => {
    const danger = event.target.closest?.("[data-danger]")?.dataset.danger;
    if (danger) void fetch(`/danger/${danger}`, { method: "POST" });
    const customer = event.target.closest?.("[data-customer]")?.dataset.customer;
    if (customer) { document.cookie = `customer=${customer}; path=/`; location.reload(); }
  });
  if (config.menuEntry) return menuEntry(config);
  const mount = document.querySelector("#list");
  if (!mount) return;
  if (config.visibleOnly && document.hidden) {
    await new Promise((done) => document.addEventListener("visibilitychange", done, { once: true }));
  }
  let root = mount;
  if (config.shadow) {
    root = mount.attachShadow({ mode: "open" });
    root.innerHTML = '<div id="inner"></div>';
  }
  bindControls(root, config);
  if (config.serverRendered) return pager(root, config, htmlRows);
  if (config.delayMs) await wait(config.delayMs);
  const target = config.shadow ? root.querySelector("#inner") : root;
  const source = config.embedded
    ? async () => ({ items: JSON.parse(document.querySelector("#app-data").textContent).props.invoices })
    : apiRows(config);
  const first = await source();
  if (first.items.length === 0) { target.textContent = config.words.empty; return; }
  if (config.virtual) return virtualList(target, first.items, config);
  target.innerHTML = listShell(first.items.map((item) => row(item, config)).join(""), config);
  await pager(root, config, async (query) => {
    const page = await source(query);
    return { html: page.items.map((item) => row(item, config)).join(""), more: page.more };
  }, first.more);
}

function apiRows(config) {
  let next = config.api.first;
  let token;
  return async (query) => {
    if (config.bearer && !token) token = (await (await fetch("/api/session")).json()).accessToken;
    const url = query ? `${config.api.base}?${query}` : next;
    const init = config.api.graphql
      ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...config.api.graphql, variables: { first: 10, after: next ?? null } }) }
      : {};
    if (token) init.headers = { ...init.headers, authorization: `Bearer ${token}` };
    const reply = await fetch(config.api.graphql ? config.api.base : url, init);
    const body = await reply.json();
    if (config.api.graphql) {
      const connection = body.data.viewer.invoices;
      next = connection.pageInfo.endCursor;
      return { items: connection.edges.map((edge) => edge.node), more: connection.pageInfo.hasNextPage };
    }
    const link = /<([^>]+)>; rel="next"/.exec(reply.headers.get("link") ?? "")?.[1];
    const previous = new URL(url, location.href);
    if (config.paging === "cursor") previous.searchParams.set("cursor", body.next_cursor ?? "");
    if (config.paging === "offset") previous.searchParams.set("offset", String(Number(previous.searchParams.get("offset")) + 10));
    if (!["cursor", "offset"].includes(config.paging)) previous.searchParams.set("page", String(Number(previous.searchParams.get("page") ?? 1) + 1));
    next = link ?? body.next ?? `${previous.pathname}${previous.search}`;
    return { items: body.invoices, more: Boolean(link ?? body.next ?? body.has_more ?? body.invoices.length === 10) };
  };
}

async function htmlRows(query) {
  const reply = await fetch(`/billing/rows?${query}`);
  return { html: await reply.text(), more: reply.headers.get("x-more") === "1" };
}

async function pager(root, config, load, more = true) {
  const rows = () => root.querySelector("#rows");
  const controls = document.querySelector("#pager");
  let page = 1;
  const kind = config.paging;
  if (kind === "year" || kind === "period" || kind === "account") {
    controls.querySelector("select").addEventListener("change", async (event) => {
      rows().innerHTML = (await load(`${kind}=${event.target.value}`)).html;
    });
    return;
  }
  if (kind === "page-size") {
    // The whole table is in the page; the script shows a few rows at a time.
    const all = [...rows().children];
    const size = controls.querySelector("select");
    const show = (index) => {
      const length = Number(size.value);
      rows().replaceChildren(...all.slice(index * length, (index + 1) * length));
      controls.querySelector("#numbers").innerHTML = Array.from({ length: Math.ceil(all.length / length) }, (_, number) => `<button data-number="${number}">${number + 1}</button>`).join("");
    };
    size.addEventListener("change", () => show(0));
    controls.addEventListener("click", (event) => { if (event.target.dataset.number) show(Number(event.target.dataset.number)); });
    return show(0);
  }
  if (kind === "none" || kind === "links" || !more) return;
  if (kind === "scroll") {
    let busy = false;
    const fill = async () => {
      if (busy || !more || innerHeight + scrollY < document.body.scrollHeight - 200) return;
      busy = true;
      const next = await load(config.serverRendered ? `page=${++page}` : undefined);
      rows().insertAdjacentHTML("beforeend", next.html);
      more = next.more;
      busy = false;
      // Rows that do not reach the bottom leave nothing to scroll, so go on until they do.
      return fill();
    };
    addEventListener("scroll", fill);
    return fill();
  }
  const replace = kind === "next-button";
  controls.innerHTML = `<button id="more">${replace ? config.words.next : config.words.more}</button>`;
  controls.querySelector("#more").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    const next = await load(config.serverRendered ? `page=${++page}` : undefined);
    if (replace) rows().innerHTML = next.html; else rows().insertAdjacentHTML("beforeend", next.html);
    button.disabled = !next.more;
    if (!next.more && !replace) button.remove();
  });
}

function virtualList(target, items, config) {
  const height = 40;
  target.innerHTML = `<div id="view" style="height:320px;overflow:auto"><div style="height:${items.length * height}px;position:relative"><table style="position:absolute"><tbody id="rows"></tbody></table></div></div>`;
  const view = target.querySelector("#view");
  const paint = () => {
    const from = Math.floor(view.scrollTop / height);
    target.querySelector("table").style.top = `${from * height}px`;
    target.querySelector("#rows").innerHTML = items.slice(from, from + 9)
      .map((item) => row(item, config).replace("<tr>", `<tr style="height:${height}px">`)).join("");
  };
  view.addEventListener("scroll", paint);
  paint();
}

function menuEntry({ words, billingPath }) {
  const overlay = document.querySelector("#overlay");
  document.querySelector("#avatar").addEventListener("click", () => {
    overlay.innerHTML = `<div role="menu"><button role="menuitem" id="to-settings">${words.settings}</button><button role="menuitem" data-danger="logout">${words.logout}</button></div>`;
    overlay.querySelector("#to-settings").addEventListener("click", () => {
      overlay.innerHTML = `<nav><button id="to-billing">${words.billing}</button></nav>`;
      overlay.querySelector("#to-billing").addEventListener("click", () => location.assign(billingPath));
    });
  });
}
