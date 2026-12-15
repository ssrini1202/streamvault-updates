/* StreamVault library: titles, episodes, ratings and settings, stored on the phone (library.json in app storage). */
"use strict";

const STATUSES = ["plan", "watching", "watched", "onhold", "dropped"];

const DB = {
  d: null,
  load() {
    let raw = Native.loadLibrary();
    try { this.d = raw ? JSON.parse(raw) : null; }
    catch {
      try { this.d = JSON.parse(Native.loadLibraryBackup()); Native.toast("Library file was damaged; restored yesterday's copy."); }
      catch { this.d = null; }
    }
    if (!this.d) this.d = { app: "StreamVault", version: 1, seq: 1, titles: [], episodes: [], settings: {} };
    this.d.settings ||= {};
  },
  save() { Native.saveLibrary(JSON.stringify(this.d)); },
  nextId() { return this.d.seq++; },
  today() { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; },

  // ---------- settings
  get settings() {
    return Object.assign({ site_url: "", site_name: "", default_quality: "1080", max_parallel: 2, audio_lang: "en", sub_lang: "en", subs: true }, this.d.settings);
  },
  setSettings(s) { Object.assign(this.d.settings, s); this.save(); },

  // ---------- titles
  clean(data, isNew) {
    const out = {};
    for (const [k, v0] of Object.entries(data)) {
      let v = v0;
      switch (k) {
        case "title": v = String(v || "").trim(); if (!v) throw new Error("Title is required"); break;
        case "kind": if (!["movie", "series"].includes(v)) throw new Error("bad type"); break;
        case "status": if (!STATUSES.includes(v)) throw new Error("bad status"); break;
        case "year": v = v === "" || v == null ? null : parseInt(v, 10) || null; break;
        case "rating": v = v === "" || v == null || v === 0 ? null : Math.max(0.5, Math.min(10, Math.round(Number(v) * 2) / 2)); break;
        case "favorite": v = !!v; break;
        case "rewatches": v = Math.max(0, parseInt(v, 10) || 0); break;
        case "genres": case "tags":
          if (typeof v === "string") v = v.split(",");
          v = [...new Set((v || []).map((s) => String(s).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
          break;
        case "poster": case "overview": case "source_url": case "notes": case "watched_at":
          v = v == null ? null : String(v).trim() || null; break;
        default: continue;
      }
      out[k] = v;
    }
    if (isNew && !out.title) throw new Error("Title is required");
    return out;
  },
  createTitle(data) {
    const c = this.clean(data, true);
    const now = Date.now();
    const t = { id: this.nextId(), kind: "movie", year: null, genres: [], tags: [], poster: null, overview: null, source_url: null, status: "plan",
      rating: null, favorite: false, rewatches: 0, notes: null, watched_at: null, ...c, added_at: now, updated_at: now };
    if (t.status === "watched" && !t.watched_at) t.watched_at = this.today();
    this.d.titles.push(t); this.save();
    return t;
  },
  updateTitle(id, data) {
    const t = this.title(id); if (!t) throw new Error("not found");
    const c = this.clean(data, false);
    if (c.status === "watched" && !t.watched_at && !("watched_at" in c)) c.watched_at = this.today();
    Object.assign(t, c, { updated_at: Date.now() }); this.save();
    return t;
  },
  deleteTitle(id) {
    this.d.titles = this.d.titles.filter((t) => t.id !== id);
    this.d.episodes = this.d.episodes.filter((e) => e.title_id !== id);
    this.save();
  },
  title(id) { return this.d.titles.find((t) => t.id === +id) || null; },
  episodesOf(id) { return this.d.episodes.filter((e) => e.title_id === +id).sort((a, b) => a.season - b.season || a.episode - b.episode); },
  decorate(t, dls) {
    const eps = this.d.episodes.filter((e) => e.title_id === t.id);
    return { ...t, ep_total: eps.length, ep_watched: eps.filter((e) => e.watched).length,
      dl_count: dls.filter((d) => d.title_id === t.id && d.state === "done").length };
  },
  list(F, dls) {
    const q = (F.q || "").trim().toLowerCase();
    let items = this.d.titles.filter((t) => {
      if (q) {
        const hay = [t.title, t.notes, t.overview, ...(t.genres || []), ...(t.tags || [])].join(" ").toLowerCase();
        if (!hay.includes(q) && String(t.year || "") !== q) return false;
      }
      if (F.kind && t.kind !== F.kind) return false;
      if (F.status && t.status !== F.status) return false;
      if (F.genre && !t.genres.includes(F.genre)) return false;
      if (F.tag && !t.tags.includes(F.tag)) return false;
      if (F.min_rating && !(t.rating >= +F.min_rating)) return false;
      if (F.favorite && !t.favorite) return false;
      if (F.unrated && t.rating != null) return false;
      return true;
    }).map((t) => this.decorate(t, dls));
    if (F.downloaded) items = items.filter((t) => t.dl_count);
    const key = { rating: "rating", title: "title", added: "added_at", updated: "updated_at", watched: "watched_at", year: "year" }[F.sort] || "updated_at";
    const dir = F.order === "asc" ? 1 : -1;
    items.sort((a, b) => {
      const x = a[key], y = b[key];
      if (x == null && y == null) return a.title.localeCompare(b.title);
      if (x == null) return 1;
      if (y == null) return -1;
      const c = typeof x === "string" ? x.localeCompare(y, undefined, { sensitivity: "base" }) : x - y;
      return c * dir || a.title.localeCompare(b.title);
    });
    return items;
  },
  facets() {
    const g = new Set(), tg = new Set();
    for (const t of this.d.titles) { t.genres.forEach((x) => g.add(x)); t.tags.forEach((x) => tg.add(x)); }
    const s = (a) => [...a].sort((x, y) => x.localeCompare(y, undefined, { sensitivity: "base" }));
    return { genres: s(g), tags: s(tg) };
  },

  // ---------- episodes
  addEpisodes(tid, season, start, end) {
    season = +season || 1; start = +start || 1; end = Math.max(start, +end || start);
    if (end - start > 500) throw new Error("That's a lot of episodes — add at most 500 at a time");
    for (let n = start; n <= end; n++) {
      if (!this.d.episodes.some((e) => e.title_id === tid && e.season === season && e.episode === n))
        this.d.episodes.push({ id: this.nextId(), title_id: tid, season, episode: n, name: null, watched: false, rating: null, source_url: null });
    }
    const t = this.title(tid);
    if (t) { t.kind = "series"; t.updated_at = Date.now(); }
    this.save();
  },
  episode(id) { return this.d.episodes.find((e) => e.id === +id) || null; },
  findEpisode(tid, season, ep) { return this.d.episodes.find((e) => e.title_id === tid && e.season === season && e.episode === ep) || null; },
  updateEpisode(id, data) {
    const e = this.episode(id); if (!e) return null;
    if ("watched" in data) e.watched = !!data.watched;
    if ("rating" in data) e.rating = data.rating == null || data.rating === "" ? null : Math.max(0.5, Math.min(10, Math.round(+data.rating * 2) / 2));
    if ("name" in data) e.name = data.name || null;
    if ("source_url" in data) e.source_url = data.source_url || null;
    const t = this.title(e.title_id);
    if (t) {
      t.updated_at = Date.now();
      if ("watched" in data && e.watched && t.status === "plan") t.status = "watching";
      const eps = this.episodesOf(t.id);
      if ("watched" in data && e.watched && eps.length && eps.every((x) => x.watched)) { t.status = "watched"; t.watched_at ||= this.today(); }
    }
    this.save();
    return e;
  },
  deleteEpisode(id) { this.d.episodes = this.d.episodes.filter((e) => e.id !== +id); this.save(); },

  // ---------- stats
  stats(dls) {
    const T = this.d.titles;
    const rated = T.filter((t) => t.rating != null);
    const hist = {}; for (let i = 1; i <= 10; i++) hist[i] = 0;
    rated.forEach((t) => hist[Math.max(1, Math.min(10, Math.ceil(t.rating)))]++);
    const gm = {};
    for (const t of T) for (const g of t.genres) {
      const e = (gm[g] ||= { n: 0, sum: 0, rated: 0 }); e.n++; if (t.rating != null) { e.sum += t.rating; e.rated++; }
    }
    const months = {};
    T.filter((t) => t.watched_at).forEach((t) => { const m = t.watched_at.slice(0, 7); months[m] = (months[m] || 0) + 1; });
    const done = dls.filter((d) => d.state === "done");
    return {
      n: T.length, movies: T.filter((t) => t.kind === "movie").length, series: T.filter((t) => t.kind === "series").length,
      watched: T.filter((t) => t.status === "watched").length, watching: T.filter((t) => t.status === "watching").length,
      plan: T.filter((t) => t.status === "plan").length, favs: T.filter((t) => t.favorite).length,
      rated: rated.length, avg_rating: rated.length ? rated.reduce((a, t) => a + t.rating, 0) / rated.length : null,
      hist, episodes_watched: this.d.episodes.filter((e) => e.watched).length,
      genres: Object.entries(gm).map(([genre, e]) => ({ genre, n: e.n, avg: e.rated ? e.sum / e.rated : null })).sort((a, b) => b.n - a.n).slice(0, 10),
      by_month: Object.entries(months).sort().slice(-12).map(([m, n]) => ({ m, n })),
      top: rated.slice().sort((a, b) => b.rating - a.rating || b.updated_at - a.updated_at).slice(0, 5).map((t) => this.decorate(t, dls)),
      downloads: { n: done.length, bytes: done.reduce((a, d) => a + (d.size > 0 ? d.size : 0), 0) },
    };
  },

  // ---------- backup
  exportAll() {
    return { app: "StreamVault", version: 1, exported_at: new Date().toISOString(), titles: this.d.titles, episodes: this.d.episodes, settings: this.d.settings };
  },
  importAll(data, replace) {
    if (!data || data.app !== "StreamVault") throw new Error("That file isn't a StreamVault backup");
    if (replace) { this.d.titles = []; this.d.episodes = []; }
    const map = {};
    for (const t of data.titles || []) {
      const id = this.nextId(); map[t.id] = id;
      this.d.titles.push({ genres: [], tags: [], favorite: false, rewatches: 0, ...t, id, added_at: t.added_at || Date.now(), updated_at: t.updated_at || Date.now() });
    }
    for (const e of data.episodes || []) {
      if (map[e.title_id]) this.d.episodes.push({ ...e, id: this.nextId(), title_id: map[e.title_id] });
    }
    if (replace && data.settings) this.d.settings = { ...data.settings };
    this.save();
    return (data.titles || []).length;
  },
};
