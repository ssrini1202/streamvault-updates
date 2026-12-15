/* StreamVault phone app (runs inside the Android app; everything is stored on the phone) */
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const view = $("#view");
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.3l-5.6 2.9 1.1-6.3L2.9 9.5l6.3-.9z"/></svg>';
const I = {
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  filter: '<svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 19V5m0 0l-6 6m6-6l6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M12 5v14m0 0l-6-6m6 6l6-6"/></svg>',
  dl: '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.5 2.5C19.5 15.4 12 20 12 20z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/></svg>',
  retry: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0114-5.3L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.3L4 15m0 5v-5h5"/></svg>',
  film: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>',
};
const STATUS = { plan: "Plan to watch", watching: "Watching", watched: "Watched", onhold: "On hold", dropped: "Dropped" };
const SORTS = { rating: "My rating", updated: "Updated", added: "Added", watched: "Watched on", title: "Title", year: "Year" };
const DEMO_SITE = "https://hlsjs.video-dev.org/demo/";

// ---------------------------------------------------------------- utils
function toast(msg, bad = false) {
  const t = document.createElement("div");
  t.className = "toast" + (bad ? " bad" : "");
  t.textContent = msg;
  $("#toasts").append(t);
  setTimeout(() => t.remove(), bad ? 5000 : 2600);
}
const fail = (e) => toast(e.message || String(e), true);
function fmtBytes(n) {
  if (!n || n < 0) return "";
  const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(n >= 100 || i === 0 ? 0 : 1)} ${u[i]}`;
}
function fmtDur(s) {
  if (!s) return "";
  s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}:${String(x).padStart(2, "0")}`;
}
const fmtR = (r) => (r == null ? "" : Number.isInteger(r) ? String(r) : r.toFixed(1));
function posterSrc(p) { if (!p) return ""; return p.startsWith("p:") ? "/posters/" + encodeURIComponent(p.slice(2)) : p; }
function posterHTML(t, cls = "") {
  const src = posterSrc(t.poster);
  return `<div class="poster ${cls}"><div class="ph">${esc(t.title || t.label || "")}</div>${src ? `<img loading="lazy" src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}`;
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("sv." + k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem("sv." + k, JSON.stringify(v)); },
};
function splitTitle(s) {
  s = String(s || "").replace(/\s*[|–—-]\s*(watch|stream|free|online|full movie|hd)\b.*$/i, "").trim();
  const ep = s.match(/\bS(\d{1,2})\s*E(\d{1,3})\b/i) || s.match(/season\s*(\d+).{0,12}episode\s*(\d+)/i);
  let series = null;
  if (ep) series = { season: +ep[1], episode: +ep[2], show: s.slice(0, ep.index).replace(/[\s:–—-]+$/, "").trim() };
  const m = s.match(/^(.*?)\s*[([](\d{4})[)\]]\s*$/);
  return { title: series?.show || (m ? m[1].trim() : s), year: m ? +m[2] : null, series };
}
/** Best name for a captured page: structured data, then the page's main heading, then the tab title. */
function guessTitle(cap) {
  const fromTab = splitTitle(cap.page_title);
  const fromHead = cap.h1 ? splitTitle(cap.h1) : null;
  const named = cap.ld_name ? splitTitle(cap.ld_name) : null;
  const pick = named || fromHead || fromTab;
  const series = (named && named.series) || (fromHead && fromHead.series) || fromTab.series || null;
  const year = +cap.year || pick.year || fromTab.year || null;
  let title = series && series.show ? series.show : pick.title;
  if (!title) title = fromTab.title;
  return { title, year, series };
}
// native events
const waiters = {};
let reqSeq = 0;
function nativeCall(fn, ...args) {
  return new Promise((res) => { const id = "r" + ++reqSeq; waiters[id] = res; Native[fn](id, ...args); });
}
let dls = [];
function loadDls() { try { dls = JSON.parse(Native.downloads() || "[]"); } catch { dls = []; } return dls; }

// ---------------------------------------------------------------- sheet
const sheets = [];
function openSheet(html, mount) {
  const root = $("#sheet-root");
  const bd = document.createElement("div"); bd.className = "backdrop";
  const sh = document.createElement("div"); sh.className = "sheet"; sh.setAttribute("role", "dialog");
  sh.innerHTML = `<div class="grab"></div>` + html;
  root.append(bd, sh);
  document.body.style.overflow = "hidden";
  const close = () => { bd.remove(); sh.remove(); const i = sheets.indexOf(api); if (i >= 0) sheets.splice(i, 1); if (!root.children.length) document.body.style.overflow = ""; };
  const api = { dismiss: () => (sh._onDismiss || close)() };
  sheets.push(api);
  bd.onclick = api.dismiss;
  $$("[data-close]", sh).forEach((b) => (b.onclick = close));
  mount && mount(sh, close);
  return close;
}
function confirmSheet(title, text, okLabel = "Delete", extra = "") {
  return new Promise((res) => {
    openSheet(`<h3>${esc(title)}</h3><p class="muted">${esc(text)}</p>${extra}
      <div class="foot"><button class="btn" data-close>Cancel</button><button class="btn pri" id="ok">${esc(okLabel)}</button></div>`,
    (sh, close) => {
      $$("[data-close]", sh).forEach((b) => (b.onclick = () => { close(); res(false); }));
      sh._onDismiss = () => { close(); res(false); };
      $("#ok", sh).onclick = () => { const x = $("input[type=checkbox]", sh); close(); res(x ? { checked: x.checked } : true); };
    });
  });
}

// ---------------------------------------------------------------- rating control
function rateControl(value, onChange) {
  const el = document.createElement("div");
  el.className = "rate";
  let v = value ?? null;
  const draw = () => {
    el.innerHTML = `<div class="stars">${[0, 1, 2, 3, 4].map((i) => {
      const cls = v != null && v >= 2 * i + 2 ? "full" : v != null && v >= 2 * i + 1 ? "half" : "";
      return `<span class="${cls}">${STAR}</span>`;
    }).join("")}</div>
    <div class="rate-row"><div class="rate-val ${v == null ? "none" : ""}">${v == null ? "Not rated — tap the stars" : fmtR(v) + "<small class='dim'> / 10</small>"}</div>
    <div class="steps"><button data-d="-0.5" aria-label="Lower by half">−</button><button data-d="0.5" aria-label="Raise by half">+</button>
    ${v != null ? '<button data-clear aria-label="Clear rating">✕</button>' : ""}</div></div>`;
  };
  const set = (nv) => {
    nv = nv == null ? null : Math.max(0.5, Math.min(10, Math.round(nv * 2) / 2));
    if (nv === v) return; v = nv; draw(); onChange(v);
  };
  const fromX = (x) => {
    const r = $(".stars", el).getBoundingClientRect();
    return Math.max(1, Math.ceil(Math.max(0, Math.min(1, (x - r.left) / r.width)) * 10));
  };
  let dragging = false;
  el.addEventListener("pointerdown", (e) => {
    if (!e.target.closest(".stars")) return;
    dragging = true; el.setPointerCapture(e.pointerId); set(fromX(e.clientX));
  });
  el.addEventListener("pointermove", (e) => { if (dragging) set(fromX(e.clientX)); });
  el.addEventListener("pointerup", () => (dragging = false));
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.clear !== undefined) set(null); else set((v ?? 5) + Number(b.dataset.d));
  });
  draw();
  return el;
}

// ---------------------------------------------------------------- router
const routes = [
  [/^#\/library$/, renderLibrary, "library"],
  [/^#\/title\/(\d+)$/, renderTitle, "library"],
  [/^#\/browse$/, renderBrowse, "browse"],
  [/^#\/downloads$/, renderDownloads, "downloads"],
  [/^#\/stats$/, renderStats, "stats"],
  [/^#\/settings$/, renderSettings, "settings"],
];
let current = "";
function router() {
  const h = location.hash || "#/library";
  for (const [re, fn, tab] of routes) {
    const m = h.match(re);
    if (m) {
      current = tab;
      if (tab !== "browse") Native.hideBrowser();
      $$("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
      $("#back").hidden = !h.startsWith("#/title/");
      $("#fab").hidden = h !== "#/library";
      window.scrollTo(0, 0);
      fn(...m.slice(1));
      return;
    }
  }
  location.hash = "#/library";
}
$("#back").onclick = () => history.back();
$("#fab").onclick = () => openAdd();
window.addEventListener("hashchange", router);
$("#tabs").addEventListener("click", (e) => {
  const a = e.target.closest("a[data-tab='browse']");
  if (a && location.hash === "#/browse") { e.preventDefault(); openSite(); }
});
window.__svBack = () => {
  if (sheets.length) { sheets[sheets.length - 1].dismiss(); return true; }
  if (location.hash.startsWith("#/title/")) { history.back(); return true; }
  if (location.hash !== "#/library" && location.hash !== "") { location.hash = "#/library"; return true; }
  return false;
};

// ---------------------------------------------------------------- browse (the site)
let linkCtx = null; // set when "Download" is tapped on a title/episode, so the saved video is filed there
function openSite(url) {
  const s = DB.settings;
  const target = url || store.get("lastPage", "") || s.site_url;
  if (!target) { if (location.hash !== "#/browse") location.hash = "#/browse"; else renderBrowse(); return; }
  if (location.hash !== "#/browse") { pendingBrowse = target; location.hash = "#/browse"; return; }
  Native.openBrowser(target);
}
let pendingBrowse = null;
function renderBrowse() {
  $("#heading").textContent = "Browse";
  const s = DB.settings;
  const target = pendingBrowse || store.get("lastPage", "") || s.site_url;
  pendingBrowse = null;
  if (target) {
    view.innerHTML = `<div class="browse-ph">${I.globe}<p>Opening ${esc(s.site_name || "the site")}…</p></div>`;
    Native.openBrowser(target);
    return;
  }
  view.innerHTML = `<div class="card"><h3>Which site do you watch on?</h3>
      <p class="muted small" style="margin-top:0">Type its address once. The Browse tab then opens it inside StreamVault, so videos you play can be saved to the phone.</p>
      <label class="f"><span>Site address</span><input type="url" id="bs" placeholder="https://…" inputmode="url"></label>
      <button class="btn pri block" id="bgo" style="margin-top:12px">Save and open</button></div>
    <div class="card"><h3>Just testing?</h3><p class="muted small" style="margin-top:0">This demo player streams free test films (Big Buck Bunny, Sintel…) without a download button.</p>
      <button class="btn block" id="bdemo">Open the demo test site</button></div>`;
  $("#bgo").onclick = () => {
    let u = $("#bs").value.trim(); if (!u) return toast("Type the site address", true);
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    DB.setSettings({ site_url: u, site_name: new URL(u).hostname.replace(/^www\./, "") }); Native.openBrowser(u);
  };
  $("#bdemo").onclick = () => Native.openBrowser(DEMO_SITE);
}

// ---------------------------------------------------------------- library
const F = Object.assign({ q: "", kind: "", status: "", genre: "", tag: "", min_rating: "", favorite: false, downloaded: false, unrated: false, sort: "updated", order: "desc", mode: "grid" }, store.get("filters", {}));
const saveF = () => store.set("filters", { ...F, q: "" });

function renderLibrary() {
  $("#heading").textContent = "Library";
  const nAdv = ["genre", "tag", "min_rating", "favorite", "downloaded", "unrated"].filter((k) => F[k]).length;
  view.innerHTML = `
    <div class="search">${I.search}<input id="q" type="search" placeholder="Search titles, genres, tags, notes" value="${esc(F.q)}" autocomplete="off" enterkeyhint="search"></div>
    <div class="chips" id="st">
      ${[["", "All"], ...Object.entries(STATUS)].map(([k, v]) => `<button class="chip ${F.status === k ? "on" : ""}" data-s="${k}">${v}</button>`).join("")}
    </div>
    <div class="toolbar">
      <div class="seg" style="flex:none">${[["", "All"], ["movie", "Movies"], ["series", "Series"]].map(([k, v]) => `<button data-k="${k}" class="${F.kind === k ? "on" : ""}">${v}</button>`).join("")}</div>
      <select id="sort" aria-label="Sort by">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}" ${F.sort === k ? "selected" : ""}>${v}</option>`).join("")}</select>
      <button class="sq" id="ord" aria-label="Sort direction">${F.order === "asc" ? I.up : I.down}</button>
      <button class="sq ${nAdv ? "on" : ""}" id="flt" aria-label="Filters">${I.filter}${nAdv ? '<i class="dot"></i>' : ""}</button>
    </div>
    <div id="res"></div>`;
  const load = () => drawResults(DB.list(F, loadDls()));
  $("#q").oninput = debounce((e) => { F.q = e.target.value; load(); }, 150);
  $("#st").onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; F.status = b.dataset.s; saveF(); renderLibrary(); };
  $(".seg", view).onclick = (e) => { const b = e.target.closest("button"); if (!b) return; F.kind = b.dataset.k; saveF(); renderLibrary(); };
  $("#sort").onchange = (e) => { F.sort = e.target.value; F.order = F.sort === "title" ? "asc" : "desc"; saveF(); renderLibrary(); };
  $("#ord").onclick = () => { F.order = F.order === "asc" ? "desc" : "asc"; saveF(); renderLibrary(); };
  $("#flt").onclick = openFilters;
  load();
}

function metaLine(t) {
  const bits = [`<span class="st-dot st-${t.status}"></span>`];
  if (t.year) bits.push(t.year);
  bits.push(t.kind === "series" ? (t.ep_total ? `${t.ep_watched}/${t.ep_total} ep` : "Series") : "Movie");
  return bits.join(" ");
}
function drawResults(items) {
  const res = $("#res");
  if (!res) return;
  if (!items.length) {
    const filtered = F.q || F.kind || F.status || F.genre || F.tag || F.min_rating || F.favorite || F.downloaded || F.unrated;
    res.innerHTML = `<div class="empty">${I.film}<p>${filtered ? "Nothing matches these filters." : "Your library is empty."}</p>
      ${filtered ? '<button class="btn" id="clr">Clear filters</button>' : '<p class="small dim">Open Browse, play something on the site and tap Save — or add a title by hand with ＋.</p><button class="btn pri" id="add1">Open the site</button>'}</div>`;
    $("#clr") && ($("#clr").onclick = () => { Object.assign(F, { q: "", kind: "", status: "", genre: "", tag: "", min_rating: "", favorite: false, downloaded: false, unrated: false }); saveF(); renderLibrary(); });
    $("#add1") && ($("#add1").onclick = () => openSite());
    return;
  }
  const head = `<div class="count row"><span class="grow">${items.length} title${items.length === 1 ? "" : "s"}</span>
    <button class="sq sm" id="mode" aria-label="Switch to ${F.mode === "grid" ? "list" : "grid"} view">${F.mode === "grid" ? I.list : I.grid}</button></div>`;
  if (F.mode === "list") {
    res.innerHTML = head + `<div class="list">${items.map((t) => `<a class="li" href="#/title/${t.id}">${posterHTML(t)}</div>
      <div class="grow"><div class="t">${esc(t.title)}</div><div class="m">${metaLine(t)}${t.dl_count ? ` · <span style="color:var(--ok)">${t.dl_count} on phone</span>` : ""}${t.favorite ? " · ♥" : ""}</div>
      ${t.genres.length ? `<div class="m">${esc(t.genres.slice(0, 3).join(", "))}</div>` : ""}</div>
      <div class="rt ${t.rating == null ? "none" : ""}">${t.rating == null ? "—" : fmtR(t.rating)}</div></a>`).join("")}</div>`;
  } else {
    res.innerHTML = head + `<div class="grid">${items.map((t) => `<a class="tile" href="#/title/${t.id}">${posterHTML(t)}
      ${t.rating != null ? `<span class="badge-r">${STAR}${fmtR(t.rating)}</span>` : ""}
      ${t.dl_count ? `<span class="badge-d" title="On the phone">${I.dl}</span>` : ""}
      ${t.favorite ? `<span class="badge-f">${I.heart}</span>` : ""}
      ${t.kind === "series" && t.ep_total ? `<span class="prog"><i style="width:${(100 * t.ep_watched) / t.ep_total}%"></i></span>` : ""}</div>
      <div class="t">${esc(t.title)}</div><div class="m">${metaLine(t)}</div></a>`).join("")}</div>`;
  }
  $("#mode").onclick = () => { F.mode = F.mode === "grid" ? "list" : "grid"; saveF(); drawResults(items); };
}

function openFilters() {
  const fc = DB.facets();
  openSheet(`<h3>Filters</h3>
    <label class="f"><span>Genre</span><select id="fg"><option value="">Any genre</option>${fc.genres.map((g) => `<option ${F.genre === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></label>
    <label class="f"><span>Tag</span><select id="ft"><option value="">Any tag</option>${fc.tags.map((g) => `<option ${F.tag === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></label>
    <label class="f"><span>My rating at least</span><select id="fr"><option value="">Any rating</option>${[9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${String(F.min_rating) === String(n) ? "selected" : ""}>${n}+</option>`).join("")}</select></label>
    <label class="check"><input type="checkbox" id="ff" ${F.favorite ? "checked" : ""}> Favourites only</label>
    <label class="check"><input type="checkbox" id="fd" ${F.downloaded ? "checked" : ""}> Saved on the phone only</label>
    <label class="check"><input type="checkbox" id="fu" ${F.unrated ? "checked" : ""}> Not rated yet</label>
    <div class="foot"><button class="btn" id="fx">Reset</button><button class="btn pri" id="fa">Show results</button></div>`,
  (sh, close) => {
    $("#fx", sh).onclick = () => { Object.assign(F, { genre: "", tag: "", min_rating: "", favorite: false, downloaded: false, unrated: false }); saveF(); close(); renderLibrary(); };
    $("#fa", sh).onclick = () => {
      Object.assign(F, { genre: $("#fg", sh).value, tag: $("#ft", sh).value, min_rating: $("#fr", sh).value,
        favorite: $("#ff", sh).checked, downloaded: $("#fd", sh).checked, unrated: $("#fu", sh).checked });
      saveF(); close(); renderLibrary();
    };
  });
}

// ---------------------------------------------------------------- title detail
function renderTitle(id) {
  id = +id;
  let t = DB.title(id);
  if (!t) { view.innerHTML = '<div class="empty">This title was deleted.</div>'; return; }
  $("#heading").textContent = t.kind === "series" ? "Series" : "Movie";
  const patch = (data, redraw = false) => { try { t = DB.updateTitle(id, data); if (redraw) draw(); } catch (e) { fail(e); } };
  const draw = () => {
    const mine = loadDls().filter((d) => d.title_id === id);
    const done = mine.filter((d) => d.state === "done" && !d.episode_id);
    view.innerHTML = `
      <div class="hero">${posterHTML(t)}</div>
        <div class="grow"><h2>${esc(t.title)}</h2>
          <div class="meta">${t.year ? `<span>${t.year}</span>` : ""}<span>${t.kind === "series" ? "Series" : "Movie"}</span>
          ${t.watched_at ? `<span>Watched ${esc(t.watched_at)}</span>` : ""}${t.rewatches ? `<span>${t.rewatches}× rewatched</span>` : ""}</div>
          <div class="big-r ${t.rating == null ? "none" : ""}">${t.rating == null ? "Not rated" : fmtR(t.rating) + "<small> / 10</small>"}</div>
          ${t.genres.length ? `<div class="meta" style="margin-top:8px">${esc(t.genres.join(" · "))}</div>` : ""}
        </div></div>
      <div class="actions">
        ${done.length ? `<button class="btn pri" id="playb">${I.play} Play</button>` : ""}
        ${t.source_url ? `<button class="btn ${done.length ? "" : "pri"}" id="site">${I.globe} ${t.kind === "series" ? "Open on site" : done.length ? "Open on site" : "Open & save"}</button>` : ""}
      </div>
      <div class="card"><h3>My rating</h3><div id="rate"></div></div>
      <div class="card"><h3>Status</h3>
        <div class="seg" id="sts">${Object.entries(STATUS).map(([k, v]) => `<button data-v="${k}" class="${t.status === k ? "on" : ""}">${v}</button>`).join("")}</div>
        <div class="row" style="margin-top:12px">
          <button class="btn sm heart ${t.favorite ? "on" : ""}" id="fav">${I.heart} ${t.favorite ? "Favourite" : "Add to favourites"}</button>
          <span class="grow"></span>
          <button class="btn sm" id="rw">Rewatched +1</button>
        </div>
        <label class="f"><span>Date watched</span><input type="date" id="wd" value="${esc(t.watched_at || "")}"></label>
      </div>
      ${t.kind === "series" ? `<div class="card" id="eps"></div>` : ""}
      <div class="card"><h3>Genres</h3><div id="gen"></div><h3 style="margin-top:14px">My tags</h3><div id="tg"></div></div>
      <div class="card"><h3>Notes / review</h3><textarea id="notes" placeholder="What did you think?">${esc(t.notes || "")}</textarea><div class="dim small" id="ns"></div></div>
      ${t.overview ? `<div class="card"><h3>About</h3><div class="overview clip" id="ov">${esc(t.overview)}</div></div>` : ""}
      ${mine.length ? `<div class="sec-h"><h2>On this phone</h2></div><div id="dls"></div>` : ""}
      <div class="row" style="margin-top:18px"><button class="btn grow" id="edit">${I.edit} Edit details</button><button class="btn bad" id="del">${I.trash} Delete</button></div>`;
    $("#rate").append(rateControl(t.rating, (v) => {
      patch({ rating: v });
      const b = $(".big-r"); b.className = "big-r" + (v == null ? " none" : ""); b.innerHTML = v == null ? "Not rated" : fmtR(v) + "<small> / 10</small>";
    }));
    $("#playb") && ($("#playb").onclick = () => play(done[0]));
    $("#site") && ($("#site").onclick = () => { linkCtx = { title_id: id }; openSite(t.source_url); });
    $("#sts").onclick = (e) => { const b = e.target.closest("button"); if (b) patch({ status: b.dataset.v }, true); };
    $("#fav").onclick = () => patch({ favorite: !t.favorite }, true);
    $("#rw").onclick = () => { patch({ rewatches: (t.rewatches || 0) + 1 }, true); toast("Rewatch counted"); };
    $("#wd").onchange = (e) => patch({ watched_at: e.target.value || null }, true);
    tagEditor($("#gen"), t.genres, "Add genre", (v) => patch({ genres: v }));
    tagEditor($("#tg"), t.tags, "Add tag (e.g. rewatch, with family)", (v) => patch({ tags: v }));
    const saveNotes = debounce((v) => { patch({ notes: v }); $("#ns") && ($("#ns").textContent = "Saved"); }, 500);
    $("#notes").oninput = (e) => { $("#ns").textContent = "Saving…"; saveNotes(e.target.value); };
    $("#ov") && ($("#ov").onclick = (e) => e.currentTarget.classList.toggle("clip"));
    $("#edit").onclick = () => editTitle(t, (nt) => { t = nt; draw(); });
    $("#del").onclick = async () => {
      const r = await confirmSheet(`Delete “${t.title}”?`, "Your rating, notes and episode progress for this title will be removed.", "Delete",
        mine.length ? '<label class="check"><input type="checkbox" checked> Also delete its saved videos from the phone</label>' : "");
      if (!r) return;
      for (const d of mine) Native.remove(d.id, !!r.checked);
      DB.deleteTitle(id); toast("Deleted"); location.hash = "#/library";
    };
    if (t.kind === "series") drawEpisodes(mine);
    if (mine.length) { $("#dls").innerHTML = mine.map(dlRow).join(""); bindDlRows($("#dls"), () => draw()); }
  };
  const drawEpisodes = (mine) => {
    const box = $("#eps");
    const eps = DB.episodesOf(id);
    const bySeason = {};
    for (const e of eps) (bySeason[e.season] ||= []).push(e);
    const dlFor = (e) => mine.find((d) => d.episode_id === e.id && d.state === "done");
    const busy = (e) => mine.find((d) => d.episode_id === e.id && ["running", "queued", "waiting", "saving", "paused"].includes(d.state));
    const w = eps.filter((e) => e.watched).length;
    const next = eps.find((e) => !e.watched);
    const lastSeason = Math.max(1, ...Object.keys(bySeason).map(Number));
    box.innerHTML = `<h3>Episodes <span class="dim small">${w}/${eps.length} watched</span></h3>
      ${next ? `<div class="muted small">Up next: S${next.season} E${next.episode}${next.name ? " · " + esc(next.name) : ""}</div>` : ""}
      ${eps.length ? "" : '<div class="muted small">No episodes yet. Add a range below, or save episodes from the site.</div>'}
      ${Object.entries(bySeason).map(([s, list]) => `<div class="season"><div class="season-h"><span>Season ${s}</span>
        <button class="btn sm" data-season="${s}">${list.every((e) => e.watched) ? "Unmark all" : "Mark all watched"}</button></div>
        ${list.map((e) => { const d = dlFor(e), b = busy(e); return `<div class="ep" data-id="${e.id}">
          <button class="ck ${e.watched ? "on" : ""}" data-act="w" aria-label="Watched">${e.watched ? I.check : ""}</button>
          <div class="grow"><div class="n">E${e.episode}${e.name ? ` · ${esc(e.name)}` : ""}</div>${e.rating != null ? `<div class="er">★ ${fmtR(e.rating)}</div>` : ""}</div>
          <button class="mini" data-act="r" aria-label="Rate episode">${STAR.replace("<svg", '<svg style="width:15px;height:15px"')}</button>
          ${d ? `<button class="mini ok" data-act="p" data-dl="${d.id}" aria-label="Play">${I.play}</button>` : b ? `<span class="mini"><span class="spin"></span></span>` : `<button class="mini" data-act="d" aria-label="Save from site">${I.dl}</button>`}
        </div>`; }).join("")}</div>`).join("")}
      <div class="small muted" style="margin-top:14px">Add episodes</div>
      <div class="row" style="gap:6px;margin-top:6px"><span class="small dim">S</span><input type="number" id="as" min="1" value="${lastSeason}" style="width:58px;padding:8px" aria-label="Season">
        <span class="small dim">Ep</span><input type="number" id="a1" min="1" value="${(bySeason[lastSeason] || []).reduce((m, e) => Math.max(m, e.episode), 0) + 1}" style="width:58px;padding:8px" aria-label="From episode"><span class="dim">–</span><input type="number" id="a2" min="1" placeholder="to" style="width:58px;padding:8px" aria-label="To episode">
        <button class="btn sm" id="aeb">Add</button></div>`;
    $("#aeb", box).onclick = () => {
      try { DB.addEpisodes(id, $("#as").value, $("#a1").value, $("#a2").value || $("#a1").value); t = DB.title(id); drawEpisodes(mine); } catch (e) { fail(e); }
    };
    box.onclick = (ev) => {
      const sb = ev.target.closest("[data-season]");
      if (sb) {
        const list = bySeason[sb.dataset.season]; const val = !list.every((e) => e.watched);
        list.forEach((e) => DB.updateEpisode(e.id, { watched: val }));
        afterEpisodeChange(mine); return;
      }
      const b = ev.target.closest("[data-act]"); if (!b) return;
      const e = DB.episode(b.closest(".ep").dataset.id);
      if (b.dataset.act === "w") { DB.updateEpisode(e.id, { watched: !e.watched }); afterEpisodeChange(mine); }
      else if (b.dataset.act === "p") play(mine.find((d) => d.id === b.dataset.dl));
      else if (b.dataset.act === "r") {
        openSheet(`<h3>Rate S${e.season} E${e.episode}</h3><div id="er"></div><div class="foot"><button class="btn bad" id="erd">Delete episode</button><button class="btn pri" data-close>Done</button></div>`, (sh, close) => {
          $("#er", sh).append(rateControl(e.rating, (v) => { DB.updateEpisode(e.id, { rating: v }); drawEpisodes(mine); }));
          $("#erd", sh).onclick = () => { DB.deleteEpisode(e.id); close(); drawEpisodes(mine); };
        });
      } else if (b.dataset.act === "d") {
        linkCtx = { title_id: id, episode_id: e.id };
        const url = t.source_url || e.source_url;
        if (!url) return toast("Open the show's page in Browse and tap Save to save its seasons.");
        openSite(url);
      }
    };
  };
  const afterEpisodeChange = (mine) => {
    const before = t.status;
    t = DB.title(id);
    if (t.status === "watched" && before !== "watched") { toast("All episodes watched — marked as Watched. Rate it!"); draw(); }
    else if (t.status !== before) draw(); else drawEpisodes(mine);
  };
  draw();
}

function tagEditor(el, list, ph, save) {
  let items = [...list];
  const draw = () => {
    el.innerHTML = `<div class="tags">${items.map((x, i) => `<span class="tag">${esc(x)}<button data-i="${i}" aria-label="Remove ${esc(x)}">×</button></span>`).join("") || '<span class="dim small">None</span>'}</div>
      <form class="tag-in"><input type="text" placeholder="${esc(ph)}" enterkeyhint="done"><button class="btn sm">Add</button></form>`;
    $("form", el).onsubmit = (e) => {
      e.preventDefault();
      const vals = $("input", el).value.split(",").map((s) => s.trim()).filter(Boolean);
      if (!vals.length) return;
      items = [...new Set([...items, ...vals])]; save(items); draw(); $("input", el).focus();
    };
    $$(".tag button", el).forEach((b) => (b.onclick = () => { items.splice(+b.dataset.i, 1); save(items); draw(); }));
  };
  draw();
}

function editTitle(t, done) {
  openSheet(`<h3>Edit details</h3>
    <label class="f"><span>Title</span><input type="text" id="et" value="${esc(t.title)}"></label>
    <div class="row"><label class="f grow"><span>Type</span><select id="ek"><option value="movie" ${t.kind === "movie" ? "selected" : ""}>Movie</option><option value="series" ${t.kind === "series" ? "selected" : ""}>Series</option></select></label>
    <label class="f" style="width:110px"><span>Year</span><input type="number" id="ey" value="${esc(t.year || "")}" inputmode="numeric"></label></div>
    <label class="f"><span>Page on the site</span><input type="url" id="eu" value="${esc(t.source_url || "")}" placeholder="https://…"></label>
    <label class="f"><span>Poster image link</span><input type="url" id="ep" value="" placeholder="${t.poster ? "Saved — paste a link to replace" : "https://…"}"></label>
    <label class="f"><span>Times rewatched</span><input type="number" id="er" min="0" value="${t.rewatches || 0}"></label>
    <label class="f"><span>About</span><textarea id="eo">${esc(t.overview || "")}</textarea></label>
    <div class="foot"><button class="btn" data-close>Cancel</button><button class="btn pri" id="es">Save</button></div>`,
  (sh, close) => {
    $("#es", sh).onclick = () => {
      try {
        const nt = DB.updateTitle(t.id, { title: $("#et", sh).value, kind: $("#ek", sh).value, year: $("#ey", sh).value, source_url: $("#eu", sh).value,
          rewatches: $("#er", sh).value, overview: $("#eo", sh).value });
        const p = $("#ep", sh).value.trim();
        if (p) savePoster(t.id, p, t.source_url);
        close(); done(nt); toast("Saved");
      } catch (e) { fail(e); }
    };
  });
}

async function savePoster(tid, url, referer) {
  if (!url || !/^https?:/.test(url)) return;
  const r = await nativeCall("cachePoster", url, referer || "");
  // if the picture couldn't be kept on the phone, use its web address so it still shows when online
  const v = (r && r.value) || url;
  if (DB.title(tid)) { DB.updateTitle(tid, { poster: v }); if (location.hash === `#/title/${tid}` || location.hash === "#/library") router(); }
}

// ---------------------------------------------------------------- manual add
function openAdd() {
  openSheet(`<h3>Add a title</h3>
    <p class="muted small" style="margin:0">To save a movie or a show, open its page in <b>Browse</b> and tap <b>Save</b>. Use this to add something you've already watched.</p>
    <label class="f"><span>Title</span><input type="text" id="mt" required></label>
    <div class="row"><label class="f grow"><span>Type</span><select id="mk"><option value="movie">Movie</option><option value="series">Series</option></select></label>
    <label class="f" style="width:110px"><span>Year</span><input type="number" id="my" inputmode="numeric"></label></div>
    <label class="f"><span>Status</span><select id="ms">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === "watched" ? "selected" : ""}>${v}</option>`).join("")}</select></label>
    <div class="f"><span class="small muted">My rating</span><div id="mr" style="margin-top:4px"></div></div>
    <label class="f"><span>Genres (comma separated)</span><input type="text" id="mg" placeholder="Drama, Thriller"></label>
    <div class="foot"><button class="btn" id="mopen">${I.globe} Browse site</button><button class="btn pri" id="msv">Add</button></div>`, (sh, close) => {
    let r = null;
    $("#mr", sh).append(rateControl(null, (v) => (r = v)));
    $("#mopen", sh).onclick = () => { close(); openSite(); };
    $("#msv", sh).onclick = () => {
      try {
        const t = DB.createTitle({ title: $("#mt", sh).value, kind: $("#mk", sh).value, year: $("#my", sh).value, status: $("#ms", sh).value, rating: r, genres: $("#mg", sh).value });
        close(); toast("Added"); location.hash = `#/title/${t.id}`;
      } catch (e) { fail(e); }
    };
  });
}

// ---------------------------------------------------------------- capture → save sheet
async function openCapture(cap) {
  cap.playing = false;   // Save is for whole titles (a movie, or whole seasons), never a single video
  const guess = guessTitle(cap);
  guess.series = null;
  const ctx = linkCtx; linkCtx = null;
  const ctxTitle = ctx ? DB.title(ctx.title_id) : null;
  const ctxEp = ctx && ctx.episode_id ? DB.episode(ctx.episode_id) : null;
  const unfinished = loadDls().filter((d) => d.page_url === cap.page_url && d.state !== "done");
  const s = DB.settings;
  openSheet(`<h3>Save to phone</h3>
    <div class="probe">${cap.poster ? `<img src="${esc(cap.poster)}" referrerpolicy="no-referrer" onerror="this.remove()" alt="">` : ""}
      <div class="grow"><div style="font-weight:700">${esc(guess.series ? `${guess.title} · S${guess.series.season}E${guess.series.episode}` : guess.title || cap.page_title || "This page")}${guess.year ? ` (${guess.year})` : ""}</div><div class="muted small" id="cstat"><span class="spin" style="width:13px;height:13px"></span> Reading this page…</div></div></div>
    ${unfinished.length ? `<div class="banner">You already started saving this (${Math.round((unfinished[0].progress || 0) * 100)}% done).<br><button class="btn sm pri" id="relink" style="margin-top:8px" disabled>Continue that download</button></div>` : ""}
    <div id="playsec" ${cap.playing ? "" : "hidden"}><h3 style="margin-top:16px;font-size:15px" id="playh">The video playing now</h3>
    <div id="cands"></div>
    <div id="opts" hidden>
      <div class="row"><label class="f grow"><span>Quality</span><select id="qq"></select></label><label class="f grow" id="audw" hidden><span>Audio</span><select id="aud"></select></label></div>
      <div class="dim small" id="est"></div>
    </div></div>
    <h3 style="margin-top:18px;font-size:15px">File it in my library as</h3>
    ${ctxTitle ? `<div class="muted small">“${esc(ctxTitle.title)}”${ctxEp ? ` · S${ctxEp.season} E${ctxEp.episode}` : ""} <a href="#" id="unlink">change</a></div>` : ""}
    <div id="lib" ${ctxTitle ? "hidden" : ""}>
      <label class="f"><span>Title</span><input type="text" id="nt" value="${esc(guess.title)}"></label>
      <div class="row"><label class="f grow"><span>Type</span><select id="nk"><option value="movie">Movie</option><option value="series" ${guess.series ? "selected" : ""}>Series</option></select></label>
      <label class="f" style="width:96px"><span>Year</span><input type="number" id="ny" value="${esc(guess.year || "")}"></label></div>
      <div class="row" id="sew" ${guess.series ? "" : "hidden"}><label class="f grow"><span>Season</span><input type="number" id="ss" min="1" value="${guess.series?.season || 1}"></label><label class="f grow"><span>Episode</span><input type="number" id="ee" min="1" value="${guess.series?.episode || ""}"></label></div>
      <label class="f"><span>Or add to a title you already have</span><input type="search" id="ex" placeholder="Search your library"></label><div class="pick-list" id="exl"></div>
    </div>
    <div id="epsec"></div>
    <div class="foot"><button class="btn" id="libonly">Library only</button><button class="btn pri" id="go" disabled ${cap.playing ? "" : "hidden"}>${I.dl} Save to phone</button></div>`,
  async (sh, close) => {
    let existing = ctxTitle ? ctxTitle.id : null, chosen = null, items = [];
    $("#unlink", sh) && ($("#unlink", sh).onclick = (e) => { e.preventDefault(); existing = null; $("#lib", sh).hidden = false; e.target.parentElement.remove(); });
    $("#nk", sh).onchange = (e) => ($("#sew", sh).hidden = e.target.value !== "series");
    const ex = $("#ex", sh);
    ex.oninput = debounce(() => {
      const v = ex.value.trim(), l = $("#exl", sh);
      if (!v) { l.innerHTML = ""; existing = null; return; }
      const found = DB.list({ q: v, sort: "title", order: "asc" }, []);
      l.innerHTML = found.slice(0, 20).map((t) => `<button data-id="${t.id}">${esc(t.title)} <span class="dim">${t.year || ""}${t.kind === "series" ? " · series" : ""}</span></button>`).join("") || '<div class="dim small" style="padding:8px">No match — a new title will be created.</div>';
      $$("button", l).forEach((b) => (b.onclick = () => {
        existing = +b.dataset.id; $$("button", l).forEach((x) => x.classList.toggle("on", x === b));
        if (DB.title(existing).kind === "series") { $("#nk", sh).value = "series"; $("#sew", sh).hidden = false; }
      }));
    }, 150);

    // show the poster through the app (some sites serve it in ways the sheet can't load directly)
    if (cap.poster) nativeCall("cachePoster", cap.poster, cap.page_url).then((r) => {
      if (!r || !r.value || !sh.isConnected) return;
      const box = $(".probe", sh), img = $(".probe img", sh) || document.createElement("img");
      img.src = posterSrc(r.value); img.alt = ""; if (!img.parentElement) box.prepend(img);
    });
    scanEpisodesInto(sh, cap, () => existing, fileItSeries, close);
    const r = cap.playing ? await nativeCall("probe", JSON.stringify(cap)) : { items: [] };
    items = (r && r.items) || [];
    const ok = items.filter((x) => !x.error && !x.unsupported && !x.drm);
    if (cap.playing) $("#cstat", sh).textContent = ok.length ? `${ok.length} video${ok.length > 1 ? "s" : ""} playing on this page` : "Looking for episodes…";
    $("#cands", sh).innerHTML = items.map((x, i) => {
      const bad = x.error || x.unsupported || (x.drm ? "This video is DRM-protected, so it can't be saved." : "");
      const hs = (x.heights || []).map((h) => h.h);
      const desc = [x.duration ? fmtDur(x.duration) : "", hs.length ? `up to ${hs[0]}p` : x.kind === "file" ? "video file" : "stream",
        x.size > 0 ? fmtBytes(x.size) : "", (x.audios || []).length > 1 ? `${x.audios.length} audio languages` : "", x.subs ? "subtitles" : ""].filter(Boolean).join(" · ");
      return `<label class="cand ${bad ? "off" : ""}"><input type="radio" name="cand" value="${i}" ${bad ? "disabled" : ""} ${!bad && x === ok[0] ? "checked" : ""}>
        <div class="grow"><div class="t">Video ${i + 1}${!bad && x === ok[0] && ok.length > 1 ? " · longest" : ""}</div><div class="small muted">${esc(desc)}</div>${bad ? `<div class="err">${esc(bad)}</div>` : ""}</div></label>`;
    }).join("") || (cap.playing ? `<div class="err" style="margin-top:10px">The video playing here can't be saved directly.</div>` : "");
    const pickCand = () => {
      const v = $("input[name=cand]:checked", sh);
      chosen = v ? items[+v.value] : null;
      $("#opts", sh).hidden = !chosen;
      $("#go", sh).disabled = !chosen;
      $("#relink", sh) && ($("#relink", sh).disabled = !chosen);
      if (!chosen) return;
      const hs = (chosen.heights || []);
      const want = s.default_quality === "best" ? 99999 : +s.default_quality;
      let def = hs.find((h) => h.h <= want) || hs[hs.length - 1];
      $("#qq", sh).innerHTML = hs.length ? hs.map((h) => `<option value="${h.h}" ${def && h.h === def.h ? "selected" : ""}>${h.h}p${h.bw && chosen.duration ? " · ~" + fmtBytes((h.bw * chosen.duration) / 8) : ""}</option>`).join("")
        : `<option value="0">As streamed${chosen.size > 0 ? " · " + fmtBytes(chosen.size) : ""}</option>`;
      const auds = chosen.audios || [];
      $("#audw", sh).hidden = auds.length < 2;
      $("#aud", sh).innerHTML = auds.map((a) => `<option value="${esc(a.lang)}" ${a.lang && a.lang.startsWith(s.audio_lang) ? "selected" : ""}>${esc(a.name || a.lang)}</option>`).join("");
      const free = JSON.parse(Native.storage() || "{}").free;
      $("#est", sh).textContent = free > 0 ? `${fmtBytes(free)} free on this phone` : "";
    };
    $("#cands", sh).onchange = pickCand;
    pickCand();

    function fileItSeries(kindWanted) {
      let tid = existing;
      if (!tid) {
        const t = DB.createTitle({ title: $("#nt", sh).value || guess.title || "Untitled", kind: kindWanted, year: $("#ny", sh).value,
          overview: cap.desc || null, source_url: cap.page_url, status: "plan" });
        tid = t.id;
        existing = tid;
        if (cap.poster) savePoster(tid, cap.poster, cap.page_url);
      }
      return tid;
    }
    const fileIt = () => {
      let tid = existing, eid = ctxEp ? ctxEp.id : null;
      const kind = $("#nk", sh).value;
      if (!tid) {
        const t = DB.createTitle({ title: $("#nt", sh).value || guess.title || "Untitled", kind, year: $("#ny", sh).value,
          overview: cap.desc || null, source_url: kind === "series" ? null : cap.page_url, status: "plan" });
        tid = t.id;
        if (cap.poster) savePoster(tid, cap.poster, cap.page_url);
      }
      const t = DB.title(tid);
      if (!eid && (kind === "series" || t.kind === "series") && $("#ee", sh).value && !ctxTitle) {
        const season = +$("#ss", sh).value || 1, ep = +$("#ee", sh).value;
        DB.addEpisodes(tid, season, ep, ep);
        eid = DB.findEpisode(tid, season, ep).id;
      }
      if (eid) DB.updateEpisode(eid, { source_url: cap.page_url });
      else if (!t.source_url) DB.updateTitle(tid, { source_url: cap.page_url });
      if (!t.poster && cap.poster) savePoster(tid, cap.poster, cap.page_url);
      return { tid, eid };
    };
    $("#libonly", sh).onclick = () => { try { const { tid } = fileIt(); close(); toast("Added to library"); location.hash = `#/title/${tid}`; } catch (e) { fail(e); } };
    $("#relink", sh) && ($("#relink", sh).onclick = () => { Native.relink(unfinished[0].id, chosen.url, chosen.referer || cap.page_url); close(); toast("Continuing the download"); location.hash = "#/downloads"; });
    $("#go", sh).onclick = () => {
      if (!chosen) return;
      try {
        const { tid, eid } = fileIt();
        const t = DB.title(tid), e = eid ? DB.episode(eid) : null;
        const label = t.title + (e ? ` S${String(e.season).padStart(2, "0")}E${String(e.episode).padStart(2, "0")}` : "");
        const id = Native.startDownload(JSON.stringify({
          url: chosen.url, kind: chosen.kind === "hls" ? "hls" : "file", referer: chosen.referer || cap.page_url, page_url: cap.page_url,
          height: +$("#qq", sh).value || 0, audio_lang: $("#aud", sh).value || s.audio_lang, sub_lang: s.sub_lang, subs: s.subs !== false,
          title_id: tid, episode_id: eid, label, folder: t.title + (t.year ? ` (${t.year})` : ""), file_name: label + (!e && t.year ? ` (${t.year})` : ""),
          mime: chosen.mime || "", size_est: chosen.bw && chosen.duration ? Math.round((chosen.bw * chosen.duration) / 8) : 0,
        }));
        if (!id) throw new Error("Couldn't start the download");
        close(); toast("Saving to your phone"); location.hash = "#/downloads"; if (current === "downloads") renderDownloads();
      } catch (e) { fail(e); }
    };
  });
}

// ---------------------------------------------------------------- save from a title's page (episodes / movie)
function qualityOptions() {
  const d = DB.settings.default_quality === "best" ? "0" : String(DB.settings.default_quality || "1080");
  return [["0", "Best available"], ["2160", "Up to 4K"], ["1080", "Up to 1080p"], ["720", "Up to 720p"], ["480", "Up to 480p"], ["360", "Up to 360p"]]
    .map(([k, v]) => `<option value="${k}" ${k === d ? "selected" : ""}>${v}</option>`).join("");
}
function autoSpec(t, extra) {
  const s = DB.settings;
  return JSON.stringify({ auto: true, url: "", kind: "", audio_lang: s.audio_lang, sub_lang: s.sub_lang, subs: s.subs !== false,
    title_id: t.id, folder: t.title + (t.year ? ` (${t.year})` : ""), ...extra });
}
/** Lists the page's seasons and episodes with tick boxes (or offers to save the movie). */
async function scanEpisodesInto(sh, cap, getExisting, fileTitle, close) {
  const box = $("#epsec", sh);
  box.innerHTML = `<div class="muted small" style="margin-top:14px"><span class="spin" style="width:13px;height:13px"></span> <span id="epprog">Looking for episodes…</span></div>`;
  const r = await nativeCall("scanEpisodes");
  if (!sh.isConnected) { Native.stopScan(); return; }
  const seasons = (r.seasons || []).filter((x) => x.eps && x.eps.length);
  const total = seasons.reduce((n, x) => n + x.eps.length, 0);
  const pageUrl = r.page_url || cap.page_url;
  if (!total) {
    if (cap.playing) { box.innerHTML = ""; return; }
    $("#cstat", sh).textContent = "Movie";
    box.innerHTML = `<h3 style="margin-top:16px;font-size:15px">Save this movie</h3>
      <p class="muted small" style="margin-top:0">StreamVault starts the site's player in the background, finds the video and saves it. Nothing needs to be playing.</p>
      <label class="f"><span>Quality</span><select id="mq">${qualityOptions()}</select></label>
      <button class="btn pri block" id="savemovie" style="margin-top:10px">${I.dl} Save movie</button>`;
    $("#savemovie", sh).onclick = () => {
      try {
        const t = DB.title(fileTitle("movie"));
        const name = t.title + (t.year ? ` (${t.year})` : "");
        const id = Native.startDownload(autoSpec(t, { page_url: cap.page_url, referer: cap.page_url, season: null, episode: null, episode_id: null,
          height: +$("#mq", sh).value, label: t.title, file_name: name }));
        if (!id) throw new Error("Couldn't start the download");
        close(); toast("Saving the movie to your phone"); location.hash = "#/downloads";
      } catch (e) { fail(e); }
    };
    return;
  }
  $("#nk", sh).value = "series"; $("#sew", sh).hidden = true;
  $("#cstat", sh).textContent = `Series · ${seasons.length > 1 ? seasons.length + " seasons · " : ""}${total} episodes`;
  const tidNow = getExisting();
  const have = new Map();
  if (tidNow) loadDls().filter((d) => d.title_id === tidNow && d.episode_id).forEach((d) => {
    const e = DB.episode(d.episode_id); if (e) have.set(`${e.season}:${e.episode}`, d.state === "done" ? "saved" : "in Downloads");
  });
  const left = (se) => se.eps.filter((e) => !have.has(`${se.n}:${e.n}`));
  const seOf = (b) => seasons.find((x) => String(x.n) === b.dataset.s);
  box.innerHTML = `<h3 style="margin-top:16px;font-size:15px">${seasons.length > 1 ? "Seasons" : "Season"}</h3>
    <p class="muted small" style="margin-top:0">You save whole seasons. StreamVault finds each episode on the site and saves them one after another.</p>
    <div class="row" style="align-items:flex-end"><label class="f grow"><span>Quality</span><select id="eq">${qualityOptions()}</select></label>
      ${seasons.length > 1 ? `<button class="btn sm" id="epall" style="margin-bottom:2px">Whole show</button>` : ""}</div>
    ${seasons.map((se) => { const l = left(se).length, done = se.eps.length - l; return `<div class="season">
      <label class="sehead"><input type="checkbox" data-s="${se.n}" ${!l ? "disabled" : seasons.length === 1 ? "checked" : ""}><b>${esc(se.label || "Season " + se.n)}</b><span class="dim small">${se.eps.length} ep.${done ? ` · ${done} saved` : ""}</span></label>
      <details><summary class="eplist">Episodes</summary>
      ${se.eps.map((e) => { const h = have.get(`${se.n}:${e.n}`); return `<div class="ep ${h ? "has" : ""}"><span class="en">${e.n}</span><span class="grow nm">${esc(e.name || "Episode " + e.n)}</span>${h ? `<span class="dim small">${h}</span>` : ""}</div>`; }).join("")}</details></div>`; }).join("")}
    <button class="btn pri block" id="saveeps" style="margin-top:12px" disabled>${I.dl} Save</button>`;
  const boxes = () => [...box.querySelectorAll("input[data-s]:not(:disabled)")];
  const upd = () => {
    const on = boxes().filter((b) => b.checked);
    const eps = on.reduce((n, b) => n + left(seOf(b)).length, 0);
    const what = !eps ? "Pick a season" : seasons.length > 1 && on.length === boxes().length ? "Save the whole show"
      : on.length === 1 ? `Save ${seOf(on[0]).label || "Season " + seOf(on[0]).n}` : `Save ${on.length} seasons`;
    $("#saveeps", sh).disabled = !eps;
    $("#saveeps", sh).innerHTML = `${I.dl} ${esc(what)}${eps ? ` (${eps} episode${eps > 1 ? "s" : ""})` : ""}`;
  };
  box.onchange = upd;
  upd();
  $("#epall", sh) && ($("#epall", sh).onclick = () => { const all = boxes(), on = !all.every((b) => b.checked); all.forEach((b) => (b.checked = on)); upd(); });
  $("#saveeps", sh).onclick = () => {
    try {
      const t = DB.title(fileTitle("series"));
      const q = +$("#eq", sh).value;
      let n = 0;
      for (const b of boxes().filter((x) => x.checked)) {
        const se = seOf(b), season = se.n;
        for (const ep of left(se)) {
          DB.addEpisodes(t.id, season, ep.n, ep.n);
          const e = DB.findEpisode(t.id, season, ep.n);
          DB.updateEpisode(e.id, { name: ep.name || null, source_url: pageUrl });
          const label = `${t.title} S${String(season).padStart(2, "0")}E${String(ep.n).padStart(2, "0")}`;
          if (Native.startDownload(autoSpec(t, { page_url: pageUrl, referer: pageUrl, season: r.control ? season : null, episode: ep.n, episode_id: e.id,
            height: q, label, file_name: label }))) n++;
        }
      }
      close(); toast(`Saving ${n} episode${n === 1 ? "" : "s"} to your phone`); location.hash = "#/downloads";
    } catch (e) { fail(e); }
  };
}

// ---------------------------------------------------------------- downloads
function dlName(d) {
  const t = d.title_id ? DB.title(d.title_id) : null, e = d.episode_id ? DB.episode(d.episode_id) : null;
  return { title: t ? t.title + (e ? ` · S${e.season} E${e.episode}` : "") : d.label || "Video", poster: t?.poster };
}
function dlRow(d) {
  const pct = Math.round((d.progress || 0) * 100);
  const n = dlName(d);
  let status = "";
  if (d.state === "running") status = !d.bytes ? "Starting…" : [`${pct}%`, fmtBytes(d.bytes) + (d.size_est ? " of ~" + fmtBytes(d.size_est) : d.size > 0 ? " of " + fmtBytes(d.size) : ""), d.speed ? fmtBytes(d.speed) + "/s" : "", d.eta ? fmtDur(d.eta) + " left" : ""].filter(Boolean).join(" · ");
  else if (d.state === "saving") status = "Finishing (putting audio and video together)…";
  else if (d.state === "queued") status = "Waiting for a free slot";
  else if (d.state === "finding") status = "Finding the video on the site…";
  else if (d.state === "app") status = "Open StreamVault to continue";
  else if (d.state === "waiting") status = `${pct}% saved · waiting for internet`;
  else if (d.state === "paused") status = `${pct}% saved · paused`;
  else if (d.state === "done") status = [fmtBytes(d.size), fmtDur(d.duration), d.position > 30 && d.duration ? `watched ${Math.round((100 * d.position) / d.duration)}%` : ""].filter(Boolean).join(" · ");
  else if (d.state === "error") status = `${pct}% saved`;
  const active = ["running", "queued", "saving", "waiting", "finding"].includes(d.state);
  const label = { running: "saving", saving: "saving", finding: "finding", waiting: "offline", queued: "queued", paused: "paused", done: "on phone", error: "stopped", app: "waiting" }[d.state] || d.state;
  return `<div class="dl" data-id="${esc(d.id)}">${posterHTML({ title: n.title, poster: n.poster })}</div><div class="grow">
    <div class="row"><div class="t grow">${esc(n.title)}</div><span class="state ${d.state}">${label}</span></div>
    ${active || d.state === "paused" || d.state === "error" ? `<div class="bar ${d.state === "saving" || (d.state === "running" && !d.bytes) ? "indet" : ""}"><i style="width:${pct}%"></i></div>` : ""}
    <div class="s">${esc(status)}${d.height_got && d.state !== "done" ? ` · ${d.height_got}p` : ""}</div>
    ${d.state === "done" && d.path ? `<div class="s">${esc(d.path)}</div>` : ""}
    ${d.error && d.state !== "waiting" ? `<div class="err">${esc(d.error)}</div>` : ""}
    <div class="acts">
      ${d.state === "done" ? `<button class="btn sm pri" data-a="play">${I.play} Play</button>` : ""}
      ${["running", "queued", "waiting"].includes(d.state) ? `<button class="btn sm" data-a="pause">${I.pause} Pause</button>` : ""}
      ${d.state === "paused" || d.state === "error" ? `<button class="btn sm" data-a="resume">${I.retry} Continue</button>` : ""}
      ${d.state === "error" && d.page_url ? `<button class="btn sm" data-a="page">${I.globe} Reopen page</button>` : ""}
      ${d.title_id && !location.hash.startsWith("#/title/") ? `<a class="btn sm" href="#/title/${d.title_id}">Details</a>` : ""}
      <button class="btn sm bad" data-a="del" aria-label="Delete">${I.trash}</button>
    </div></div></div>`;
}
function play(d) {
  if (!d) return;
  if (!Native.fileExists(d.file_uri)) return toast("The video file was deleted from the phone.", true);
  Native.play(d.id, dlName(d).title);
}
function bindDlRows(el, refresh) {
  el.onclick = async (e) => {
    const b = e.target.closest("[data-a]"); if (!b) return;
    const id = b.closest(".dl").dataset.id; const a = b.dataset.a;
    const d = loadDls().find((x) => x.id === id);
    if (!d) return refresh();
    if (a === "del") {
      const done = d.state === "done";
      const r = await confirmSheet(done ? "Delete this video from the phone?" : "Cancel this download?",
        done ? "The video file will be deleted. Your rating and notes stay." : "What was downloaded so far will be thrown away.", done ? "Delete" : "Cancel download");
      if (!r) return;
      Native.remove(id, true);
      setTimeout(refresh, 150);
    } else if (a === "play") play(d);
    else if (a === "pause") { Native.pause(id); setTimeout(refresh, 150); }
    else if (a === "resume") { Native.resume(id); setTimeout(refresh, 150); }
    else if (a === "page") { linkCtx = { title_id: d.title_id, episode_id: d.episode_id }; openSite(d.page_url); }
  };
}
function renderDownloads() {
  $("#heading").textContent = "Downloads";
  const all = loadDls();
  const active = all.filter((d) => ["running", "queued", "saving", "waiting"].includes(d.state));
  const stopped = all.filter((d) => d.state === "paused" || d.state === "error");
  const done = all.filter((d) => d.state === "done");
  view.innerHTML = `<div id="dlw">${!all.length ? `<div class="empty">${I.dl}<p>Nothing saved yet.</p><p class="small dim">Open <b>Browse</b>, play a movie or episode on the site, then tap <b>Save</b> at the top.</p><button class="btn pri" id="ob">Open the site</button></div>` :
    (active.length ? `<div class="sec-h"><h2>Downloading</h2><span class="dim small">${active.length}</span></div>${active.map(dlRow).join("")}` : "") +
    (stopped.length ? `<div class="sec-h"><h2>Paused or stopped</h2><button class="btn sm" id="ra">Continue all</button></div>${stopped.map(dlRow).join("")}` : "") +
    (done.length ? `<div class="sec-h"><h2>On this phone</h2><span class="dim small">${done.length} · ${fmtBytes(done.reduce((a, d) => a + (d.size > 0 ? d.size : 0), 0))}</span></div>${done.map(dlRow).join("")}` : "")}</div>`;
  bindDlRows($("#dlw"), renderDownloads);
  $("#ob") && ($("#ob").onclick = () => openSite());
  $("#ra") && ($("#ra").onclick = () => { stopped.forEach((d) => Native.resume(d.id)); setTimeout(renderDownloads, 150); });
  updateBadge(all);
}
function updateBadge(all = dls) {
  const n = all.filter((d) => ["running", "queued", "saving", "waiting"].includes(d.state)).length;
  const b = $("#dl-badge"); b.hidden = !n; b.textContent = n;
}
const refreshDl = debounce(() => {
  if (current === "downloads" && !sheets.length) renderDownloads();
  else if (location.hash.startsWith("#/title/") && !sheets.length && !$("textarea:focus,input:focus")) renderTitle(location.hash.split("/")[2]);
  else updateBadge(loadDls());
}, 250);

// ---------------------------------------------------------------- after the player closes
function afterPlay() {
  let p; try { p = JSON.parse(Native.takePlayed() || "null"); } catch { p = null; }
  if (!p || !p.dur || p.pos / p.dur < 0.92) return;
  const d = loadDls().find((x) => x.id === p.id);
  if (!d || !d.title_id) return;
  if (d.episode_id) { DB.updateEpisode(d.episode_id, { watched: true }); toast("Episode marked as watched"); refreshDl(); return; }
  const t = DB.title(d.title_id);
  if (!t || t.status === "watched") return;
  openSheet(`<h3>Finished “${esc(t.title)}”?</h3><div id="fr"></div><div class="foot"><button class="btn" data-close>Not yet</button><button class="btn pri" id="mw">Mark as watched</button></div>`, (sh, close) => {
    let r = t.rating;
    $("#fr", sh).append(rateControl(r, (x) => (r = x)));
    $("#mw", sh).onclick = () => { DB.updateTitle(t.id, { status: "watched", rating: r }); close(); toast("Marked as watched"); router(); };
  });
}

// ---------------------------------------------------------------- stats
function renderStats() {
  $("#heading").textContent = "Stats";
  const s = DB.stats(loadDls());
  const disk = JSON.parse(Native.storage() || "{}");
  const hmax = Math.max(1, ...Object.values(s.hist)), gmax = Math.max(1, ...s.genres.map((g) => g.n)), mmax = Math.max(1, ...s.by_month.map((m) => m.n));
  view.innerHTML = `<div class="kpis">
      <div class="kpi"><b>${s.n}</b><span>titles</span></div><div class="kpi"><b>${s.watched}</b><span>watched</span></div>
      <div class="kpi"><b>${s.avg_rating ? s.avg_rating.toFixed(1) : "—"}</b><span>avg rating</span></div>
      <div class="kpi"><b>${s.movies}</b><span>movies</span></div><div class="kpi"><b>${s.series}</b><span>series</span></div>
      <div class="kpi"><b>${s.episodes_watched}</b><span>episodes seen</span></div>
      <div class="kpi"><b>${s.watching}</b><span>watching</span></div><div class="kpi"><b>${s.plan}</b><span>to watch</span></div>
      <div class="kpi"><b>${s.favs}</b><span>favourites</span></div></div>
    <div class="card"><h3>How I rate <span class="dim small">${s.rated} rated</span></h3>
      <div class="cols">${Object.entries(s.hist).map(([k, n]) => `<div><b>${n || ""}</b><i style="height:${(100 * n) / hmax}%"></i>${k}</div>`).join("")}</div></div>
    ${s.top.length ? `<div class="card"><h3>My top rated</h3>${s.top.map((t) => `<a class="li" href="#/title/${t.id}">${posterHTML(t)}</div><div class="grow"><div class="t">${esc(t.title)}</div><div class="m">${metaLine(t)}</div></div><div class="rt">${fmtR(t.rating)}</div></a>`).join("")}</div>` : ""}
    ${s.genres.length ? `<div class="card"><h3>Genres</h3>${s.genres.map((g) => `<div class="hbar"><span class="l">${esc(g.genre)}</span><span class="b"><i style="width:${(100 * g.n) / gmax}%"></i></span><span class="v">${g.n}${g.avg ? ` · ★${g.avg.toFixed(1)}` : ""}</span></div>`).join("")}</div>` : ""}
    ${s.by_month.length ? `<div class="card"><h3>Watched per month</h3><div class="cols">${s.by_month.map((m) => `<div><b>${m.n}</b><i style="height:${(100 * m.n) / mmax}%"></i>${m.m.slice(2).replace("-", "/")}</div>`).join("")}</div></div>` : ""}
    <div class="card"><h3>Storage</h3>
      <div class="kv"><span>Saved videos</span><span>${s.downloads.n} · ${fmtBytes(s.downloads.bytes) || "0 MB"}</span></div>
      ${disk.total > 0 ? `<div class="kv"><span>Free on this phone</span><span>${fmtBytes(disk.free)} of ${fmtBytes(disk.total)}</span></div><div class="bar"><i style="width:${(100 * (disk.total - disk.free)) / disk.total}%"></i></div>` : ""}</div>`;
}

// ---------------------------------------------------------------- settings
function renderSettings() {
  $("#heading").textContent = "Settings";
  const st = DB.settings;
  const ab = JSON.parse((Native.adblock && Native.adblock()) || "{}");
  view.innerHTML = `
    <div class="card"><h3>The streaming site</h3>
      <label class="f"><span>Site address (opens in Browse)</span><input type="url" id="su" value="${esc(st.site_url)}" placeholder="https://…" inputmode="url"></label>
      <label class="f"><span>Name</span><input type="text" id="sn" value="${esc(st.site_name)}" placeholder="e.g. MySite"></label>
      <div class="row wrap" style="margin-top:10px;gap:8px"><button class="btn sm" id="demo">Use the demo test site</button>${st.site_url ? '<button class="btn sm" id="ff">Open in Firefox</button>' : ""}</div></div>
    <div class="card"><h3>Saving videos</h3>
      <label class="f"><span>Preferred quality</span><select id="dq">${[["best", "Best available"], ["2160", "Up to 4K"], ["1080", "Up to 1080p"], ["720", "Up to 720p (smaller files)"], ["480", "Up to 480p"], ["360", "Up to 360p"]].map(([k, v]) => `<option value="${k}" ${st.default_quality === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label class="f"><span>Downloads at the same time</span><select id="mp">${[1, 2, 3, 4].map((n) => `<option ${+st.max_parallel === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <label class="f"><span>Preferred audio language (code)</span><input type="text" id="al" value="${esc(st.audio_lang)}" placeholder="en"></label>
      <label class="check"><input type="checkbox" id="sb" ${st.subs !== false ? "checked" : ""}> Save subtitles when the site has them</label>
      <label class="f"><span>Subtitle language (code)</span><input type="text" id="sl" value="${esc(st.sub_lang)}" placeholder="en"></label>
      <div class="dim small" style="margin-top:8px">Videos are kept in <b>Movies/StreamVault</b> on this phone (one folder per title). They play offline and stay if you clear the app.</div>
      <button class="btn pri block" id="sv" style="margin-top:14px">Save settings</button></div>
    <div class="card"><h3>Ad blocking</h3>
      <label class="check"><input type="checkbox" id="abo" ${ab.on !== false ? "checked" : ""}> Block ads, pop-ups and trackers on the site</label>
      <label class="f"><span>Also block these sites (one per line)</span><textarea id="abx" rows="3" placeholder="adhost.example">${esc(ab.extra || "")}</textarea></label>
      <div class="dim small" style="margin-top:6px">A built-in list of ad networks is always used when this is on. Taps that try to open another site ask first. Your phone's Private DNS (if set) also blocks ads in the app.</div>
      <button class="btn sm" id="abs" style="margin-top:10px">Save ad blocking</button></div>
    <div class="card"><h3>Updates</h3>
      <div class="kv"><span>Version</span><span id="upv"></span></div>
      <div class="dim small" id="upr" style="margin-top:4px"></div>
      <div id="upapk"></div>
      <button class="btn sm" id="upc" style="margin-top:10px">Check for updates</button>
      <label class="check"><input type="checkbox" id="upa"> Check when StreamVault opens</label>
      <div class="dim small" id="uphow" style="margin-top:6px">Screens and site reading update on their own. App updates wait here for your tap. Your library and videos stay.</div>
      <details style="margin-top:8px"><summary class="dim small" style="cursor:pointer">Update source</summary>
        <label class="f"><span>GitHub repository</span><input type="text" id="uprp" placeholder="owner/name" autocapitalize="off" spellcheck="false"></label>
        <button class="btn sm" id="ups" style="margin-top:8px">Save update source</button></details></div>
    <div class="card"><h3>Backup</h3>
      <p class="muted small" style="margin-top:0">Your library (ratings, notes, episodes) as one small file in Download/StreamVault. Videos aren't included.</p>
      <div class="row"><button class="btn sm grow" id="exp">Export library</button><label class="btn sm grow">Import…<input type="file" id="imf" accept=".json,application/json" hidden></label></div></div>
    <p class="dim small" style="text-align:center">StreamVault ${esc(Native.version())} · everything stays on this phone</p>`;
  $("#abs").onclick = () => { Native.setConfig(JSON.stringify({ ...DB.settings, adblock: $("#abo").checked, adblock_extra: $("#abx").value })); toast("Saved. Reload the site to apply."); };
  const drawUpd = () => {
    const u = JSON.parse((Native.updateStatus && Native.updateStatus()) || "{}");
    $("#upv").textContent = `${u.app || ""} · screens ${u.web ?? ""}`;
    $("#upr").textContent = u.last_check ? `Checked ${new Date(u.last_check).toLocaleString()}: ${u.last_result}` : "Not checked yet";
    $("#upa").checked = u.auto !== false;
    $("#uprp").value = u.repo || "";
    $("#upapk").innerHTML = u.apk ? `<div class="banner" style="margin-top:10px">Version ${esc(u.apk.name)} of the app is ready.<br><button class="btn sm pri" id="upi" style="margin-top:8px">${I.dl} Update the app</button></div>` : "";
    $("#upi") && ($("#upi").onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = "Downloading the update…";
      const r = await nativeCall("installUpdate");
      if (!r.ok) { toast(r.error || "Couldn't update", true); drawUpd(); }
    });
  };
  drawUpd();
  $("#upa").onchange = () => Native.setUpdates(JSON.stringify({ auto: $("#upa").checked }));
  $("#ups").onclick = () => {
    Native.setUpdates(JSON.stringify({ repo: $("#uprp").value.trim() })); toast("Saved"); drawUpd();
  };
  $("#upc").onclick = async (e) => {
    e.target.disabled = true; e.target.textContent = "Checking…";
    const r = await nativeCall("checkUpdates");
    e.target.disabled = false; e.target.textContent = "Check for updates";
    if (!r.ok) toast(r.error || "Couldn't check for updates", true);
    else if (r.web) { toast("Updated. Reloading StreamVault…"); setTimeout(() => Native.reloadUi(), 900); }
    else if (r.apk) toast(`Version ${r.apk.name} of the app is ready to install`);
    else if (r.needs_app) toast("A newer app version is needed first");
    else toast("StreamVault is up to date");
    drawUpd();
  };
  $("#demo").onclick = () => { $("#su").value = DEMO_SITE; $("#sn").value = "Demo player"; };
  $("#ff") && ($("#ff").onclick = () => Native.openFirefox(st.site_url));
  $("#sv").onclick = () => {
    let u = $("#su").value.trim();
    if (u && !/^https?:\/\//i.test(u)) u = "https://" + u;
    const s = { site_url: u, site_name: $("#sn").value.trim() || (u ? new URL(u).hostname.replace(/^www\./, "") : ""), default_quality: $("#dq").value,
      max_parallel: +$("#mp").value, audio_lang: $("#al").value.trim() || "en", sub_lang: $("#sl").value.trim() || "en", subs: $("#sb").checked };
    DB.setSettings(s); Native.setConfig(JSON.stringify(s)); store.set("lastPage", ""); toast("Saved"); renderSettings();
  };
  $("#exp").onclick = () => { const p = Native.saveBackup(JSON.stringify(DB.exportAll(), null, 1)); p ? toast("Saved to " + p) : toast("Couldn't save the backup", true); };
  $("#imf").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    let data; try { data = JSON.parse(await f.text()); } catch { return toast("That file isn't a StreamVault backup", true); }
    const r = await confirmSheet("Import backup?", `${(data.titles || []).length} titles will be added to your library.`, "Import",
      '<label class="check"><input type="checkbox"> Replace my current library instead of adding</label>');
    if (!r) return;
    try { toast(`Imported ${DB.importAll(data, r.checked)} titles`); } catch (err) { fail(err); }
  };
}

// ---------------------------------------------------------------- native events
window.__svEmit = (type, data) => {
  if (type === "dl") {
    const i = dls.findIndex((d) => d.id === data.id);
    if (i >= 0) dls[i] = data; else dls.unshift(data);
    updateBadge(dls);
    if (current === "downloads" && !sheets.length) {
      const row = $(`.dl[data-id="${CSS.escape(data.id)}"]`);
      const prev = row && row.dataset.state;
      if (row && prev === data.state) { const tmp = document.createElement("div"); tmp.innerHTML = dlRow(data); row.replaceWith(tmp.firstElementChild); $(`.dl[data-id="${CSS.escape(data.id)}"]`).dataset.state = data.state; }
      else refreshDl();
    } else if (["done", "error", "paused"].includes(data.state)) refreshDl();
    if (data.state === "done") toast(`Saved on phone: ${dlName(data).title}`);
  } else if (type === "capture") openCapture(data);
  else if (type === "episodesProgress") { const el = document.getElementById("epprog"); if (el) el.textContent = `Reading season ${data.progress}…`; }
  else if ((type === "updates" || type === "install") && !data.req) {
    if (data.web) toast("StreamVault was updated. The new version shows the next time you open it.");
    else if (data.apk) toast(`Version ${data.apk.name} of the app is ready: Settings › Updates`);
  }
  else if (type === "probe" || type === "poster" || type === "episodes" || type === "updates" || type === "install") { const w = waiters[data.req]; delete waiters[data.req]; w && w(data); }
  else if (type === "browser") {
    if (data === "library") location.hash = "#/library";
    else if (data === false && current === "browse") view.innerHTML = `<div class="browse-ph">${I.globe}<p>Tap <b>Browse</b> below to go back to the site.</p></div>`;
  }
  else if (type === "browserPage") store.set("lastPage", data);
  else if (type === "resume") { afterPlay(); refreshDl(); }
  else if (type === "open") { linkCtx = null; openSite(data); }
  else if (type === "nav") location.hash = data;
};

// ---------------------------------------------------------------- boot
function boot() {
  document.body.insertAdjacentHTML("afterbegin", '<svg width="0" height="0" style="position:absolute"><defs><linearGradient id="half"><stop offset="50%" stop-color="#e8b04a"/><stop offset="50%" stop-color="transparent"/></linearGradient></defs></svg>');
  DB.load();
  Native.setConfig(JSON.stringify(DB.settings));
  loadDls();
  router();
  updateBadge();
  Native.ready();
}
boot();
