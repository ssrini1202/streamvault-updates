/* Stand-in for the Android bridge so the screens can be tried in a desktop browser. Not used on the phone. */
if (typeof window.Native === "undefined") {
  const ls = (k, v) => (v === undefined ? localStorage.getItem("mock." + k) : localStorage.setItem("mock." + k, v));
  const jobs = () => JSON.parse(ls("dls") || "[]");
  const setJobs = (j) => ls("dls", JSON.stringify(j));
  const emit = (t, d) => setTimeout(() => window.__svEmit && __svEmit(t, d), 30);
  window.Native = {
    ready() {}, loadLibrary: () => ls("lib"), loadLibraryBackup: () => null, saveLibrary: (j) => ls("lib", j),
    openBrowser(u) {
      window.__mockPage = u;
      setTimeout(() => {
        const v = document.querySelector("#view");
        if (!v || location.hash !== "#/browse") return;
        const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
        v.innerHTML = `<div class="card"><h3>Sites open only in the phone app</h3>
          <p class="muted small" style="margin-top:0">This is a screen preview in a desktop browser. A web page here can't open
          <b>${esc(u)}</b> or save its videos. Install StreamVault.apk on Android (or use the test phone) to browse and save for real.</p>
          <button class="btn pri block" id="mockcap">Try the Save sheet with a sample video</button>
          <button class="btn block" id="mockreset" style="margin-top:8px">Change the site address</button></div>`;
        v.querySelector("#mockcap").onclick = () => emit("capture", { page_url: u, page_title: "Sintel (2010) - Watch Online Free",
          poster: "", desc: "Sample capture for the preview.", media: [{ url: "https://example.test/master.m3u8", kind: "hls" }], subs: [] });
        v.querySelector("#mockreset").onclick = () => { location.hash = "#/settings"; };
      }, 50);
    },
    adblock: () => ls("ab") || JSON.stringify({ on: true, extra: "" }),
    hideBrowser() {}, browserUrl: () => window.__mockPage || "",
    probe(req, cap) {
      emit("probe", { req, items: [
        { url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8", kind: "hls", master: true, duration: 596.5, bw: 2149280,
          heights: [{ h: 1080, bw: 4000000 }, { h: 720, bw: 2149280 }, { h: 480, bw: 1000000 }], audios: [], subs: false },
        { url: "https://ads.example/ad.mp4", kind: "file", duration: 0, size: 900000 },
        { url: "https://x/manifest.mpd", kind: "dash", unsupported: "DASH streams (.mpd) can't be saved yet." }] });
    },
    startDownload(spec) {
      const j = JSON.parse(spec); j.id = "d" + Date.now(); j.state = "running"; j.progress = 0; j.created = Date.now();
      setJobs([j, ...jobs()]); emit("dl", j);
      let p = 0; const t = setInterval(() => {
        p += 0.2; const all = jobs(); const x = all.find((y) => y.id === j.id); if (!x) return clearInterval(t);
        if (p >= 1) { Object.assign(x, { state: "done", progress: 1, size: 52428800, duration: 596, file_uri: "content://mock/1", path: "Movies/StreamVault/" + j.folder + "/" + j.file_name + ".mp4" }); clearInterval(t); }
        else Object.assign(x, { progress: p, bytes: p * 5e7, speed: 1.2e6, eta: (1 - p) * 40 });
        setJobs(all); emit("dl", x);
      }, 700);
      return j.id;
    },
    pause(id) { const a = jobs(); const x = a.find((y) => y.id === id); if (x) x.state = "paused"; setJobs(a); },
    resume(id) { const a = jobs(); const x = a.find((y) => y.id === id); if (x) x.state = "queued"; setJobs(a); },
    remove(id) { setJobs(jobs().filter((y) => y.id !== id)); },
    relink() {}, downloads: () => JSON.stringify(jobs()), fileExists: () => true, setConfig() {},
    play(id, t) { alert("Would play " + t); }, takePlayed: () => null,
    cachePoster(req, url) { emit("poster", { req, value: "" }); },
    storage: () => JSON.stringify({ free: 25e9, total: 128e9 }),
    saveBackup: () => "Download/StreamVault/mock.json", openFirefox() { return true; }, toast(m) { console.log("toast", m); }, version: () => "dev",
  };
}
