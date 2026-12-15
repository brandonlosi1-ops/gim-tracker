/* Draws the pages and handles clicks. Maths is in core.js, saving is in store.js. */
(() => {
  const $ = s => document.querySelector(s), main = $("#main"), dlg = $("#dlg");
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PAGES = [["items", "Items"], ["time", "Time to get"], ["raids", "Raids"], ["gear", "Gear"], ["team", "Team & import"]];
  const ui = { q: "", tab: "bis", timeAll: false, show: "all", boss: "", player: "", extras: false, rankAll: false, gearBoss: "vardorvis", size: 5, task: false, pick: {}, impWho: "p1", allUp: null, dlgItem: null, text: "", impMsg: "" };
  let wom = null, own = null, ownBis = null, page = "items", pending = false, pressing = false;
  const S = () => Store.state, I = n => Core.data.items[n];
  const name = h => h === "gs" ? "Group Storage" : ((S().names || {})[h] || "Player " + h[1]);
  const fmt = (n, d = 1) => n == null || !isFinite(n) ? "–" : n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 0 : d });
  const hrs = h => h == null || !isFinite(h) ? "–" : h < 1 ? Math.max(1, Math.round(h * 60)) + " min" : fmt(h) + " h";
  const wikiPath = s => encodeURIComponent(s.replace(/ /g, "_")).replace(/%2F/g, "/");
  const img = n => `https://oldschool.runescape.wiki/images/${wikiPath((I(n) || {}).icon || n)}.png`;
  const icon = (n, cls = "", qty) => `<span class="ic ${cls}">${qty ? `<em>${qty > 99999 ? Math.floor(qty / 1000) + "K" : qty}</em>` : ""}<img loading="lazy" alt="" src="${esc(img(n))}"></span>`;
  const btn = n => `<button class="link" data-act="item" data-v="${esc(n)}">${esc(n)}</button>`;
  const reqTags = s => (s.slayer ? `<span class="tag sl">Slayer ${s.slayer}</span> ` : "") + (s.quest ? `<span class="tag q">${esc(s.quest)}</span>` : "");
  const opt = (v, t, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${esc(t)}</option>`;
  const order = () => { const o = (S().order || "").split(",").filter(p => Core.PLAYERS.includes(p)); return o.concat(Core.PLAYERS.filter(p => !o.includes(p))); };
  const ed = () => Store.canEdit ? "" : " disabled";
  let tt; const toast = m => { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 3500); };

  async function save(changes, ok) {
    if (!Store.canEdit) return unlockDialog();
    const r = await Store.save(changes);
    if (r === true) { if (ok) toast(ok); return true; }
    if (r === "memory") { toast((ok ? ok + ". " : "") + "Your browser is blocking saved data, so this is lost when you close the page."); return true; }
    if (r === "locked" || r === "denied") unlockDialog(r === "denied" ? "The saved passcode was not accepted. Enter it again." : "");
    else toast("Could not save. Check your connection and try again.");
    return false;
  }
  function unlockDialog(msg = "") {
    ui.dlgItem = null;
    dlg.innerHTML = `<h2>${Store.firstTime ? "Choose the team passcode" : "Unlock editing"}</h2><p>${Store.firstTime ? "Pick 8 to 40 letters and numbers. Share it with your team. Anyone can view the site, but changes need this passcode." : "Enter the team passcode. This browser will remember it."}</p>
      <form data-form="unlock" class="row"><label class="f">Passcode<input name="pass" type="password" autocomplete="off" required autofocus></label><button class="main">${Store.firstTime ? "Set passcode" : "Unlock"}</button><button type="button" data-act="close">Cancel</button></form><p class="bad" id="perr">${esc(msg)}</p>`;
    if (!dlg.open) dlg.showModal();
  }

  // ---------- items
  const visible = i => Core.counts(S(), i) || ui.extras;
  function progress(items) { const c = [...new Set(items)].filter(i => Core.counts(S(), i)), d = c.filter(i => own.total(i) >= own.goal(i)).length; return { d, n: c.length, pct: c.length ? Math.floor(100 * c.reduce((t, i) => t + own.progress(i), 0) / c.length + 1e-9) : 0 }; }
  // "1/3 parts. Have: ... Need: ..." for the next copy of an item that is built from pieces
  const partList = o => Object.keys(o).filter(k => o[k] > 0).map(k => (o[k] > 1 ? o[k] + " × " : "") + btn(k)).join(", ");
  function partLine(i) {
    const b = own.parts(i); if (!b) return "";
    const x = b.next, half = x && x.via ? ` (as ${esc(x.via)})` : "";
    return `<div class="small parts">${b.ready ? `<div class="good">${b.ready > 1 ? b.ready + " more are" : "One more is"} ready to make</div>` : ""}${x ? `${b.size > 1 ? `<div><b class="num">${x.have}/${b.size}</b> parts for the next one</div>` : ""}${x.have ? `<div>Have: ${partList(x.got)}${half}</div>` : ""}<div>Need: ${partList(x.lack)}</div>` : ""}</div>`;
  }
  function itemCard(i) {
    const t = own.total(i), g = own.goal(i), who = Core.HOLDERS.filter(h => own.count(h, i)), man = Core.HOLDERS.some(h => own.man[h][i] || Object.keys((Core.finished(i) || { parts: {} }).parts).some(k => own.man[h][k]) || Core.usedIn(i).some(([p]) => own.man[h][p]));
    return `<div class="item ${own.progress(i) >= 1 ? "own" : own.progress(i) > 0 ? "part" : "miss"}">${icon(i, "", t)}<div class="n"><button data-act="item" data-v="${esc(i)}">${esc(i)}</button><div class="small dim">${who.length ? who.map(h => esc(name(h)) + (own.count(h, i) > 1 ? " ×" + own.count(h, i) : "")).join(", ") : g ? "Missing" : "None held"}${g !== 1 ? ` <button class="link num" data-act="item" data-v="${esc(i)}" title="Change how many you want">${g ? `${t} of ${g}` : "Done"}</button>` : ""} ${I(i).trade || I(i).type !== "gear" ? "" : '<span class="tag">untradeable</span> '}${man ? '<span class="tag man">manual</span>' : ""}</div>${partLine(i)}</div><button data-act="item" data-v="${esc(i)}" aria-label="We got this: ${esc(i)}">We got this</button></div>`;
  }
  const TABS = [["bis", "Best in slot"], ["unt", "Untradeable BiS"], ["other", "Not BiS"], ["all", "Everything"]];
  const inTab = (i, t) => t === "all" || (Core.group(S(), i) === "other" ? t === "other" : t === (I(i).trade ? "bis" : "unt"));
  const inView = i => ui.q ? true : inTab(i, ui.tab); // searching looks in every tab
  function itemList() {
    const q = ui.q.toLowerCase(); let html = "";
    for (const s of Core.sections) {
      if (ui.boss && ui.boss !== s.id) continue;
      const hit = s.name.toLowerCase().includes(q);
      const items = s.items.filter(i => visible(i) && inView(i) && (!q || hit || i.toLowerCase().includes(q) || Object.keys((Core.finished(i) || { parts: {} }).parts).some(k => k.toLowerCase().includes(q))) && ({ all: true, missing: own.progress(i) < 1, none: !own.progress(i) && !own.total(i), owned: own.progress(i) >= 1 })[ui.show] && (!ui.player || own.count(ui.player, i)));
      if (!items.length) continue;
      items.sort((a, b) => (ui.tab === "other" && !ui.q) * (I(b).trade - I(a).trade));
      const p = progress(s.items.filter(inView));
      html += `<section class="panel boss"><div class="head"><div><h2>${esc(s.name)}</h2> ${reqTags(s)}</div><div class="row" style="align-items:center"><span class="num small">${p.n ? `${p.pct}% (${p.d} of ${p.n} done)` : "Extras only"}</span><div class="meter"><i style="width:${p.pct}%"></i></div></div></div><div class="grid">${items.map(itemCard).join("")}</div></section>`;
    }
    return html || `<p class="empty">No items match these filters.</p>`;
  }
  function pageItems() {
    const all = Core.sections.flatMap(s => s.items), p = progress(all.filter(i => inTab(i, ui.tab)));
    return `<div class="tabs" role="group" aria-label="Item category">${TABS.map(([k, n]) => `<button data-act="tab" data-v="${k}" aria-pressed="${ui.tab === k}">${n} <span class="num">${progress(all.filter(i => inTab(i, k))).pct}%</span></button>`).join("")}</div><section class="panel total"><b class="num">${p.pct}%</b><span>${p.d} of ${p.n} items have as many as you want</span><div class="meter"><i style="width:${p.pct}%"></i></div></section>
    <section class="panel filters row"><input type="search" id="q" aria-label="Search items or bosses" placeholder="Search items or bosses" value="${esc(ui.q)}">
      <select data-ui="show" aria-label="Status">${opt("all", "Everything", ui.show)}${opt("missing", "Still need more", ui.show)}${opt("none", "Have none", ui.show)}${opt("owned", "Have enough", ui.show)}</select>
      <select data-ui="boss" aria-label="Boss">${opt("", "All bosses", ui.boss)}${Core.sections.map(s => opt(s.id, s.name, ui.boss)).join("")}</select>
      <select data-ui="player" aria-label="Player">${opt("", "All players", ui.player)}${Core.HOLDERS.map(h => opt(h, name(h), ui.player)).join("")}</select>
      <label class="c"><input type="checkbox" data-ui="extras"${ui.extras ? " checked" : ""}> Show pets, jars and extras</label></section><div id="list">${itemList()}</div>`;
  }
  function itemDialog(i) {
    ui.dlgItem = i; const it = I(i), fin = Core.finished(i), into = it.type === "part" ? Core.partOf(i) : [];
    const src = Core.allSources(S(), wom).flatMap(x => x.drops.filter(d => d.item === i || fin && fin.parts[d.item]).map(d => { const n = Math.max(1, d.item === i ? own.need(i) : (own.parts(i) || { short: {} }).short[d.item] || 0), k = Core.expectedKills(x, d, n, own.need); return `<tr>${fin ? `<td>${btn(d.item)}</td>` : ""}<td>${esc(x.name)}${x.team ? ` <span class="dim">(team of ${x.team})</span>` : ""}</td><td class="r">1 in ${fmt(1 / d.p)}</td><td class="r">${fmt(k, 0)}</td><td class="r">${hrs(k / x.kph)}</td></tr>`; }));
    const products = Core.usedIn(i).filter(([p]) => Core.HOLDERS.some(h => own.raw[h][p])), parts = Core.recipes()[i];
    dlg.innerHTML = `<div class="head"><div class="it">${icon(i)}<h2>${esc(i)}</h2></div><button data-act="close">Close</button></div>
      ${into.length ? `<p class="small">A part for ${into.map(btn).join(", ")}.</p>` : ""}${fin ? partLine(i) + `<p class="small dim">Got a part? Click its name: ${partList(fin.parts)}.</p>` : ""}
      <h3 style="margin-top:14px">${fin ? "We got the finished item. Who has it?" : "We got this. Who has it?"}</h3><div class="who">${Core.HOLDERS.map(h => `<button class="main" data-act="got" data-h="${h}"${ed()}>${esc(name(h))}</button>`).join("")}</div>
      ${Store.canEdit ? "" : `<p><button data-act="unlock">Unlock editing</button></p>`}
      <div class="scroll"><table><tr><th>Holder</th><th class="r">Bank import</th><th class="r">Manual</th><th class="r">Fix</th></tr>${Core.HOLDERS.map(h => { const m = own.man[h][i] || 0; return `<tr><td>${esc(name(h))}</td><td class="r">${own.imp[h][i] || 0}</td><td class="r">${m ? `<span class="tag man">${m > 0 ? "+" : ""}${m}</span> <button class="link small" data-act="clearman" data-h="${h}"${ed()}>clear</button>` : "0"}</td><td><div class="pm"><button data-act="adj" data-h="${h}" data-n="-1" aria-label="Remove one from ${esc(name(h))}"${own.raw[h][i] ? ed() : " disabled"}>−</button><button data-act="adj" data-h="${h}" data-n="1" aria-label="Add one to ${esc(name(h))}"${ed()}>+</button></div></td></tr>`; }).join("")}</table></div>
      ${products.length ? `<p class="small dim">Also counted from: ${products.map(([p]) => esc(p)).join(", ")}.</p>` : ""}${parts && !fin ? `<p class="small dim">Made from: ${Object.keys(parts).map(k => (parts[k] > 1 ? parts[k] + " × " : "") + esc(k)).join(", ")}.</p>` : ""}
      ${it.type === "gear" ? `<div class="row" style="margin-top:12px"><label class="f">List<select data-cat="${esc(i)}"${ed()}>${opt("bis", "Best in slot", Core.group(S(), i))}${opt("other", "Not best in slot", Core.group(S(), i))}</select></label></div><p class="small dim">${it.bis ? esc(it.bis) : "Not the first choice in any boss setup."}${it.trade ? "" : " Untradeable."}</p>` : ""}${!into.length && (src.length || fin) ? `<form data-form="goal" class="row" style="margin-top:12px"><label class="f">How many the group wants<input type="number" name="goal" min="0" max="999" value="${own.goal(i)}"${ed()}></label><button${ed()}>Save</button></form><p class="small dim">Enter 0 if you are done with this item, for example when everyone has used theirs.</p>${it.why ? `<p class="small dim">${esc(it.why)}${it.goal ? ` The default is ${it.goal} for each of ${own.sets} sets.` : ""}</p>` : ""}` : ""}${src.length ? `
      <div class="scroll"><table><tr>${fin ? "<th>Part</th>" : ""}<th>Source</th><th class="r">Rate</th><th class="r">Expected kills</th><th class="r">Expected time</th></tr>${src.join("")}</table></div>` : ""}`;
    if (!dlg.open) dlg.showModal();
  }

  // ---------- time
  const allOwn = () => own;
  function pageTime() {
    const own = ui.timeAll ? allOwn() : ownBis, ranked = Core.ranking(S(), wom, own);
    const rows = Core.allSources(S(), wom).map(s => { const miss = s.drops.filter(d => own.need(d.item) && Core.counts(S(), d.item)).length, sim = miss ? Core.simulate(s, S(), own) : null; return { s, miss, sim, h: miss ? sim.avg / s.kph : 1e9 }; }).sort((a, b) => a.h - b.h);
    const fastest = (title, note, R) => { const list = ui.rankAll ? R : R.slice(0, 20); return `<section class="panel"><h2>${title}</h2><p class="dim small">${note}</p>${R.length ? `<div class="scroll"><table><tr><th>Item</th><th>From</th><th class="r">Expected kills</th><th class="r">Expected time</th></tr>${list.map(r => `<tr><td><div class="it">${icon(r.item, "s")}<span>${btn(r.item)}${r.need > 1 ? ` <span class="dim">×${r.need}</span>` : ""}${r.short ? `<br><span class="small dim">Need: ${Object.keys(r.short).map(k => (r.short[k] > 1 ? r.short[k] + " × " : "") + esc(k)).join(", ")}</span>` : ""}</span></div></td><td>${r.from && r.from.length > 1 ? r.from.map(x => esc(x.src.name)).join(", ") : esc(r.src.name)}${r.src.team && !(r.from && r.from.length > 1) ? ` <span class="dim">(team of ${r.src.team})</span>` : ""}<br>${r.from ? [...new Set(r.from.map(x => reqTags(x.src)))].join(" ") : reqTags(r.src)}</td><td class="r">${fmt(r.kills, 0)}</td><td class="r">${hrs(r.hours)}</td></tr>`).join("")}</table></div>${R.length > 20 ? `<p><button data-act="rankall">${ui.rankAll ? "Show the top 20" : `Show all ${R.length}`}</button></p>` : ""}` : `<p class="empty">You have everything you want.</p>`}</section>`; };
    return `<div class="tabs"><label class="c"><input type="checkbox" data-ui="timeAll"${ui.timeAll ? " checked" : ""}> Include items that are not best in slot</label></div>${fastest("Fastest next items", "Items you can trade or share. Sorted by the average time to get every copy you still want (the × number). Each item uses its quickest source. Items built from parts add up the time for every part you still need.", ranked.filter(r => I(r.item).trade))}
    ${fastest("Fastest untradeables", "These cannot be traded once you have them, though some are made from parts you can share. × is how many more you want.", ranked.filter(r => !I(r.item).trade))}
    <section class="panel"><h2>Time to finish each boss</h2><p class="dim small">Average of 2,000 simulated grinds until you have every copy you want. "80% done by" is the time that covers 4 out of 5 of them. Change kills per hour to match what you really get.</p><div class="scroll"><table><tr><th>Boss</th><th class="r">Drops needed</th><th>Kills per hour</th><th class="r">To finish</th><th class="r">80% done by</th></tr>${rows.map(({ s, miss, sim }) => {
      const b = Core.data.bosses.find(x => x.id === s.id), mine = (S().rates || {})[s.id];
      const rate = b ? `<div class="row nw"><input type="number" step="any" min="0.01" data-rate="${s.id}" value="${s.kph}" aria-label="Kills per hour at ${esc(s.name)}"${ed()}><span class="small dim">${mine ? `<button class="link" data-act="resetrate" data-v="${s.id}"${ed()}>${b.wom ? "Reset to WOM default" : "Reset to estimate"}</button>` : b.wom ? "WOM" : '<span class="tag">estimate</span>'}</span></div>` : `<span class="num">${fmt(s.kph)}</span> <a class="small" href="#raids">${s.team === 1 ? "solo" : "team of " + s.team}</a>`;
      return `<tr><td><b>${esc(s.name)}</b> ${reqTags(s)}${b && b.note ? `<div class="small dim">${esc(b.note)}</div>` : ""}</td><td class="r">${miss || '<span class="good">Nothing</span>'}</td><td>${rate}</td><td class="r">${miss ? hrs(sim.avg / s.kph) : "–"}</td><td class="r">${miss ? hrs(sim.p80 / s.kph) : "–"}</td></tr>`;
    }).join("")}</table></div></section>`;
  }

  // ---------- raids
  function pageRaids() {
    const ids = Object.keys(Core.data.raids), all = [];
    for (const id of ids) for (const t of Core.data.raids[id].teams) all.push(Core.raidSetup(id, S(), { team: t }));
    const useful = s => s.drops.filter(d => d.unique && ownBis.need(d.item)).reduce((a, d) => a + d.p, 0) * 6000 / s.minutes / s.team;
    all.sort((a, b) => b.uniquesPerPersonHour - a.uniquesPerPersonHour);
    return `<section class="panel"><h2>Compare raid setups</h2><p class="dim small">Uniques per 100 person-hours is the fair comparison, because a 5-player raid uses five people's time. Points can only be compared within the same raid. Anything marked "estimate" is a starting guess, so replace it with your own times and points below.</p><div class="scroll"><table><tr><th>Setup</th><th class="r">Minutes</th><th class="r">Unique chance per raid</th><th class="r">Uniques per 100 person-hours</th><th class="r">Needed BiS uniques per 100 person-hours</th><th class="r">Points per hour per person</th></tr>${all.map((s, i) => `<tr class="${i ? "" : "best"}"><td><b>${s.short}</b> ${s.inv ? s.inv + " " : ""}${s.team === 1 ? "solo" : "team of " + s.team} ${s.saved ? "" : '<span class="tag">estimate</span>'}</td><td class="r">${fmt(s.minutes)}</td><td class="r">${fmt(s.uniques * 100)}%</td><td class="r">${fmt(s.uniquesPerPersonHour * 100, 2)}</td><td class="r">${fmt(useful(s), 2)}</td><td class="r">${fmt(s.pointsPerHour, 0)}</td></tr>`).join("")}</table></div></section>` +
      ids.map(id => {
        const s = Core.raidSetup(id, S()), r = s.raid, dr = s.drops.filter(d => Core.counts(S(), d.item) || d.unique).sort((a, b) => b.p - a.p);
        return `<section class="panel"><div class="head"><h2>${esc(s.name)}</h2><div>${reqTags(s)}</div></div><div class="row" style="margin-top:10px">
        <label class="f">Team size<select data-raid="${id}" data-k="team"${ed()}>${r.teams.map(t => opt(t, t === 1 ? "Solo" : t, s.team)).join("")}</select></label>
        ${s.inv ? `<label class="f">Raid level<input type="number" min="150" max="600" step="5" data-raid="${id}" data-k="inv" value="${s.inv}"${ed()}></label>` : ""}
        <label class="f">Minutes per raid<input type="number" min="1" step="any" data-raidset="${s.key}" data-k="m" value="${s.minutes}"${ed()}></label>
        ${s.points ? `<label class="f">Points per player<input type="number" min="1" step="any" data-raidset="${s.key}" data-k="pts" value="${s.points}"${ed()}></label>` : ""}
        ${s.saved ? `<button data-act="resetraid" data-v="${s.key}"${ed()}>Reset to estimate</button>` : '<span class="tag">estimate</span>'}</div>
        <p><b class="num">${fmt(s.uniques * 100)}%</b> chance of a unique per raid for the team, or <b class="num">${fmt(s.uniquesPerPersonHour * 100, 2)}</b> uniques per 100 person-hours.</p>
        <div class="scroll"><table><tr><th>Item</th><th class="r">Chance per raid</th><th class="r">Raid time for one</th><th class="r">Person-hours for one</th></tr>${dr.map(d => { const h = Core.expectedKills(s, d, 1, own.need) / s.kph; return `<tr><td><div class="it">${icon(d.item, "s")}<span>${btn(d.item)} ${I(d.item).trade || I(d.item).type !== "gear" ? "" : '<span class="tag">untradeable</span> '}${I(d.item).type === "part" ? `<br><span class="small dim">for ${Core.partOf(d.item).map(esc).join(", ")}</span> ` : ""}${own.need(d.item) ? `<span class="bad small">${own.total(d.item) >= own.goal(d.item) || I(d.item).type === "part" ? `need ${own.need(d.item)} more` : `${own.total(d.item)} of ${own.goal(d.item)}`}</span>` : '<span class="good small">enough</span>'}</span></div></td><td class="r">1 in ${fmt(1 / d.p)}</td><td class="r">${hrs(h)}</td><td class="r">${fmt(h * s.team)} h</td></tr>`; }).join("")}</table></div></section>`;
      }).join("");
  }

  // ---------- gear
  function slotBox(slot, s) {
    if (s.twoH) return `<div class="gs"><span class="dim">shield</span><span class="dim">Two-handed weapon</span></div>`;
    if (s.none) return `<div class="gs none" title="Best: ${esc(s.best || "")}"><span>${slot}</span><b>Nothing owned</b></div>`;
    return `<button class="gs ${s.rank ? "" : "bis"}" data-act="item" data-v="${esc(s.item)}" title="Best here: ${esc(s.best)}">${icon(s.item, "s")}<span>${esc(s.item)}</span>${s.how === "build" ? '<span class="tag man">parts owned</span>' : s.rank ? "" : '<span class="tag">best</span>'}</button>`;
  }
  const LAYOUT = ["", "head", "", "cape", "neck", "ammo", "weapon", "body", "shield", "special", "legs", "ring", "hands", "feet", ""];
  const upTable = (list, cols) => list.length ? `<div class="scroll"><table><tr><th>If you got</th><th class="r">${cols ? "Player upgrades, all bosses" : "Players upgraded"}</th><th>From</th><th class="r">Expected time</th></tr>${list.slice(0, 25).map(u => `<tr><td><div class="it">${icon(u.item, "s")}${btn(u.item)}</div></td><td class="r">${cols ? `${u.sum} (${u.bosses} ${u.bosses === 1 ? "boss" : "bosses"})` : u.players}</td><td>${esc(u.from)}</td><td class="r">${hrs(u.hours)}</td></tr>`).join("")}</table></div>` : `<p class="empty">No drop would improve this setup.</p>`;
  function pageGear() {
    const G = Core.data.gear, g = G.bosses[ui.gearBoss], team = order().slice(0, ui.size), o = { task: ui.task, pick: ui.pick }, plan = Core.plan(ui.gearBoss, team, own, o);
    const b = Core.data.bosses.find(x => x.id === ui.gearBoss), up = Core.upgrades([ui.gearBoss], team, own, o, Core.allSources(S(), wom));
    return `<section class="panel"><div class="row"><label class="f">Boss<select data-ui="gearBoss">${Object.keys(G.bosses).sort((x, y) => G.bosses[x].name.localeCompare(G.bosses[y].name)).map(k => opt(k, G.bosses[k].name, ui.gearBoss)).join("")}</select></label>
      <label class="f">Team size<select data-ui="size">${[1, 2, 3, 4, 5].map(n => opt(n, n, ui.size)).join("")}</select></label><label class="c tall"><input type="checkbox" data-ui="task"${ui.task ? " checked" : ""}> On a slayer task</label>${g.wiki ? `<a class="tall" target="_blank" rel="noopener" href="https://oldschool.runescape.wiki/w/${wikiPath(g.wiki)}">Wiki strategy</a>` : ""}</div>
      <p class="dim small">The first player gets the best gear you own, then the next player picks from what is left. Untradeable gear only goes to the player who has it. ${g.switches ? "This fight needs every setup below." : ""} ${b && b.note ? esc(b.note) : ""}</p></section>
      <div class="${plan[0].setups.length > 1 ? "" : "team"}" style="display:grid;gap:18px">${plan.map((p, i) => `<section class="panel"><div class="head"><h2>${i + 1}. ${esc(name(p.player))}</h2><div class="row">${g.switches || g.setups.length < 2 ? "" : `<select data-pick="${p.player}" aria-label="Style for ${esc(name(p.player))}">${g.setups.map((s, j) => opt(j, s.name, ui.pick[p.player] || 0)).join("")}</select>`}${i ? `<button data-act="up" data-v="${p.player}"${ed()}>Move up</button>` : ""}</div></div><div class="setups">${p.setups.map(s => `<div><h3>${esc(s.name)}</h3><div class="gear">${LAYOUT.map(k => k ? slotBox(k, s.slots[k]) : '<div class="gs x"></div>').join("")}</div></div>`).join("")}</div></section>`).join("")}</div>
      <section class="panel"><h2>Best upgrades for this boss</h2><p class="dim small">Sorted by time per player upgraded.</p>${upTable(up)}</section>
      <section class="panel"><h2>Best upgrades across every boss</h2>${ui.allUp ? upTable(ui.allUp, true) : `<p class="dim small">Checks all ${Object.keys(G.bosses).length} bosses with the team size above.</p><button data-act="allup">Work it out</button>`}</section>`;
  }

  // ---------- team
  function overlaps() { const out = []; for (const h of Core.HOLDERS) for (const i in own.man[h]) if (own.imp[h][i]) out.push([h, i, own.man[h][i]]); return out; }
  const oldName = (s, h) => h === "gs" ? "Group Storage" : (s.names || {})[h] || "Player " + h[1];
  function earlierPanel() {
    const s = Store.earlier(); if (!s) return "";
    return `<section class="panel"><h2>Earlier imports in this browser</h2><p class="small dim">These were made before the shared database was connected, so your team cannot see them. Download each one, then import it above under the right name.</p><div class="row">${Core.HOLDERS.filter(h => s.imports[h]).map(h => `<button data-act="oldtxt" data-h="${h}">Download ${esc(oldName(s, h))}</button>`).join("")}</div></section>`;
  }
  function pageTeam() {
    const ov = overlaps(), c = (S().settings || {}).count || {};
    return `<section class="panel"><h2>Import a bank</h2><ol class="small"><li>In RuneLite, install <b>Bank Memory</b> from the Plugin Hub, log in and open your bank.</li><li>Open the Bank Memory side panel, right-click your bank in the list and choose the option that copies item data to the clipboard.</li><li>Pick your name below, paste, and click <b>Full update</b>.</li></ol>
      <form data-form="import"><div class="row"><label class="f">Whose bank<select name="who">${Core.HOLDERS.map(h => opt(h, name(h), ui.impWho)).join("")}</select></label><label class="f">Or choose a saved text file<input type="file" name="file" accept=".txt,.tsv,.csv,text/plain"></label></div>
      <label class="f" style="margin:10px 0">Bank Memory text<textarea name="text" placeholder="Item id&#9;Item name&#9;Item quantity">${esc(ui.text)}</textarea></label><button class="main"${ed()}>Full update</button><p id="impmsg" role="status">${esc(ui.impMsg)}</p></form>
      <p class="dim small">This replaces that player's imported items. Anything added with "We got this" is kept.</p>
      <div class="scroll"><table><tr><th>Holder</th><th>Last import</th><th class="r">Tracked items</th></tr>${Core.HOLDERS.map(h => { const m = (S().imports || {})[h]; return `<tr><td>${esc(name(h))}</td><td>${m && m.ts ? new Date(m.ts).toLocaleString() : "Never"}</td><td class="r">${Object.keys(own.raw[h]).filter(i => own.raw[h][i]).length}</td></tr>`; }).join("")}</table></div></section>
      ${ov.length ? `<section class="panel"><div class="head"><h2>Manual items now in a bank import</h2><button data-act="clearall"${ed()}>Clear all ${ov.length}</button></div><p class="small dim">These were added by hand and also appear in that holder's import, so they may be counted twice. Clear the ones that are the same item.</p><div class="scroll"><table>${ov.map(([h, i, n]) => `<tr><td><div class="it">${icon(i, "s")}${btn(i)}</div></td><td>${esc(name(h))}</td><td><span class="tag man">manual ${n > 0 ? "+" : ""}${n}</span></td><td class="r"><button data-act="clearov" data-h="${h}" data-v="${esc(i)}"${ed()}>Clear</button></td></tr>`).join("")}</table></div></section>` : ""}
      ${earlierPanel()}<section class="panel"><h2>Player names</h2><form data-form="names" class="row" style="margin-top:8px">${Core.PLAYERS.map(p => `<label class="f">Player ${p[1]}<input name="${p}" maxlength="20" value="${esc((S().names || {})[p] || "")}" placeholder="Player ${p[1]}"${ed()}></label>`).join("")}<button class="main"${ed()}>Save names</button></form></section>
      <section class="panel"><h2>How many of each item you want</h2><p class="small dim">This is the default for every item. To change one item, click its name on the Items page. Items made from parts count when they are finished, and loose parts count as partial progress.</p><form data-form="sets" class="row"><label class="f">Default amount<input type="number" name="sets" min="1" max="99" value="${own.sets}"${ed()}></label><button class="main"${ed()}>Save</button></form></section>
      <section class="panel"><h2>What counts toward completion</h2><p class="small dim">Gear always counts. Tick anything else you want in the percentages and hours.</p><div class="row">${[["pet", "Pets"], ["jar", "Jars"], ["cosmetic", "Cosmetics"], ["other", "Other log items"]].map(([k, t]) => `<label class="c"><input type="checkbox" data-count="${k}"${c[k] ? " checked" : ""}${ed()}> ${t}</label>`).join("")}</div></section>
      <section class="panel"><h2>Backup</h2><div class="row" style="margin-top:8px"><button data-act="export">Export backup (JSON)</button><label class="f">Import a backup<input type="file" id="restore" accept=".json"${ed()}></label></div><p class="small dim">Importing a backup replaces everything for the whole team.</p></section>`;
  }

  // ---------- drawing
  function head() {
    $("#nav").innerHTML = PAGES.map(([k, t]) => `<a href="#${k}" class="${k === page ? "on" : ""}"${k === page ? ' aria-current="page"' : ""}>${t}</a>`).join("");
    const st = { local: "Saved in this browser only", connecting: "Connecting…", live: "Shared, live", offline: "Offline, reconnecting", blocked: "Database rules are blocking access" }[Store.status];
    $("#status").innerHTML = `<span class="${Store.status === "live" ? "good" : ""}">${st}</span>${Store.shared ? Store.canEdit ? '<button data-act="lock">Lock</button>' : '<button class="main" data-act="unlock">Unlock editing</button>' : ""}`;
  }
  function draw(force) {
    own = Core.ownership(S()); ownBis = Core.ownership(S(), true); head();
    const a = document.activeElement;
    if (!force && pressing) { pending = true; return; } // never swap out a button halfway through a click
    if (!force && a && main.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== "checkbox") { pending = true; return; }
    pending = false;
    main.innerHTML = { items: pageItems, time: pageTime, raids: pageRaids, gear: pageGear, team: pageTeam }[page]();
    if (dlg.open && ui.dlgItem) { const top = dlg.scrollTop; itemDialog(ui.dlgItem); dlg.scrollTop = top; }
  }
  const route = () => { const h = location.hash.slice(1); page = PAGES.some(p => p[0] === h) ? h : "items"; draw(true); scrollTo(0, 0); };

  const manual = (h, i) => `manual/${h}/${Core.slug(i)}`;
  const acts = {
    item: d => itemDialog(d.v), close: () => dlg.close(), unlock: () => unlockDialog(), lock: () => Store.lock(),
    got: d => save({ [manual(d.h, ui.dlgItem)]: { inc: 1 } }, `Added ${ui.dlgItem} for ${name(d.h)}`),
    adj: d => save({ [manual(d.h, ui.dlgItem)]: { inc: +d.n } }),
    clearman: d => save({ [manual(d.h, ui.dlgItem)]: null }, "Manual count cleared"),
    clearov: d => save({ [manual(d.h, d.v)]: null }, "Manual count cleared"),
    clearall: () => save(Object.fromEntries(overlaps().map(([h, i]) => [manual(h, i), null])), "Manual counts cleared"),
    tab: d => { ui.tab = d.v; draw(true); },
    rankall: () => { ui.rankAll = !ui.rankAll; draw(true); },
    resetrate: d => save({ [`rates/${d.v}`]: null }, "Kill rate reset"), resetraid: d => save({ [`raids/${d.v}`]: null }, "Raid reset to estimate"),
    up: d => { const o = order(), i = o.indexOf(d.v); [o[i - 1], o[i]] = [o[i], o[i - 1]]; ui.allUp = null; save({ order: o.join(",") }); },
    allup: () => { toast("Checking every boss…"); setTimeout(() => { ui.allUp = Core.upgrades(Object.keys(Core.data.gear.bosses), order().slice(0, ui.size), own, { task: ui.task }, Core.allSources(S(), wom)); draw(true); }, 50); },
    oldtxt: d => {
      const s = Store.earlier(), items = s.imports[d.h].items || {};
      const text = "Item id\tItem name\tItem quantity\r\n" + Object.keys(items).filter(k => Core.name(k)).map(k => `0\t${Core.name(k)}\t${items[k]}\r\n`).join("");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = oldName(s, d.h).replace(/[^\w -]/g, "") + ".txt"; a.click();
    },
    export: () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(S(), null, 1)], { type: "application/json" })); a.download = `gim-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); }
  };
  document.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b) acts[b.dataset.act](b.dataset); else if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => { ui.dlgItem = null; });
  document.addEventListener("error", e => { if (e.target.tagName === "IMG") e.target.style.visibility = "hidden"; }, true);
  document.addEventListener("input", e => { if (e.target.id === "q") { ui.q = e.target.value; $("#list").innerHTML = itemList(); } if (e.target.name === "text") ui.text = e.target.value; });
  document.addEventListener("pointerdown", () => { pressing = true; }, true);
  ["pointerup", "pointercancel"].forEach(t => document.addEventListener(t, () => setTimeout(() => { pressing = false; if (pending) draw(); }, 50), true));
  document.addEventListener("focusout", () => setTimeout(() => { if (pending) draw(); }, 150));
  document.addEventListener("change", async e => {
    const t = e.target, d = t.dataset;
    if (d.ui) { ui[d.ui] = t.type === "checkbox" ? t.checked : d.ui === "size" ? +t.value : t.value; if (d.ui === "gearBoss") ui.pick = {}; if (d.ui === "size" || d.ui === "task") ui.allUp = null; draw(true); }
    else if (d.pick) { ui.pick[d.pick] = +t.value; draw(true); }
    else if (d.cat) save({ [`cats/${Core.slug(d.cat)}`]: t.value === (I(d.cat).bis ? "bis" : "other") ? null : t.value }, t.value === "bis" ? "Moved to best in slot" : "Moved to not best in slot");
    else if (d.rate) { const v = parseFloat(t.value); t.blur(); if (v > 0) save({ [`rates/${d.rate}`]: v }, "Kill rate saved"); else { toast("Kills per hour must be above 0."); draw(true); } }
    else if (d.raid) { let v = +t.value; if (d.k === "inv") v = Math.min(600, Math.max(150, Math.round(v / 5) * 5 || 300)); t.blur(); save({ [`raidSel/${d.raid}/${d.k}`]: v }); }
    else if (d.raidset) { const v = parseFloat(t.value); t.blur(); if (v > 0) save({ [`raids/${d.raidset}/${d.k}`]: v }, "Raid saved"); else { toast("Enter a number above 0."); draw(true); } }
    else if (d.count) save({ [`settings/count/${d.count}`]: t.checked ? true : null });
    else if (t.name === "who") ui.impWho = t.value;
    else if (t.name === "file" && t.files[0]) { const f = t.closest("form"); ui.text = await t.files[0].text(); f.elements.text.value = ui.text; }
    else if (t.id === "restore" && t.files[0]) {
      try {
        const b = JSON.parse(await t.files[0].text());
        if (!b || typeof b !== "object" || Array.isArray(b) || !["imports", "manual", "names"].some(k => k in b)) throw 0;
        if (confirm("Replace everything on the site with this backup?")) { t.blur(); await save({ "": b }, "Backup restored"); draw(true); }
      } catch (x) { toast("That file is not a backup from this site."); }
    }
  });
  document.addEventListener("submit", async e => {
    e.preventDefault(); const f = e.target, k = f.dataset.form;
    if (document.activeElement) document.activeElement.blur();
    if (k === "unlock") { const r = await Store.unlock(f.elements.pass.value.trim()); if (r === true) { dlg.close(); toast("Editing unlocked"); } else $("#perr").textContent = r; }
    if (k === "goal") { const v = Math.round(parseFloat(f.elements.goal.value)); if (v >= 0) save({ [`goals/${Core.slug(ui.dlgItem)}`]: v === own.baseGoal(ui.dlgItem) ? null : v }, "Amount saved"); }
    if (k === "sets") { const v = Math.round(+f.elements.sets.value); if (v > 0) save({ "settings/goal": v === 5 ? null : v }, "Default saved"); }
    if (k === "names") { const o = {}; Core.PLAYERS.forEach(p => o["names/" + p] = f.elements[p].value.trim() || null); save(o, "Names saved"); }
    if (k === "import") {
      const r = Core.parseExport(f.elements.text.value), who = f.elements.who.value;
      const say = m => { ui.impMsg = m; const p = $("#impmsg"); if (p) p.textContent = m; };
      if (!r.rows) return say("No bank items found. Paste the text exactly as Bank Memory copied it.");
      ui.impWho = who; say("Saving…");
      const done = `Done. ${name(who)}: read ${r.rows} items, ${Object.keys(r.items).length} are tracked${r.bad ? `, ${r.bad} lines skipped` : ""}`;
      try {
        if (await save({ [`imports/${who}`]: { ts: Date.now(), items: r.items } }, done)) { ui.impMsg = $("#toast").textContent; ui.text = ""; ui.allUp = null; draw(true); }
        else say("Not saved. " + (Store.canEdit ? "Check your connection and try again." : "Unlock editing, then try again."));
      } catch (x) { say("Not saved. Error: " + x.message); }
    }
  });
  window.addEventListener("hashchange", route);

  (async () => {
    try {
      const [items, bosses, raids, gear, variants] = await Promise.all(["items", "bosses", "raids", "gear", "variants"].map(async f => {
        const r = await fetch(`data/${f}.json`, { cache: "no-cache" }); if (!r.ok) throw new Error(`data/${f}.json was not found.`);
        try { return await r.json(); } catch (x) { throw new Error(`data/${f}.json has a typing mistake: ${x.message}`); }
      }));
      Core.init({ items: items.items, bosses: bosses.bosses, raids: raids.raids, gear, variants });
    } catch (x) { main.innerHTML = `<p class="empty bad">The site data could not load. ${esc(x.message)}</p>`; return; }
    await Promise.race([Store.start(() => draw()), new Promise(r => setTimeout(r, 2500))]);
    route();
    try { const a = await (await fetch("https://api.wiseoldman.net/v2/efficiency/rates?type=ironman&metric=ehb")).json(); wom = Object.fromEntries(a.map(x => [x.boss, x.rate])); draw(); } catch (x) { /* bosses.json holds the same rates */ }
  })();
})();
