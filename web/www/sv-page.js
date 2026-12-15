/* Injected by StreamVault into the site's pages (main frame) to read and drive episode lists.
   Generic: it looks for a season picker, a list of "Episode N" items and a Play/Watch button. Not a site-specific scraper. */
window.__sv = window.__sv || (function () {
  const EP = /^(?:episode|ep\.?|e)\s*0*(\d{1,4})\b[\s:.\-–—|]*(.*)$/i;
  const SE = /^s(?:eason)?\s*0*(\d{1,3})\s*[\s:.\-–—|]*e(?:pisode)?\s*0*(\d{1,4})\b[\s:.\-–—|]*(.*)$/i;
  const NUM = /^0*(\d{1,4})(?:\s*[.:\-–—|]\s*|\s+)?(.*)$/;
  const SEASON = /^season\s*0*(\d{1,3})\b/i;
  const PLAY = /^(?:[▶►⏵]\s*)?(?:play(?:\s+now|\s+movie|\s+episode|\s+s\d+.*)?|watch(?:\s+now|\s+movie|\s+online|\s+episode)?|stream(?:\s+now)?|start watching|resume)\s*$/i;

  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
  const text = (e) => (e.innerText || e.textContent || "").trim().replace(/\s+/g, " ");
  const firstLine = (e) => (e.innerText || e.textContent || "").trim().split("\n").map((s) => s.trim()).filter(Boolean);
  const clickable = (e) => e.closest("a,button,[role=button],[role=option],[role=tab],li,[onclick],[tabindex]") ||
    (getComputedStyle(e).cursor === "pointer" ? e : null);

  function seasonControl() {
    const sel = [...document.querySelectorAll("select")].find((s) => vis(s) && [...s.options].filter((o) => SEASON.test(o.text.trim())).length >= 1);
    if (sel) {
      const list = [...sel.options].map((o, i) => { const m = o.text.trim().match(SEASON); return m ? { n: +m[1], label: o.text.trim(), i } : null; }).filter(Boolean);
      const cur = (sel.selectedOptions[0] && sel.selectedOptions[0].text.trim().match(SEASON)) || null;
      return { type: "select", el: sel, list, cur: cur ? +cur[1] : null };
    }
    const tabs = [];
    const seen = new Set();
    document.querySelectorAll("a,button,[role=tab],[role=button],[role=option],li").forEach((e) => {
      if (!vis(e)) return;
      const t = text(e);
      const m = t.length < 40 && t.match(SEASON);
      if (!m || seen.has(+m[1])) return;
      seen.add(+m[1]);
      const on = e.getAttribute("aria-selected") === "true" || /\b(active|selected|current)\b/i.test(e.className);
      tabs.push({ n: +m[1], label: t, el: e, on });
    });
    if (tabs.length >= 1) return { type: "tabs", list: tabs, cur: (tabs.find((x) => x.on) || {}).n || null };
    return null;
  }

  function episodes() {
    const out = [], used = new Set();
    const nodes = document.querySelectorAll("a,button,li,[role=button],[role=option],[onclick],div,span,p,h3,h4");
    for (const e of nodes) {
      if (!vis(e)) continue;
      const lines = firstLine(e);
      if (!lines.length || lines[0].length > 120) continue;
      let m = lines[0].match(SE), n = null, name = "";
      if (m) { n = +m[2]; name = m[3]; }
      else if ((m = lines[0].match(EP))) { n = +m[1]; name = m[2] || lines[1] || ""; }
      if (n == null) continue;
      const c = clickable(e);
      if (!c || used.has(c)) continue;
      // keep the smallest element that still holds the whole label
      if (c.querySelectorAll("a,button,[role=button],li").length > 3) continue;
      used.add(c);
      out.push({ n, name: name.replace(/^[\s:.\-–—|]+/, "").slice(0, 100), el: c });
    }
    // number-only lists ("1 2 3 …") under an "Episodes" heading
    if (out.length < 2 && /\bepisodes?\b/i.test(document.body.innerText)) {
      const groups = new Map();
      document.querySelectorAll("a,button,li,[role=button]").forEach((e) => {
        if (!vis(e)) return;
        const t = text(e);
        if (!/^\d{1,4}$/.test(t)) return;
        const p = e.parentElement;
        if (!groups.has(p)) groups.set(p, []);
        groups.get(p).push({ n: +t, name: "", el: e });
      });
      for (const g of groups.values()) if (g.length >= 3 && g.length > out.length) { out.length = 0; out.push(...g); }
    }
    // one item per number, in order
    const by = new Map();
    out.forEach((x) => { if (!by.has(x.n)) by.set(x.n, x); });
    return [...by.values()].sort((a, b) => a.n - b.n);
  }

  function playButton() {
    return [...document.querySelectorAll("a,button,[role=button]")].find((e) => vis(e) && PLAY.test(text(e) || e.getAttribute("aria-label") || ""));
  }

  function setSelect(sel, idx) {
    const v = sel.options[idx].value;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
    setter.call(sel, v);
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }

  return {
    scan() {
      const sc = seasonControl();
      const eps = episodes();
      const body = (document.body.innerText || "").slice(0, 20000);
      return JSON.stringify({
        url: location.href,
        seasons: sc ? sc.list.map((x) => ({ n: x.n, label: x.label })) : [],
        season: sc ? sc.cur : null,
        eps: eps.map((x) => ({ n: x.n, name: x.name })),
        play: !!playButton(),
        seriesHint: /\b\d+\s+seasons?\b|\bseason\s+\d+\b|\bepisodes?\b/i.test(body) || /\/(tv|series|show|shows|anime)\//i.test(location.pathname),
      });
    },
    season(n) {
      const sc = seasonControl();
      if (!sc) return "none";
      if (sc.cur === +n) return "same";
      const it = sc.list.find((x) => x.n === +n);
      if (!it) return "missing";
      if (sc.type === "select") setSelect(sc.el, it.i); else it.el.click();
      return "changed";
    },
    episode(n) {
      const it = episodes().find((x) => x.n === +n);
      if (!it) return "missing";
      it.el.scrollIntoView({ block: "center" });
      it.el.click();
      return "clicked";
    },
    play() { const b = playButton(); if (!b) return "none"; b.click(); return "clicked"; },
    pause() { document.querySelectorAll("video").forEach((v) => { try { v.pause(); } catch (e) {} }); return "ok"; },
    /** Where the player is, so the app can tap it (players inside frames from other sites can't be clicked from here). */
    player() {
      let best = null, area = 0;
      document.querySelectorAll("iframe,video").forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.width < 120 || r.height < 80) return;
        if (r.width * r.height > area) { area = r.width * r.height; best = e; }
      });
      if (!best) return "";
      best.scrollIntoView({ block: "center" });
      const r = best.getBoundingClientRect();
      return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2, vw: innerWidth });
    },
  };
})();
