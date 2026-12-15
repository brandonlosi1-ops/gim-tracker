/* All the maths, with no page code. Data comes from the /data folder. */
const Core = (() => {
  let D = {}, bySlug = {}, byLower = {}, sufRe, same = {}, keep = {}, recipes = {}, usedIn = {}, sections = [], gearSources = {}, finished = {}, partOf = {}, countsAs = {};
  const HOLDERS = ["p1", "p2", "p3", "p4", "p5", "gs"], PLAYERS = HOLDERS.slice(0, 5);
  const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  function init(data) {
    D = data; const v = D.variants;
    sufRe = new RegExp("\\s*\\((?:" + v.suffixes + ")\\)$", "i");
    same = v.same; keep = {}; v.keep.forEach(k => keep[k.toLowerCase()] = k); recipes = v.made; finished = v.finished; partOf = {};
    for (const f in finished) for (const k in finished[f].parts) (partOf[k] = partOf[k] || []).push(f);
    bySlug = {}; byLower = {}; usedIn = {};
    for (const n in D.items) { bySlug[slug(n)] = n; byLower[n.toLowerCase()] = n; }
    for (const p in recipes) for (const part in recipes[p]) (usedIn[part] = usedIn[part] || []).push([p, recipes[p][part]]);
    countsAs = {}; for (const i in D.items) countsAs[i] = (usedIn[i] || []).concat((v.upgraded[i] || []).filter(p => !(usedIn[i] || []).some(u => u[0] === p)).map(p => [p, 1]));
    const R = D.raids;
    sections = [
      ["cox", "Chambers of Xeric", ["cox", "coxcm"]], ["tob", "Theatre of Blood", ["tob", "tobhm"]],
      ["toa", "Tombs of Amascut", ["toa"]], ["tfa", "The Fractured Archive", ["tfa"]]
    ].map(([id, name, raids]) => ({ id, name, category: "Raids", raids, quest: R[raids[0]].quest, items: R[raids[0]].log }))
      .concat(D.bosses.map(b => ({ id: b.id, name: b.name, category: b.category, boss: b, quest: b.quest, slayer: b.slayer, note: b.note, items: b.drops.map(d => d.item) })));
    gearSources = {};
    for (const s of sections) {
      for (const i of s.items) (gearSources[i] = gearSources[i] || []).push(s.id);
      s.items = finishedOnly(s.items);
    }
  }

  // Swaps pieces for what they make. If a boss also drops a piece only one item uses (a hilt), shared pieces (godsword shards) are listed under that item only.
  function finishedOnly(items) {
    const isPart = i => D.items[i].type === "part", own = new Set(items.filter(i => isPart(i) && partOf[i].length === 1).map(i => partOf[i][0]));
    return [...new Set(items.flatMap(i => { if (!isPart(i)) return [i]; const some = partOf[i].filter(f => own.has(f)); return some.length ? some : partOf[i]; }))];
  }

  // ---- names and imports
  function canon(name) {
    let n = name.replace(/\s+/g, " ").trim();
    for (;;) {
      const l = n.toLowerCase();
      if (keep[l]) return keep[l];
      if (same[l]) return same[l];
      const m = n.replace(sufRe, "");
      if (m === n) break; n = m;
    }
    n = n.replace(/ (0|25|50|75|100)$/, "");
    return same[n.toLowerCase()] || n;
  }
  const known = name => byLower[canon(name).toLowerCase()] || null;
  function parseExport(text) {
    const items = {}, found = []; let rows = 0, bad = 0;
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      let c = line.split("\t");
      if (c.length < 3) { const m = line.match(/^\s*"?(\d+)"?\s*[,;]\s*"?(.*?)"?\s*[,;]\s*"?(\d+)"?\s*$/); c = m ? m.slice(1) : c; }
      if (/item id/i.test(c[0])) continue;
      const q = parseInt(String(c[2] || "").replace(/[^\d-]/g, ""), 10);
      if (c.length < 3 || !c[1].trim() || !(q >= 0)) { bad++; continue; }
      rows++;
      const n = known(c[1]);
      if (n && q > 0) { items[slug(n)] = (items[slug(n)] || 0) + q; found.push({ raw: c[1].trim(), item: n, qty: q }); }
    }
    return { items, found, rows, bad };
  }

  // ---- ownership
  // "bis" or "other". The team can move an item; otherwise the data decides. Only normal gear is sorted.
  const group = (state, item) => D.items[item].type !== "gear" ? "bis" : (state.cats || {})[slug(item)] || (D.items[item].bis ? "bis" : "other");
  function ownership(state, bisOnly) {
    const raw = {}, imp = {}, man = {};
    for (const h of HOLDERS) {
      raw[h] = {}; imp[h] = {}; man[h] = {};
      const i = ((state.imports || {})[h] || {}).items || {}, m = (state.manual || {})[h] || {};
      for (const s in i) if (bySlug[s]) raw[h][bySlug[s]] = imp[h][bySlug[s]] = i[s];
      for (const s in m) if (bySlug[s] && m[s]) { man[h][bySlug[s]] = m[s]; raw[h][bySlug[s]] = Math.max(0, (raw[h][bySlug[s]] || 0) + m[s]); }
    }
    const count = (h, item) => (raw[h][item] || 0) + (finished[item] ? finished[item].also.reduce((t, p) => t + (raw[h][p] || 0), 0) : 0) + countsAs[item].reduce((t, [p, n]) => t + (raw[h][p] || 0) * n, 0);
    const cache = {};
    const total = item => cache[item] ?? (cache[item] = HOLDERS.reduce((t, h) => t + count(h, item), 0));
    const sets = (state.settings || {}).goal || 5; // how many full sets the group wants unless an item has its own number
    const baseGoal = item => (D.items[item].goal ?? 1) * sets;
    const goal = item => (state.goals || {})[slug(item)] ?? baseGoal(item); // 0 means done, no more wanted
    const lacking = item => bisOnly && group(state, item) !== "bis" ? 0 : Math.max(0, goal(item) - total(item));
    let B; const build = () => B || (B = builds(raw, lacking, total, f => group(state, f) === "bis"));
    // a piece is needed as often as the unfinished items call for it
    const need = item => Math.max(D.items[item].type === "part" ? 0 : lacking(item), partOf[item] ? build().short[item] || 0 : 0);
    const parts = item => finished[item] ? build().items[item] || null : null;
    const progress = item => { const g = goal(item); return lacking(item) ? Math.min(1, (total(item) + (parts(item) ? parts(item).done : 0)) / g) : 1; };
    return { raw, imp, man, count, total, goal, baseGoal, sets, need, lacking, parts, progress };
  }
  // Hands out loose pieces one copy at a time, best-in-slot items first and then the copy closest to done, so a piece is never counted twice.
  function builds(raw, lacking, total, first) {
    const sum = i => HOLDERS.reduce((t, h) => t + (raw[h][i] || 0), 0), loose = {}, half = {}, short = {}, items = {};
    for (const k in partOf) loose[k] = sum(k);
    for (const p in D.variants.halfway) half[p] = sum(p);
    const open = Object.keys(finished).filter(f => lacking(f)).map(f => {
      const P = finished[f].parts;
      items[f] = { left: lacking(f), done: 0, ready: 0, next: null, size: Object.values(P).reduce((a, b) => a + b, 0), short: {} };
      return { f, P, it: items[f], own: total(f), first: first(f) ? 1 : 0, halves: Object.keys(half).filter(p => D.variants.halfway[p].includes(f)).sort((a, b) => Object.keys(recipes[b]).length - Object.keys(recipes[a]).length) };
    });
    const look = o => {
      const via = o.halves.find(p => half[p] > 0), got = {}; let n = 0;
      for (const k in o.P) { got[k] = Math.min(o.P[k], (via && recipes[via][k] || 0) + loose[k]); n += got[k]; }
      return { o, via, got, n, f: n / o.it.size };
    };
    for (;;) {
      let best = null;
      for (const o of open) if (o.it.left) { const c = look(o); if (c.n && (!best || o.first > best.o.first || (o.first === best.o.first && (c.f > best.f || (c.f === best.f && o.own < best.o.own))))) best = c; }
      if (!best) break;
      const { o, via, got } = best; o.it.left--; o.own++; o.it.done += best.f;
      for (const k in got) loose[k] -= Math.max(0, got[k] - (via && recipes[via][k] || 0));
      if (via) half[via]--;
      const lack = {}; for (const k in o.P) if (o.P[k] > got[k]) { lack[k] = o.P[k] - got[k]; o.it.short[k] = (o.it.short[k] || 0) + lack[k]; }
      if (best.n === o.it.size) o.it.ready++; else if (!o.it.next) o.it.next = { have: best.n, got, lack, via };
    }
    for (const o of open) {
      for (const k in o.P) if (o.it.left) o.it.short[k] = (o.it.short[k] || 0) + o.P[k] * o.it.left;
      if (!o.it.next && o.it.left) o.it.next = { have: 0, got: {}, lack: { ...o.P } };
      for (const k in o.it.short) short[k] = (short[k] || 0) + o.it.short[k];
    }
    return { items, short };
  }
  const counts = (state, item) => { const t = D.items[item].type; return t === "gear" || t === "part" || !!((state.settings || {}).count || {})[t]; };

  // ---- drop rates: "1/512", "2x1/1,024", "1/100*62/128"
  function parseRate(s) {
    return String(s).split("*").reduce((p, part) => {
      const m = part.replace(/,/g, "").match(/^\s*(?:([\d.]+)x)?([\d.]+)\/([\d.]+)\s*$/i);
      if (!m) return NaN;
      const one = Math.min(1, m[2] / m[3]);
      return p * (m[1] ? 1 - Math.pow(1 - one, +m[1]) : one);
    }, 1);
  }
  const bossKph = (b, state, wom) => (state.rates || {})[b.id] || womKph(b, wom);
  const womKph = (b, wom) => (b.wom && wom && wom[b.wom]) || b.kph;
  function bossSource(b, state, wom) {
    const sets = {}; for (const k in b.sets || {}) sets[k] = parseRate(b.sets[k]);
    return { id: b.id, name: b.name, kph: bossKph(b, state, wom), unit: b.unit, slayer: b.slayer, quest: b.quest, sets, drops: b.drops.map(d => ({ item: d.item, set: d.set, p: d.set ? sets[d.set] : parseRate(d.rate), rate: d.rate || b.sets[d.set] + " for any missing piece" })) };
  }

  // ---- raids
  function raidSetup(id, state, o = {}) {
    const r = D.raids[id], sel = (state.raidSel || {})[id] || {};
    let team = +(o.team || sel.team || 5); if (!r.teams.includes(team)) team = r.teams[r.teams.length - 1];
    const inv = r.formula === "toa" ? Math.min(600, Math.max(150, +(o.inv || sel.inv || r.invocation))) : null;
    const key = id + "_" + team + (inv ? "_" + inv : ""), saved = (state.raids || {})[key] || {};
    let defPts = r.points ? r.points[team] : null;
    if (inv) defPts = Math.round(defPts * (1 + 0.004 * inv) / 2.2 / 100) * 100; // monsters gain 0.4% health per level
    const minutes = saved.m || r.minutes[team], points = saved.pts || defPts, total = (points || 0) * team;
    let uniques, weights = r.weights;
    if (r.formula === "points") uniques = Math.min(total / r.pointsPerPercent, r.maxPercent * r.maxRolls) / 100;
    else if (r.formula === "toa") {
      const L = inv <= 310 ? inv : inv <= 430 ? 310 + (inv - 310) / 3 : 350 + (inv - 430) / 6;
      uniques = Math.min(total / (10500 - 20 * L), r.maxPercent) / 100; weights = toaWeights(r, inv);
    } else uniques = parseRate(r.teamRate[team]);
    const sum = Object.values(weights).reduce((a, b) => a + b, 0), all = p => 1 - Math.pow(1 - p, team), sets = {};
    for (const k in r.sets || {}) sets[k] = all(parseRate(r.sets[k]));
    const drops = Object.keys(weights).map(i => ({ item: i, p: uniques * weights[i] / sum, unique: true }))
      .concat(r.perPlayer.map(d => ({ item: d.item, set: d.set, p: d.set ? sets[d.set] : all(parseRate(d.rate)) })));
    return { id, key, name: r.name, short: r.short, raid: r, team, inv, minutes, points, defPts, defMin: r.minutes[team], saved: !!(saved.m || saved.pts), uniques, kph: 60 / minutes, unit: "raid", quest: r.quest, sets, drops,
      uniquesPerPersonHour: uniques * 60 / minutes / team, pointsPerHour: points ? points * 60 / minutes : null };
  }
  function toaWeights(r, inv) {
    const T = r.weightsByLevel; if (inv <= T[0].level) return T[0].weights;
    for (let i = 1; i < T.length; i++) if (inv <= T[i].level || i === T.length - 1) {
      const a = T[i - 1], b = T[i], f = Math.min(1, (inv - a.level) / (b.level - a.level)), o = {};
      const s = w => Object.values(w).reduce((x, y) => x + y, 0);
      for (const k in a.weights) o[k] = (1 - f) * a.weights[k] / s(a.weights) + f * b.weights[k] / s(b.weights);
      return o;
    }
  }
  const allSources = (state, wom) => D.bosses.map(b => bossSource(b, state, wom)).concat(Object.keys(D.raids).map(id => raidSetup(id, state)));

  // ---- time to get
  function expectedKills(src, d, n, need) {
    if (d.set) { const left = src.drops.filter(x => x.set === d.set && (x.item === d.item || need(x.item) > 0)).length; return (left + 1) / 2 / d.p + (n - 1) / d.p; }
    return n / d.p;
  }
  // Fastest way to get every copy still wanted. Finished items add up their pieces, and pieces from one boss are hunted together.
  function ranking(state, wom, own) {
    const best = {}, quick = {}, need = own.need, rows = [];
    for (const src of allSources(state, wom)) for (const d of src.drops) {
      if (partOf[d.item] && d.p > 0) { const h = 1 / d.p / src.kph; if (!quick[d.item] || h < quick[d.item].h) quick[d.item] = { h, src, d }; }
      const n = own.lacking(d.item); if (D.items[d.item].type === "part" || !n || !counts(state, d.item) || !(d.p > 0)) continue;
      const kills = expectedKills(src, d, n, need), hours = kills / src.kph;
      if (!best[d.item] || hours < best[d.item].hours) best[d.item] = { item: d.item, src, kills, hours, need: n, rate: d.rate };
    }
    for (const f in finished) {
      const b = own.parts(f); if (!b || !Object.keys(b.short).length) continue;
      const by = {}; let ok = true;
      for (const k in b.short) { const q = quick[k]; if (!q) { ok = false; break; } (by[q.src.id] = by[q.src.id] || { src: q.src, list: [] }).list.push([q.d, b.short[k]]); }
      if (!ok) continue;
      const from = Object.values(by).map(g => { const kills = grind(g.list, 2000).avg; return { src: g.src, kills, hours: kills / g.src.kph }; }).sort((a, b) => b.hours - a.hours);
      rows.push({ item: f, src: from[0].src, from, kills: from.reduce((t, x) => t + x.kills, 0), hours: from.reduce((t, x) => t + x.hours, 0), need: own.goal(f) - own.total(f), short: b.short });
    }
    return Object.values(best).concat(rows).sort((a, b) => a.hours - b.hours);
  }
  function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const simCache = {};
  // Plays the grind `runs` times until nothing is missing; returns kills (average and 80% luck).
  function simulate(src, state, own, runs = 2000) {
    return grind(src.drops.map(d => [d, own.need(d.item)]).filter(([d, n]) => n && counts(state, d.item) && d.p > 0), runs);
  }
  function grind(list, runs) {
    const solo = [], sets = {}; let floor = 0;
    for (const [d, n] of list) {
      if (d.set) (sets[d.set] = sets[d.set] || { p: d.p, n: 0 }).n += n;
      else if (d.p >= 0.5) floor = Math.max(floor, n / d.p); else solo.push([d.p, n]);
    }
    const groups = solo.concat(Object.values(sets).map(s => [s.p, s.n]));
    if (!groups.length) return { avg: floor, p80: floor };
    const key = JSON.stringify([groups, floor, runs]); if (simCache[key]) return simCache[key];
    const rand = rng(12345), res = new Float64Array(runs);
    for (let r = 0; r < runs; r++) {
      const left = groups.map(g => g[1]); let kills = 0, open = groups.length;
      while (open) {
        let tot = 0; for (let i = 0; i < left.length; i++) if (left[i]) tot += groups[i][0];
        kills += tot >= 1 ? 1 : Math.max(1, Math.ceil(Math.log(1 - rand()) / Math.log(1 - tot)));
        let x = rand() * tot; let pick = -1;
        for (let i = 0; i < left.length; i++) if (left[i]) { pick = i; x -= groups[i][0]; if (x <= 0) break; }
        if (!--left[pick]) open--;
      }
      res[r] = Math.max(kills, floor);
    }
    res.sort();
    return simCache[key] = { avg: res.reduce((a, b) => a + b, 0) / runs, p80: res[Math.floor(runs * 0.8)] };
  }

  // ---- gear planner
  const SLOTS = ["head", "cape", "neck", "ammo", "weapon", "body", "shield", "legs", "hands", "feet", "ring", "special"];
  const noBuild = /^Masori .*\(f\)$/; // also needs armadylean plates, so never assumed
  const easyPart = { "Dragon defender": 1 }; // anyone can get one, so it never blocks or uses up a build
  function ladder(bossId, setup, slot, opt) {
    const G = D.gear, list = (setup.slots[slot] || []).concat(G.fallback[setup.style][slot] || []), seen = {};
    return list.filter(i => !seen[i] && (seen[i] = 1) && (opt.task || !G.onTaskOnly.includes(i)) && (G.undead.includes(bossId) || !G.undeadOnly.includes(i)));
  }
  function makePool(own, extra) {
    const pool = {}, mine = {};
    for (const h of HOLDERS) for (const i in own.raw[h]) {
      if (D.items[i].trade || h === "gs") pool[i] = (pool[i] || 0) + own.raw[h][i];
      else { (mine[h] = mine[h] || {})[i] = own.raw[h][i]; if (usedIn[i]) pool[i] = (pool[i] || 0) + own.raw[h][i]; }
    }
    if (extra) pool[extra] = (pool[extra] || 0) + 1;
    return { pool, mine };
  }
  const infinite = i => D.items[i].slot === "ammo"; // ammunition is a stack, so one stack is enough to share
  function take(P, player, item) {
    const it = D.items[item];
    if ((P.mine[player] || {})[item] > 0) return "own";
    if ((it.trade || !usedIn[item]) && P.pool[item] > 0) { if (!infinite(item)) P.pool[item]--; return "own"; }
    const r = recipes[item], parts = Object.keys(r || {}).filter(k => !easyPart[k]);
    if (r && !noBuild.test(item) && parts.every(k => (P.pool[k] || 0) >= r[k])) { for (const k of parts) P.pool[k] -= r[k]; return "build"; }
    return null;
  }
  // order: player ids, best gear first. pick: {player: setup index} when the boss needs only one style.
  function plan(bossId, order, own, opt = {}) {
    const g = D.gear.bosses[bossId], P = makePool(own, opt.extra);
    return order.map(player => {
      const have = {}, setups = g.switches ? g.setups : [g.setups[(opt.pick || {})[player] || 0]];
      return { player, setups: setups.map(setup => {
        const out = { name: setup.name, style: setup.style, slots: {} }; let twoH = false, weapon = null;
        for (const slot of ["weapon"].concat(SLOTS.filter(s => s !== "weapon"))) {
          if (slot === "shield" && twoH) { out.slots.shield = { twoH: true }; continue; }
          const L = ladder(bossId, setup, slot, opt); let got = null;
          for (let i = 0; i < L.length; i++) {
            const it = L[i], req = D.gear.needsWeapon[it];
            if (req && !req.includes(weapon)) continue;
            if (slot === "special" && it === weapon) continue;
            const how = have[it] || take(P, player, it);
            if (how) { have[it] = how; got = { item: it, rank: i, how }; break; }
          }
          out.slots[slot] = got ? Object.assign(got, { best: L[0] }) : { best: L[0], none: true };
          if (slot === "weapon" && got) { weapon = got.item; twoH = D.items[got.item].slot === "2h"; }
        }
        return out;
      }) };
    });
  }
  const rank = s => s.twoH ? 0 : s.none ? 999 : s.rank;
  function upgraded(before, after) {
    let n = 0;
    before.forEach((p, i) => { if (p.setups.some((s, j) => Object.keys(s.slots).some(k => !after[i].setups[j].slots[k].twoH && !s.slots[k].twoH && rank(after[i].setups[j].slots[k]) < rank(s.slots[k])))) n++; });
    return n;
  }
  function hoursForOne(item, srcs, own) {
    let best = null;
    for (const s of srcs) for (const d of s.drops) if (d.item === item && d.p > 0) { const h = expectedKills(s, d, 1, own.need) / s.kph; if (!best || h < best.hours) best = { hours: h, from: s.name }; }
    if (best) return best;
    const r = recipes[item]; if (!r) return null;
    let hours = 0; const from = [];
    for (const k in r) {
      const have = HOLDERS.reduce((t, h) => t + (own.raw[h][k] || 0), 0), lack = r[k] - have;
      if (lack > 0) { const b = hoursForOne(k, srcs, own); if (!b) return null; hours += b.hours * lack; if (!from.includes(b.from)) from.push(b.from); }
    }
    return { hours, from: from.join(" + ") || "parts you own" };
  }
  function upgrades(bossIds, order, own, opt, srcs) {
    const res = {};
    for (const id of bossIds) {
      const base = plan(id, order, own, opt), g = D.gear.bosses[id], cand = new Set();
      const setups = g.switches ? g.setups : order.map(p => g.setups[(opt.pick || {})[p] || 0]);
      for (const s of setups) for (const slot of SLOTS) ladder(id, s, slot, opt).forEach(i => cand.add(i));
      for (const i of cand) {
        if (infinite(i) || (!gearSources[i] && !recipes[i])) continue;
        const n = upgraded(base, plan(id, order, own, Object.assign({}, opt, { extra: i })));
        if (n) { const r = res[i] = res[i] || { item: i, players: 0, bosses: 0, sum: 0 }; r.players = Math.max(r.players, n); r.bosses++; r.sum += n; }
      }
    }
    return Object.values(res).map(r => Object.assign(r, hoursForOne(r.item, srcs, own))).filter(r => r.hours > 0)
      .sort((a, b) => a.hours / a.sum - b.hours / b.sum);
  }
  return { init, canon, known, slug, parseExport, ownership, counts, parseRate, bossSource, bossKph, womKph, raidSetup, allSources, ranking, simulate, expectedKills, plan, upgrades, ladder, SLOTS, HOLDERS, PLAYERS,
    get data() { return D; }, get sections() { return sections; }, name: s => bySlug[s], recipes: () => recipes, finished: i => finished[i], partOf: i => partOf[i] || [], group, usedIn: i => countsAs[i] || [] };
})();
if (typeof module !== "undefined") module.exports = Core;
