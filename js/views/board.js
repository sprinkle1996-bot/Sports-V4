// Scores: your teams, what's live, everything, or one league.
import { html, sportsToday, addDays, fromYmd, weekday, clockTime, relDay, dayLong } from "../util.js";
import { board as fetchBoard } from "../api.js";
import { byKey } from "../leagues.js";
import { activeLeagues, isFollowed, prefs, cachedBoard, cacheBoard, learnColor, save } from "../store.js";
import { gameRow, fieldRow, panel, empty, loading, icon, topBar, noTeams } from "../parts.js";
import { sel, current, leagueBar } from "../leaguebar.js";
import { loadTeams, followed, unfollow } from "./teams.js";

const data = new Map(); // "nfl|20261231" -> { games, at, err }
const slot = (lg, day) => (byKey[lg].kind === "field" ? `${lg}|` : `${lg}|${day}`);
let day = sportsToday(), followToday = true, show = "all", showFor = "";
const expanded = new Set();

const old = cachedBoard();
if (old?.day === day) for (const [k, games] of Object.entries(old.data || {})) data.set(k, { games, at: old.at, old: true });

const inPlay = (g) => g.state === "in";
const byTime = (a, b) => Date.parse(a.date) - Date.parse(b.date);
const ORDER = { in: 0, pre: 1, post: 2 };
const sortGames = (l) => [...l].sort((a, b) => ORDER[a.state] - ORDER[b.state] || Number(b.tight || 0) - Number(a.tight || 0) || byTime(a, b));
const best = (g) => (byKey[g.lg].college ? Math.min(g.home?.rank || 99, g.away?.rank || 99) : 99);
const mine = (g) => (g.field ? g.sessions[g.main]?.rows.some((r) => isFollowed(g.lg, r.id)) : isFollowed(g.lg, g.home.id) || isFollowed(g.lg, g.away.id));

// Tournaments and race weekends belong to every day they cover.
export function onDay(g, d) {
  if (!g.field) return true;
  if (g.sport === "racing") return g.sessions.some((s) => sportsToday(new Date(s.date)) === d);
  return d >= g.date.slice(0, 10).replace(/-/g, "") && d <= (g.end || g.date).slice(0, 10).replace(/-/g, "");
}
const gamesFor = (lg) => (data.get(slot(lg, day))?.games || []).filter((g) => sel.pick === lg || onDay(g, day));
const row = (g, o = {}) => (g.field ? fieldRow(g, { day, ...o }) : gameRow(g, { day, ...o }));

export function pickBoard(d) { day = d; followToday = d === sportsToday(); }

// Safari on iPhone keeps space for its own buttons (on iPhone Duo, the whole
// side column) and a page can't draw there. Only a Home Screen app gets it.
const inSafari = /iPhone/.test(navigator.userAgent) && !navigator.standalone;
const isDuo = [[466, 678], [669, 951]].some(([a, b]) => Math.abs(Math.min(screen.width, screen.height) - a) < 9 && Math.abs(Math.max(screen.width, screen.height) - b) < 9);
const homeHint = () => (!inSafari || prefs.noHomeHint ? "" : html`<div class="hint home" data-key="home"><span><b>Get the full screen</b>${isDuo ? "Safari keeps the side column for its own buttons. Tap Share, then Add to Home Screen, and open Sports from there." : "Tap Share, then Add to Home Screen, and open Sports from there."}</span><button type="button" class="ib" data-act="nohome" aria-label="Dismiss">${icon.close}</button></div>`);

export const boardView = {
  title: "Scores",
  tint: () => byKey[sel.pick]?.tint || "",
  every: () => 5000,
  async load(force, paint) {
    if (followToday || current() === "live") pickBoard(sportsToday());
    if (current() === "yours") loadTeams(force, paint);
    const now = Date.now(), leagues = activeLeagues(), today = day === sportsToday();
    const due = leagues.filter((l) => {
      const s = data.get(slot(l.key, day));
      if (force || !s || s.old) return true;
      const age = now - s.at;
      if (s.err) return age > 20000;
      if (s.games.some((g) => inPlay(g) || (g.state === "pre" && Date.parse(g.date) - now < 600000 && now - Date.parse(g.date) < 6 * 3600e3))) return age > (l.kind === "field" ? 60000 : 15000);
      return age > (today ? 300000 : 1800000);
    });
    if (!due.length) return false;
    const at = day;
    await Promise.all(due.map(async (l) => {
      const k = slot(l.key, at), prev = data.get(k);
      try { data.set(k, { games: await fetchBoard(l.key, at), at: Date.now() }); for (const g of data.get(k).games) if (g.home) { learnColor(l.key, g.home); learnColor(l.key, g.away); } }
      catch (e) { data.set(k, { games: prev?.games || [], at: Date.now(), err: true, since: prev?.err ? prev.since : prev?.at || 0 }); }
      paint();
    }));
    if (at === sportsToday()) {
      const d = {};
      for (const l of leagues) { const s = data.get(slot(l.key, at)); if (s?.games.length) d[slot(l.key, at)] = s.games.map((g) => (g.field ? { ...g, sessions: g.sessions.map((x) => ({ ...x, rows: x.rows.slice(0, 8).map((r) => ({ ...r, rounds: [] })) })) } : g)); }
      cacheBoard({ day: at, at: Date.now(), data: d });
    }
    return true;
  },
  act(name, v) {
    if (name === "day") pickBoard(v);
    else if (name === "show") show = v;
    else if (name === "unfollow") unfollow(v);
    else if (name === "nohome") save({ noHomeHint: true });
    else if (name === "more") expanded.has(v) ? expanded.delete(v) : expanded.add(v);
    else return false;
    return true;
  },
  render() {
    const leagues = activeLeagues(), today = sportsToday();
    const pick = current(); if (pick === "live") pickBoard(today);
    if (showFor !== `${pick}|${day}`) { showFor = `${pick}|${day}`; show = "all"; }
    const per = leagues.map((l) => ({ l, s: data.get(slot(l.key, day)), games: gamesFor(l.key) }));
    const all = per.flatMap((p) => p.games), live = all.filter(inPlay);
    if (day === today) sel.live = live.length;
    const scope = byKey[pick] ? per.filter((p) => p.l.key === pick) : per, waiting = scope.some((p) => !p.s), bad = scope.filter((p) => p.s?.err);
    const days = Array.from({ length: 15 }, (_, i) => addDays(today, i - 7));
    if (!days.includes(day)) days[day < days[0] ? "unshift" : "push"](day);
    const updated = Math.max(0, ...per.map((p) => (p.s && !p.s.err ? p.s.at : 0)));

    let shows = "";
    const body = [], cards = (list) => html`<div class="cards">${list.map((g) => row(g, { league: true, card: true }))}</div>`;
    const isCard = (g) => g.state === "in" && !g.field;
    if (pick === "yours") {
      const list = sortGames(all.filter(mine)), hot = list.filter(isCard), calm = list.filter((g) => !isCard(g));
      if (hot.length) body.push(html`<div class="wide" data-key="hot">${cards(hot)}</div>`);
      if (calm.length) body.push(panel(/day$|^Tomorrow$/.test(relDay(day, today)) ? relDay(day, today) : dayLong(fromYmd(day)), calm.map((g) => row(g, { league: true })), { key: "yours", cls: "games wide flow" }));
      else if (!hot.length && prefs.follows.length && !waiting) body.push(html`<p class="soft none wide" data-key="none">None of your teams play ${day === today ? "today" : "on this day"}.</p>`);
    } else if (pick === "all" || pick === "live") {
      const pool = pick === "live" ? live : all, used = new Set(), take = (l) => { l.forEach((g) => used.add(g.lg + g.id)); return l; }, left = (l) => l.filter((g) => !used.has(g.lg + g.id));
      const yours = take(sortGames(pool.filter(mine))), hot = yours.filter(isCard), calm = yours.filter((g) => !isCard(g));
      if (hot.length) body.push(html`<div class="wide" data-key="hot">${cards(hot)}</div>`);
      if (calm.length) body.push(panel("Your teams", calm.map((g) => row(g, { league: true })), { key: "yours", cls: "games" }));
      const now = sortGames(left(live)), shelf = now.filter(isCard);
      if (pick === "live") { if (now.length) body.push(html`<div class="wide" data-key="now">${cards(shelf)}</div>`, now.some((g) => g.field) ? panel("Under way", now.filter((g) => g.field).map((g) => row(g, { league: true })), { key: "way", cls: "games" }) : ""); }
      else {
        // The closest games go on a shelf you can swipe; the rest stay in their league.
        const top = shelf.length > 2 ? take(shelf.slice(0, 10)) : [];
        if (top.length) body.push(html`<section class="wide" data-key="shelf"><h2 class="sec"><button type="button" data-act="league" data-v="live">Live now${icon.next}</button><span class="soft">${live.length} on</span></h2><div class="shelf">${top.map((g) => row(g, { league: true, card: true }))}</div></section>`);
        for (const { l, games } of per) {
          const rest = sortGames(left(games)); if (!rest.length) continue;
          const cap = l.college ? 8 : 16, open = expanded.has(l.key) || rest.length <= cap + 2;
          body.push(panel(l.name, html`${(open ? rest : sortGames([...rest].sort((a, b) => ORDER[a.state] - ORDER[b.state] || best(a) - best(b)).slice(0, cap))).map((g) => row(g))}${rest.length > cap + 2 ? html`<button type="button" class="more" data-key="more-${l.key}" data-act="more" data-v="${l.key}">${open ? "Show fewer" : `Show all ${rest.length} games`}</button>` : ""}`, { key: l.key, act: l.key, cls: "games" }));
        }
      }
    } else {
      const l = byKey[pick], every = gamesFor(pick), is = { all: () => true, top: (g) => best(g) <= 25, live: inPlay, final: (g) => g.state === "post" };
      const some = (k) => { const n = every.filter(is[k]).length; return n && n < every.length ? n : 0; };
      const opts = l.kind === "field" ? [] : [l.college && some("top") && ["top", "Top 25"], some("live") && ["live", `Live ${some("live")}`], some("final") && ["final", `Final ${some("final")}`]].filter(Boolean);
      if (!opts.some(([k]) => k === show)) show = "all";
      if (every.length) shows = html`<div class="chips" data-key="chips">${opts.length ? html`<div role="group" aria-label="Which games">${[["all", `All ${every.length}`], ...opts].map(([k, t]) => html`<button type="button" data-key="s-${k}" data-act="show" data-v="${k}" aria-pressed="${k === show ? "true" : "false"}">${t}</button>`)}</div>` : html`<h2>${l.name}</h2>`}<a href="#/tables/${pick}">${l.kind === "field" ? "Season standings" : "Standings"}${icon.next}</a></div>`;
      const list = sortGames(every.filter(is[show])), hot = list.filter((g) => isCard(g) && mine(g)), rest = [...list.filter((g) => mine(g) && !isCard(g)), ...list.filter((g) => !mine(g))];
      if (hot.length) body.push(html`<div class="wide" data-key="hot">${cards(hot)}</div>`);
      if (rest.length) body.push(panel("", rest.map((g) => row(g, { rows: 12 })), { key: pick, cls: "games wide flow" }));
    }
    let view = body;
    if (pick === "yours" && !prefs.follows.length) view = noTeams("Follow a team and its games show up here, with its next one when it's off.");
    else if (!body.length) {
      const what = pick === "yours" ? "" : pick === "live" ? "Nothing is being played right now" : pick === "all" ? "No games on this day" : `No ${byKey[pick].label} games on this day`;
      view = waiting ? loading(6) : bad.length ? empty(bad.length === scope.length ? "Scores didn't load" : "Some scores didn't load", "Check your connection, then try again.", html`<button type="button" class="btn" data-act="retry">Try again</button>`)
        : empty(what, what === "" ? "" : pick === "live" ? "Games show up here the moment they start." : "Pick another day above.");
    }
    const shown = new Set(all.filter(mine).map((g) => g.lg + g.id));
    return html`
      ${topBar("Scores")}${leagueBar(pick)}
      ${pick === "live" ? "" : html`<div class="dayrow" data-key="dayrow"><div class="days" data-center="${day}">
        ${days.map((d) => html`<button type="button" class="day" data-key="d-${d}" data-act="day" data-v="${d}" aria-label="${dayLong(fromYmd(d))}" aria-pressed="${d === day ? "true" : "false"}">${/day$|^Tomorrow$/.test(relDay(d, today)) ? relDay(d, today) : `${weekday(fromYmd(d))} ${fromYmd(d).getDate()}`}</button>`)}</div>
        <label class="day pick">${icon.cal}<span class="vh">Pick a date</span><input type="date" data-date value="${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}"></label>
      </div>`}${shows}${homeHint()}
      ${bad.length && bad.length < scope.length ? html`<p class="stale" data-key="stale">${bad.map((b) => b.l.label).join(", ")} didn't refresh. Trying again shortly.</p>` : ""}
      ${!prefs.follows.length && pick === "all" ? html`<a class="hint" data-key="hint" href="#~search"><span><b>Pick your teams</b>Their games go to the top, and the app takes their color.</span>${icon.next}</a>` : ""}
      <div class="board" data-key="b-${pick}-${day}">${view}</div>
      ${pick === "yours" && prefs.follows.length ? followed(shown) : ""}
      ${updated ? html`<p class="foot" data-key="foot">Updated ${clockTime(updated)}</p>` : ""}`;
  },
};
