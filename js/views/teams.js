// Your teams, plus the team, player, golf/racing, search and settings pages.
import { html, monthDay, clockTime, dayShort, relDay, sportsToday, weekday } from "../util.js";
import { team, schedule, roster, player, search, espnNews, board } from "../api.js";
import { byKey } from "../leagues.js";
import { prefs, save, activeLeagues, isFollowed, isHidden, reveal, learnColor } from "../store.js";
import { logo, tabs, gameRow, panel, empty, loading, failed, face, followBtn, icon, statusOf, dates, startLabel, offsite } from "../parts.js";
import { wantsLink, officialLink, findVideo } from "../highlights.js";
import { resetOrder } from "../leaguebar.js";
import { storyRow } from "./news.js";
import { golfField, raceField } from "./live.js";
import { deep } from "../util.js";

const info = new Map();
let teamsAt = 0;
export async function loadTeams(force, paint) {
  if (!force && Date.now() - teamsAt < 60000 && prefs.follows.every((f) => f.kind === "player" || info.has(`${f.lg}/${f.id}`))) return;
  teamsAt = Date.now();
  await Promise.all(prefs.follows.filter((f) => f.kind !== "player").map(async (f) => {
    try {
      const t = await team(f.lg, f.id); info.set(`${f.lg}/${f.id}`, t);
      if (t.color) learnColor(f.lg, t);
      if (!f.logo && t.logo) { f.logo = t.logo; f.name = t.name || f.name; f.abbr = t.abbr; save(); }
    } catch { /* the row still links to the team */ }
    paint();
  }));
}
export function unfollow(v) { save({ follows: prefs.follows.filter((f) => `${f.lg}/${f.id}` !== v) }); }

// Everyone you follow, with each team's next game unless it's already above.
export function followed(shown) {
  const teams = prefs.follows.filter((f) => f.kind !== "player"), people = prefs.follows.filter((f) => f.kind === "player");
  return html`<div class="mine-list" data-key="ml">${teams.map((f) => { const t = info.get(`${f.lg}/${f.id}`); return html`
      <section class="tcard" data-look="night" style="--wa:${deep(f.color || t?.color)}" data-key="${f.lg}/${f.id}">
        <a class="tc-head" href="#~team/${f.lg}/${f.id}">${logo({ ...f, logo: f.logo || t?.logo }, { w: 48, on: "dark" })}<span><b>${t?.name || f.name}</b><span class="soft">${[byKey[f.lg].label, t?.record, t?.standing].filter(Boolean).join(", ")}</span></span></a>
        ${t?.next && !shown.has(f.lg + t.next.id) ? gameRow(t.next, { dark: true }) : ""}
      </section>`; })}</div>
    ${people.length ? html`<div class="board" data-key="people">${panel("Players", people.map((p) => html`<div class="prow"><a href="#~player/${p.lg}/${p.id}">${face(p.id, p.lg, 40)}<span><b>${p.name}</b><span class="soft">${byKey[p.lg].name}</span></span></a><button type="button" class="btn" data-act="unfollow" data-v="${p.lg}/${p.id}">Unfollow</button></div>`))}</div>` : ""}
    <a class="searchbar" data-key="sb" href="#~search">${icon.search}<span>Find a team or player to follow</span></a>`;
}

/* ---- one team ---- */
export function teamPage([lg, id], ctx) {
  let t = null, err = false, tab = "games"; const d = {};
  const need = async () => {
    if (tab === "games" && !d.games) d.games = await schedule(lg, id).catch(() => "err");
    if (tab === "roster" && !d.roster) d.roster = await roster(lg, id).catch(() => "err");
    if (tab === "news" && !d.news) d.news = await espnNews(lg, id).catch(() => "err");
  };
  const view = {
    title: "Team", look: "night", every: () => 60000,
    async load(force) { if (force) d.games = d.news = null; try { t = await team(lg, id); view.title = t.name; view.wash = [deep(t.color), deep(t.color)]; err = false; } catch { err = true; } ctx.update(); await need(); },
    act(name, v) { if (name !== "team-tab") return false; tab = v; ctx.update(); need().then(ctx.update); return true; },
    render() {
      if (!t) return err ? failed("This team") : loading(6);
      const l = byKey[lg];
      let body;
      const cur = d[tab === "games" ? "games" : tab];
      if (!cur) body = loading(6);
      else if (cur === "err") body = failed(tab === "news" ? "News" : tab === "roster" ? "The roster" : "The schedule");
      else if (tab === "news") body = cur.length ? html`<div class="news one">${cur.slice(0, 20).map((s) => storyRow(s))}</div>` : empty("No stories right now");
      else if (tab === "roster") body = html`${cur.coach ? html`<p class="soft pad">Coach: ${cur.coach}</p>` : ""}${cur.groups.map((g) => html`<section class="panel" data-key="ro-${g.name}"><h2>${g.name}</h2><div class="tbl"><table class="ros"><tbody>${g.players.map((p) => html`<tr><td class="num">${p.no}</td><th scope="row"><a href="#~player/${lg}/${p.id}">${p.name}</a>${p.hurt && !/active/i.test(p.hurt) ? html` <span class="hurt">${p.hurt}</span>` : ""}</th><td>${p.pos}</td><td class="soft">${p.size}</td></tr>`)}</tbody></table></div></section>`)}`;
      else {
        const next = cur.findIndex((g) => g.state !== "post");
        const line = (g) => { const home = g.home.id === id, us = home ? g.home : g.away, them = home ? g.away : g.home, st = statusOf(g), hid = isHidden(g), res = g.state === "post" && !g.off ? (us.win ? "W" : them.win ? "L" : byKey[lg].sport === "soccer" ? "D" : "T") : "";
          return html`<a class="sc ${g.state === "in" ? "live" : ""}" data-key="${g.id}" href="#~game/${lg}/${g.id}"><span class="sc-d">${dayShort(g.date)}</span><span class="sc-o">${logo(them, { w: 30, on: "dark" })}<span>${g.neutral ? "v " : home ? "" : "at "}${them.name}${g.cup ? html`<small>${g.cup}</small>` : ""}</span></span><span class="sc-r">${g.state === "pre" ? html`${startLabel(g)}${g.tv[0] ? html`<small>${g.tv[0]}</small>` : ""}` : g.off ? g.off : hid ? "Hidden" : html`${res ? html`<b class="res ${res === "W" ? "w" : res === "L" ? "l" : ""}">${res}</b>` : html`<span class="pulse"></span>`}<span class="num">${us.score}-${them.score}</span>`}</span></a>`; };
        const coming = next < 0 ? [] : cur.slice(next), past = (next < 0 ? cur : cur.slice(0, next)).reverse();
        body = html`${coming.length ? html`<section class="panel" data-key="coming"><h2>Coming up</h2>${coming.map(line)}</section>` : ""}${past.length ? html`<section class="panel" data-key="past"><h2>Results</h2>${past.map(line)}</section>` : ""}${!cur.length ? empty("No games scheduled", "The schedule appears here when it's released.") : ""}`;
      }
      return html`<header class="thead">${logo(t, { on: "dark", w: 96 })}<h1>${t.full}</h1><p class="soft">${[t.record, t.standing || l.name].filter(Boolean).join(", ")}</p>${followBtn({ lg, id, name: t.name, abbr: t.abbr, logo: t.logo, color: t.color, alt: t.alt, kind: "team" })}</header>
        ${tabs([["games", "Games"], ["news", "News"], ["roster", "Roster"]], tab, "team-tab", "Team sections")}<div class="stack" data-key="tb-${tab}">${body}</div>`;
    },
  };
  return view;
}

/* ---- one player ---- */
export function playerPage([lg, id], ctx) {
  let p = null, err = false;
  const view = {
    title: "Player", every: () => 0,
    async load() { try { p = await player(lg, id); view.title = p.bio.displayName || "Player"; err = false; } catch { err = true; } },
    render() {
      if (!p) return err ? failed("This player") : loading(6);
      const b = p.bio, st = p.over.statistics, gl = p.over.gameLog, note = p.over.rotowire;
      const facts = [b.position?.displayName, b.team?.displayName, b.jersey ? `No. ${b.jersey}` : "", b.displayHeight, b.displayWeight, b.age ? `Age ${b.age}` : "", b.college?.name, b.citizenship].filter(Boolean);
      const cats = st?.categories || [{ displayName: st?.displayName || "Season", count: st?.labels?.length || 0 }];
      let at = 0;
      const seasons = st?.splits?.length ? cats.map((c) => { const from = at; at += c.count; const ix = Array.from({ length: c.count }, (_, i) => from + i); if (!ix.some((i) => st.splits.some((s) => s.stats[i] && s.stats[i] !== "0"))) return ""; return html`<h3>${c.displayName}</h3><div class="tbl"><table><thead><tr><th></th>${ix.map((i) => html`<th title="${st.displayNames?.[i] || ""}">${st.labels[i]}</th>`)}</tr></thead><tbody>${st.splits.map((s) => html`<tr><th scope="row">${s.displayName}</th>${ix.map((i) => html`<td>${s.stats[i]}</td>`)}</tr>`)}</tbody></table></div>`; }) : "";
      const log = (gl?.statistics || []).filter((g) => g.events?.length).slice(0, 2).map((g) => html`<div class="tbl"><table><thead><tr><th>${g.displayName || "Game"}</th>${g.labels.map((x) => html`<th>${x}</th>`)}</tr></thead><tbody>${g.events.map((e) => { const ev = gl.events?.[e.eventId]; return html`<tr><th scope="row">${ev ? html`<a href="#~game/${lg}/${e.eventId}">${monthDay(ev.gameDate || ev.date || Date.now())} ${ev.atVs === "@" ? "at " : "v "}${ev.opponent?.abbreviation || ""}</a>` : "Game"}</th>${e.stats.map((x) => html`<td>${x}</td>`)}</tr>`; })}</tbody></table></div>`);
      const name = b.displayName || b.fullName || "Player";
      return html`<header class="phead">${face(id, lg, 96)}<div><h1>${name}</h1><p class="soft">${facts.join(", ")}</p>${byKey[lg].kind === "field" ? followBtn({ lg, id, name, kind: "player" }) : b.team?.id ? html`<a class="btn" href="#~team/${lg}/${b.team.id}">${b.team.shortDisplayName || b.team.displayName}</a>` : ""}</div></header><div class="stack">
        ${note?.headline ? html`<section class="panel"><h2>Latest</h2><p>${note.headline}</p></section>` : ""}
        ${log.length ? html`<section class="panel"><h2>Recent games</h2>${log}</section>` : ""}
        ${st?.splits?.length ? html`<section class="panel"><h2>${st.displayName || "Season"}</h2>${seasons}</section>` : ""}
        ${!log.length && !st?.splits?.length ? empty("No stats to show", "Stats appear once the season is under way.") : ""}</div>`;
    },
  };
  return view;
}

/* ---- a golf tournament or race weekend ---- */
export function eventPage([lg, id], ctx) {
  let ev = null, err = false, ses = null, open = "", all = false, video, looking = false;
  const view = {
    title: "Event", look: "night", every: () => (ev?.state === "in" ? 30000 : 0),
    async load() { try { const l = await board(lg, sportsToday()); ev = l.find((e) => e.id === id) || l[0]; if (!ev) throw 0; view.title = ev.name; view.wash = [`#${byKey[lg].tint}`, `#${byKey[lg].tint}`]; err = false; } catch { err = true; } },
    act(name, v) { if (name === "ses") ses = +v; else if (name === "card") open = open === v ? "" : v; else if (name === "all") all = !all; else if (name === "reveal") reveal(id); else return false; ctx.update(); return true; },
    render() {
      if (!ev) return err ? failed("This event") : loading(8);
      const racing = ev.sport === "racing", i = ses ?? ev.main, s = ev.sessions[i], live = s.state === "in";
      const head = html`<div class="hero-g ev" data-key="bb"><p class="h-when">${live ? html`<span class="pulse"></span>` : ""}${s.state === "pre" ? (racing ? `${weekday(s.date)} ${clockTime(s.date)}` : "Upcoming") : s.detail}</p><h1>${ev.name}</h1><p class="soft">${[dates(ev), ev.city, s.tv[0]].filter(Boolean).join(", ")}</p>${isHidden(ev) ? html`<button type="button" class="btn" data-act="reveal" data-v="${id}">Show the results</button>` : ""}</div>`;
      if (isHidden(ev)) return head;
      const mine = s.rows.filter((r) => isFollowed(lg, r.id)), rows = all || racing ? s.rows : s.rows.slice(0, 25);
      const line = (r, pin) => { const k = `${pin ? "p" : ""}${r.id || r.name}`, isOpen = open === k; return html`<li data-key="${k}" class="${isFollowed(lg, r.id) ? "is-mine" : ""}"><div class="lb"><span class="num pos">${r.pos}</span>${r.flag ? html`<img class="flag" src="${r.flag}" alt="${r.country}" loading="lazy">` : ""}${racing || !r.rounds.length ? html`<a class="nm" href="#~player/${lg}/${r.id}">${r.name}</a>` : html`<button type="button" class="nm" data-act="card" data-v="${k}" aria-expanded="${isOpen ? "true" : "false"}">${r.name}</button>`}${r.thru ? html`<span class="soft">${r.thru === "F" ? "Done" : `Thru ${r.thru}`}</span>` : ""}${racing ? "" : html`<b class="lb-s num" data-flip>${r.score}</b>`}</div>${isOpen ? card(r, lg) : ""}</li>`; };
      const link = wantsLink(ev), off = link ? offsite(officialLink(ev, video)) : "";
      if (link && !looking) { looking = true; findVideo(ev).catch(() => null).then((v) => { video = v; ctx.update(); }); }
      return html`${head}${ev.sessions.length > 1 ? tabs(ev.sessions.map((x, n) => [n, x.name]), i, "ses", "Session") : ""}<div class="stack">${s.state === "pre" && !racing ? "" : racing ? raceField(ev, s) : golfField(ev, s, open)}${off}
        ${mine.length ? html`<section class="panel"><h2>Following</h2><ol class="lbs">${mine.map((r) => line(r, true))}</ol></section>` : ""}
        ${s.rows.length && s.state !== "pre" ? html`<section class="panel" data-key="lb-${i}">${racing ? "" : html``}<ol class="lbs">${rows.map((r) => line(r))}</ol>${!racing && s.rows.length > 25 ? html`<button type="button" class="more" data-act="all">${all ? "Show the top 25" : `Show all ${s.rows.length} players`}</button>` : ""}</section>` : empty(s.state === "pre" ? `Starts ${weekday(s.date)} at ${clockTime(s.date)}` : "Results aren't posted yet")}</div>`;
    },
  };
  return view;
}
function card(r, lg) {
  const nine = (rd, a, b) => { const hs = rd.holes.filter((h) => h.n >= a && h.n <= b); return hs.length ? html`<div class="nine">${hs.map((h) => { const d = h.d === "E" ? 0 : Number(h.d); return html`<span><small>${h.n}</small><i class="${d <= -2 ? "eagle" : d === -1 ? "birdie" : d === 1 ? "bogey" : d > 1 ? "dbl" : ""}">${h.s}</i></span>`; })}</div>` : ""; };
  return html`<div class="card-w">${[...r.rounds].reverse().map((rd) => html`<h3>Round ${rd.n}: ${rd.total}${rd.par ? ` (${rd.par})` : ""}</h3>${nine(rd, 1, 9)}${nine(rd, 10, 18)}`)}<p class="card-k"><i class="birdie"></i> under par <i class="bogey"></i> over par</p><div class="btns">${followBtn({ lg, id: r.id, name: r.name, kind: "player" })}<a class="btn" href="#~player/${lg}/${r.id}">Player page</a></div></div>`;
}

/* ---- search ---- */
export function searchPage(_, ctx) {
  let q = "", res = null, busy = false, err = false, timer = 0, seq = 0;
  return {
    title: "Search", every: () => 0, focus: "[data-q]", async load() {},
    input(v) {
      q = v.trim(); clearTimeout(timer); const me = ++seq;
      if (q.length < 2) { res = null; busy = err = false; return ctx.update(); }
      busy = true;
      timer = setTimeout(async () => { try { const r = await search(q); if (me === seq) { res = r; err = false; } } catch { if (me === seq) err = true; } if (me === seq) { busy = false; ctx.update(); } }, 220);
    },
    render() {
      const list = res ? [...res].sort((a, b) => Number(a.kind === "player") - Number(b.kind === "player")) : [];
      return html`<label class="searchbar live" data-key="q">${icon.search}<span class="vh">Team or player</span><input data-q type="search" placeholder="Team or player" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>
        <div data-key="res">${err ? failed("Search") : list.length ? html`<ul class="results">${list.map((r) => html`<li data-key="${r.lg}-${r.id}-${r.kind}"><a href="#~${r.kind}/${r.lg}/${r.id}">${r.kind === "team" ? logo(r, { w: 36 }) : face(r.id, r.lg, 36)}<span><b>${r.name}</b><span class="soft">${[byKey[r.lg].name, r.team].filter(Boolean).join(", ")}</span></span></a>${r.kind === "team" || byKey[r.lg].kind === "field" ? followBtn({ lg: r.lg, id: r.id, name: r.name, abbr: r.abbr, logo: r.logo, kind: r.kind }) : ""}</li>`)}</ul>`
          : res && !busy ? empty(`No match for "${q}"`, "Try a city, school or last name.") : busy ? loading(4) : html`<p class="soft pad">Search every league in the app. College teams appear once per sport.</p>`}</div>`;
    },
  };
}

/* ---- settings ---- */
export function settingsPage(_, ctx) {
  const sw = (key, label, text) => html`<label class="sw"><span><b>${label}</b><span class="soft">${text}</span></span><input type="checkbox" role="switch" data-act="sw" data-v="${key}" ${prefs[key] ? "checked" : ""}></label>`;
  return {
    title: "Settings", every: () => 0, async load() {},
    act(name, v) {
      if (name === "theme") save({ theme: v });
      else if (name === "tv") save({ tv: v });
      else if (name === "sw") save({ [v]: !prefs[v] });
      else if (name === "lg-on") save({ leagues: prefs.leagues.map((l) => (l.key === v ? { ...l, on: !l.on } : l)) });
      else if (name === "lg-up" || name === "lg-dn") { const l = [...prefs.leagues], i = l.findIndex((x) => x.key === v), j = i + (name === "lg-up" ? -1 : 1); if (l[j]) [l[i], l[j]] = [l[j], l[i]]; save({ leagues: l }); }
      else if (name === "lg-reset") resetOrder();
      else return false;
      ctx.update(); return true;
    },
    render: () => html`<div class="stack">
      <section class="panel"><h2>Appearance</h2>${tabs([["night", "Dark"], ["day", "Light"], ["auto", "Match phone"]], prefs.theme, "theme", "Appearance")}</section>
      <section class="panel"><h2>Scores</h2>${sw("hideScores", "Hide scores", "For watching later. Open a game to uncover its score.")}${sw("showLine", "Show odds", "Spread, money line and total, before and during games. Plain numbers, no sportsbook links.")}</section>
      <section class="panel"><h2>Where to watch</h2><p class="soft">Streaming services always open their own app. This is for games on a TV channel such as NBC or TNT.</p>${tabs([["yttv", "YouTube TV"], ["own", "The network's app"]], prefs.tv, "tv", "Where TV channels open")}</section>
      <section class="panel"><h2>Leagues</h2><p class="soft">Turn off what you don't follow. The order here is the order of the tabs. You can also hold a tab and drag it.</p>
        <ul class="lgs">${prefs.leagues.map((l, i) => html`<li data-key="lg-${l.key}"><label><input type="checkbox" role="switch" data-act="lg-on" data-v="${l.key}" ${l.on ? "checked" : ""}><span>${byKey[l.key].name}</span></label><button type="button" class="ib" data-act="lg-up" data-v="${l.key}" aria-label="Move ${byKey[l.key].name} up" ${i ? "" : "disabled"}>${icon.up}</button><button type="button" class="ib" data-act="lg-dn" data-v="${l.key}" aria-label="Move ${byKey[l.key].name} down" ${i < prefs.leagues.length - 1 ? "" : "disabled"}>${icon.down}</button></li>`)}</ul><button type="button" class="more reset" data-act="lg-reset">Reset tab order</button></section>
      <section class="panel"><h2>No ads</h2><p class="soft">This page is only allowed to run its own code, so ad scripts and ad frames can't load. Betting promos and sponsored stories are left out of the news, and sponsors' names are taken off bowls, races and tournaments. Your settings stay on this device.</p></section></div>`,
  };
}
