/* Shared storage. Uses a Firebase Realtime Database when config.js has an address, otherwise this browser only. */
const Store = (() => {
  const url = (window.GIM_CONFIG.databaseUrl || "").replace(/\/+$/, ""), LOCAL = "gim-state", PASS = "gim-pass";
  let state = {}, onChange = () => {}, status = url ? "connecting" : "local", ready = null;
  // Some browsers block saved data. Then it is kept in memory until the page closes.
  const mem = {};
  const ls = {
    get(k) { try { const v = localStorage.getItem(k); if (v !== null) return v; } catch (e) { /* blocked */ } return k in mem ? mem[k] : null; },
    set(k, v) { mem[k] = v; try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { /* blocked */ } }
  };
  const get = (o, p) => p.reduce((x, k) => (x == null ? x : x[k]), o);
  function setPath(path, value) {
    const p = path.split("/").filter(Boolean);
    if (!p.length) { state = value || {}; return; }
    let o = state; p.slice(0, -1).forEach(k => { if (!o[k] || typeof o[k] !== "object") o[k] = {}; o = o[k]; });
    if (value === null) delete o[p[p.length - 1]]; else o[p[p.length - 1]] = value;
  }
  const setStatus = s => { if (s !== status) { status = s; onChange(); } };
  function connect() {
    const es = new EventSource(url + "/state.json");
    es.addEventListener("put", e => { const m = JSON.parse(e.data); setPath(m.path, m.data); status = "live"; onChange(); });
    es.addEventListener("patch", e => { const m = JSON.parse(e.data); for (const k in m.data) setPath(m.path + "/" + k, m.data[k]); onChange(); });
    es.onopen = () => setStatus("live");
    es.onerror = () => { setStatus("offline"); if (es.readyState === 2) setTimeout(connect, 5000); };
    ["cancel", "auth_revoked"].forEach(t => es.addEventListener(t, () => { es.close(); setStatus("blocked"); }));
  }
  async function start(cb) {
    onChange = cb;
    if (!url) { try { state = JSON.parse(ls.get(LOCAL)) || {}; } catch (e) { state = {}; } return; }
    connect();
    try { ready = await (await fetch(url + "/ready.json")).json(); if (typeof ready !== "boolean") ready = false; } catch (e) { ready = null; }
  }
  async function patch(body) { return fetch(url + "/.json?print=silent", { method: "PATCH", body: JSON.stringify(body) }); }
  const gate = pass => ({ ["gate/" + pass]: { ".sv": "timestamp" } });
  // changes: {"path/in/state": value | null | {inc: n}}
  async function save(changes) {
    if (!url) {
      for (const k in changes) { const v = changes[k]; setPath(k, v && v.inc !== undefined ? (get(state, k.split("/")) || 0) + v.inc : v); }
      const kept = ls.set(LOCAL, JSON.stringify(state)); onChange(); return kept ? true : "memory";
    }
    const pass = ls.get(PASS); if (!pass) return "locked";
    const body = gate(pass);
    for (const k in changes) { const v = changes[k]; body[k ? "state/" + k : "state"] = v && v.inc !== undefined ? { ".sv": { increment: v.inc } } : v; }
    try { const r = await patch(body); if (r.ok) return true; if (r.status === 401 || r.status === 403) { ls.del(PASS); onChange(); return "denied"; } return "error"; } catch (e) { return "error"; }
  }
  async function unlock(pass) {
    if (!/^[A-Za-z0-9]{8,40}$/.test(pass)) return "Use 8 to 40 letters and numbers, with no spaces.";
    try {
      const body = gate(pass); if (!ready) { body.secret = pass; body.ready = true; }
      const r = await patch(body);
      if (!r.ok) return r.status === 401 || r.status === 403 ? "That passcode is not right." : "The database did not answer. Try again.";
      ready = true; ls.set(PASS, pass); onChange(); return true;
    } catch (e) { return "Could not reach the database. Check your connection."; }
  }
  // Imports made in this browser before the shared database was connected.
  function earlier() { if (!url) return null; try { const s = JSON.parse(ls.get(LOCAL)); return s && s.imports && Object.keys(s.imports).length ? s : null; } catch (e) { return null; } }
  return { start, save, unlock, earlier, lock() { ls.del(PASS); onChange(); }, get state() { return state; }, get status() { return status; }, get shared() { return !!url; }, get firstTime() { return ready === false; },
    get canEdit() { return !url || !!ls.get(PASS); } };
})();
