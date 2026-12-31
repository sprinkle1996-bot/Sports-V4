// The board: every league on one page for the chosen day.
import { html, sportsToday, addDays, fromYmd, weekday, dayLong, clockTime } from "../util.js";
import { board as fetchBoard } from "../api.js";
import { byKey } from "../leagues.js";
import { activeLeagues, isFollowed, prefs, cachedBoard, cacheBoard } from "../store.js";
import { gameRow, fieldRow, panel, empty, loading, icon } from "../parts.js";

const data = new Map(); // "nfl|20261231" -> { games, at, err }
const slot = (lg, day) => (byKey[lg].kind === "field" ? `${lg}|` : `${lg}|${day}`);
let day = sportsToday(), filter = "all", followToday = true;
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
const gamesFor = (lg) => (data.get(slot(lg, day))?.games || []).filter((g) => filter === lg || onDay(g, day));
const row = (g, o = {}) => (g.field ? fieldRow(g, { day, ...o }) : gameRow(g, { day, ...o }));

export function pickBoard({ d, f }) {
  if (d) { day = d; followToday = d === sportsToday(); }
  if (f) filter = f;
}

export const boardView = {
  title: "Board",
  every: () => 5000,
  async load(force, paint) {
    if (followToday) day = sportsToday();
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
      try { data.set(k, { games: await fetchBoard(l.key, at), at: Date.now() }); }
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
    if (name === "day") pickBoard({ d: v });
    else if (name === "filter") filter = v;
    else if (name === "more") expanded.has(v) ? expanded.delete(v) : expanded.add(v);
    else return false;
    return true;
  },
  render() {
    const leagues = activeLeagues(), today = sportsToday();
    if (filter !== "all" && filter !== "live" && !leagues.some((l) => l.key === filter)) filter = "all";
    const per = leagues.map((l) => ({ l, s: data.get(slot(l.key, day)), games: gamesFor(l.key) }));
    const all = per.flatMap((p) => p.games), live = all.filter(inPlay);
    const waiting = per.some((p) => !p.s), bad = per.filter((p) => p.s?.err);
    const days = Array.from({ length: 15 }, (_, i) => addDays(today, i - 7));
    if (!days.includes(day)) days[day < days[0] ? "unshift" : "push"](day);
    const updated = Math.max(0, ...per.map((p) => (p.s && !p.s.err ? p.s.at : 0)));

    let body = [];
    if (filter === "all" || filter === "live") {
      const pool = filter === "live" ? live : all;
      const yours = sortGames(pool.filter(mine)), used = new Set(yours.map((g) => g.lg + g.id));
      if (yours.length) body.push(panel("Your teams", yours.map((g) => row(g, { league: true })), { key: "yours" }));
      const now = sortGames(live.filter((g) => !used.has(g.lg + g.id)));
      if (now.length) { body.push(panel("Playing now", now.map((g) => row(g, { league: true })), { key: "now" })); now.forEach((g) => used.add(g.lg + g.id)); }
      if (filter === "all") for (const { l, games } of per) {
        const rest = sortGames(games.filter((g) => !used.has(g.lg + g.id)));
        if (!rest.length) continue;
        const cap = l.college ? 8 : 16, open = expanded.has(l.key) || rest.length <= cap + 2;
        body.push(panel(l.name, html`${(open ? rest : sortGames([...rest].sort((a, b) => ORDER[a.state] - ORDER[b.state] || best(a) - best(b)).slice(0, cap))).map((g) => row(g))}${rest.length > cap + 2 ? html`<button type="button" class="more" data-key="more-${l.key}" data-act="more" data-v="${l.key}">${open ? "Show fewer" : `Show all ${rest.length} games`}</button>` : ""}`, { key: l.key }));
      }
    } else {
      const l = byKey[filter], list = sortGames(gamesFor(filter));
      const yours = list.filter(mine), rest = list.filter((g) => !mine(g));
      if (list.length) body.push(panel(l.name, [...yours, ...rest].map((g) => row(g, { rows: 12 })), { key: filter }));
    }
    if (!body.length) {
      const what = filter === "live" ? "Nothing is being played right now" : filter === "all" ? "No games on this day" : `No ${byKey[filter].name} games on this day`;
      body = waiting ? loading(6) : bad.length ? empty(bad.length === per.length ? "Scores didn't load" : "Some scores didn't load", "Check your connection, then try again.", html`<button type="button" class="btn" data-act="retry">Try again</button>`)
        : empty(what, filter === "live" ? "Games show up here the moment they start." : "Pick another day above.");
    }
    return html`
      <header class="top" data-key="top">
        <h1>${dayLong(fromYmd(day))}</h1>
        <div class="top-act"><a class="ib" href="#~search" aria-label="Search teams and players">${icon.search}</a><a class="ib" href="#~settings" aria-label="Settings">${icon.gear}</a></div>
      </header>
      <div class="days" data-key="days" data-center="${day}">
        ${days.map((d) => html`<button type="button" class="day" data-key="d-${d}" data-act="day" data-v="${d}" aria-pressed="${d === day ? "true" : "false"}"><span>${d === today ? "Today" : weekday(fromYmd(d))}</span><b>${fromYmd(d).getDate()}</b></button>`)}
        <label class="day pick" data-key="pick">${icon.cal}<span class="vh">Pick a date</span><input type="date" data-date value="${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}"></label>
      </div>
      <div class="filters" data-key="filters" role="group" aria-label="Show">
        ${[["all", "All"], ["live", live.length ? `Live ${live.length}` : "Live"], ...leagues.map((l) => [l.key, l.label])].map(([k, t]) => { const p = per.find((x) => x.l.key === k); return html`<button type="button" data-act="filter" data-v="${k}" data-key="f-${k}" aria-pressed="${k === filter ? "true" : "false"}" class="${p && p.s && !p.games.some((g) => onDay(g, day)) ? "quiet" : ""}">${k === "live" && live.length ? html`<span class="lamp"></span>` : ""}${t}</button>`; })}
      </div>
      ${bad.length && bad.length < per.length ? html`<p class="stale" data-key="stale">${bad.map((b) => b.l.label).join(", ")} didn't refresh. Trying again shortly.</p>` : ""}
      ${!prefs.follows.length && filter === "all" ? html`<a class="hint" data-key="hint" href="#~search"><b>Pick your teams</b><span>Their games go to the top of this page.</span></a>` : ""}
      <div class="board" data-key="body">${body}</div>
      ${updated ? html`<p class="foot" data-key="foot">Updated ${clockTime(updated)}</p>` : ""}`;
  },
};
