// Scores: every league on one page for the chosen day.
import { html, sportsToday, addDays, fromYmd, weekday, clockTime, relDay, dayLong } from "../util.js";
import { board as fetchBoard } from "../api.js";
import { byKey } from "../leagues.js";
import { activeLeagues, isFollowed, prefs, cachedBoard, cacheBoard, learnColor } from "../store.js";
import { gameRow, fieldRow, panel, empty, loading, icon, leagueMenu, topBar } from "../parts.js";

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
  title: "Scores",
  tint: () => byKey[filter]?.tint || "",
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

    const body = [], cards = (list) => html`<div class="cards">${list.map((g) => row(g, { league: true, card: true }))}</div>`;
    const isCard = (g) => g.state === "in" && !g.field;
    if (filter === "all" || filter === "live") {
      const pool = filter === "live" ? live : all, used = new Set(), take = (l) => { l.forEach((g) => used.add(g.lg + g.id)); return l; }, left = (l) => l.filter((g) => !used.has(g.lg + g.id));
      const yours = take(sortGames(pool.filter(mine))), hot = yours.filter(isCard), calm = yours.filter((g) => !isCard(g));
      if (hot.length) body.push(html`<div class="wide" data-key="hot">${cards(hot)}</div>`);
      if (calm.length) body.push(panel("Your teams", calm.map((g) => row(g, { league: true })), { key: "yours" }));
      const now = sortGames(left(live)), shelf = now.filter(isCard);
      if (filter === "live") { if (now.length) body.push(html`<div class="wide" data-key="now">${cards(shelf)}</div>`, now.some((g) => g.field) ? panel("Under way", now.filter((g) => g.field).map((g) => row(g, { league: true })), { key: "way" }) : ""); }
      else {
        // The closest games go on a shelf you can swipe; the rest stay in their league.
        const top = shelf.length > 2 ? take(shelf.slice(0, 10)) : [];
        if (top.length) body.push(html`<section class="wide" data-key="shelf"><h2 class="sec"><button type="button" data-act="filter" data-v="live">Live now${icon.next}</button><span class="soft">${live.length} on</span></h2><div class="shelf">${top.map((g) => row(g, { league: true, card: true }))}</div></section>`);
        for (const { l, games } of per) {
          const rest = sortGames(left(games)); if (!rest.length) continue;
          const cap = l.college ? 8 : 16, open = expanded.has(l.key) || rest.length <= cap + 2;
          body.push(panel(l.name, html`${(open ? rest : sortGames([...rest].sort((a, b) => ORDER[a.state] - ORDER[b.state] || best(a) - best(b)).slice(0, cap))).map((g) => row(g))}${rest.length > cap + 2 ? html`<button type="button" class="more" data-key="more-${l.key}" data-act="more" data-v="${l.key}">${open ? "Show fewer" : `Show all ${rest.length} games`}</button>` : ""}`, { key: l.key, href: `#/tables/${l.key}` }));
        }
      }
    } else {
      const l = byKey[filter], list = sortGames(gamesFor(filter)), hot = list.filter((g) => isCard(g) && mine(g)), rest = [...list.filter((g) => mine(g) && !isCard(g)), ...list.filter((g) => !mine(g))];
      if (hot.length) body.push(html`<div class="wide" data-key="hot">${cards(hot)}</div>`);
      if (rest.length) body.push(panel(l.name, rest.map((g) => row(g, { rows: 12 })), { key: filter, href: `#/tables/${filter}`, cls: "wide flow" }));
    }
    let view = body;
    if (!body.length) {
      const what = filter === "live" ? "Nothing is being played right now" : filter === "all" ? "No games on this day" : `No ${byKey[filter].name} games on this day`;
      view = waiting ? loading(6) : bad.length ? empty(bad.length === per.length ? "Scores didn't load" : "Some scores didn't load", "Check your connection, then try again.", html`<button type="button" class="btn" data-act="retry">Try again</button>`)
        : empty(what, filter === "live" ? "Games show up here the moment they start." : "Pick another day above.");
    }
    const menu = leagueMenu([[["all", "All leagues", "All"], ["live", `Live now${live.length ? ` (${live.length})` : ""}`, "Live"]], leagues.map((l) => [l.key, l.name, l.label])], filter, "filter");
    return html`
      ${topBar("Scores", menu, html`<a class="ib" href="#~settings" aria-label="Settings">${icon.gear}</a>`)}
      <div class="dayrow" data-key="dayrow"><div class="days" data-center="${day}">
        ${days.map((d) => html`<button type="button" class="day" data-key="d-${d}" data-act="day" data-v="${d}" aria-label="${dayLong(fromYmd(d))}" aria-pressed="${d === day ? "true" : "false"}">${/day$|^Tomorrow$/.test(relDay(d, today)) ? relDay(d, today) : `${weekday(fromYmd(d))} ${fromYmd(d).getDate()}`}</button>`)}</div>
        <label class="day pick">${icon.cal}<span class="vh">Pick a date</span><input type="date" data-date value="${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}"></label>
      </div>
      ${bad.length && bad.length < per.length ? html`<p class="stale" data-key="stale">${bad.map((b) => b.l.label).join(", ")} didn't refresh. Trying again shortly.</p>` : ""}
      ${!prefs.follows.length && filter === "all" ? html`<a class="hint" data-key="hint" href="#~search"><span><b>Pick your teams</b>Their games go to the top, and the app takes their color.</span>${icon.next}</a>` : ""}
      <div class="board" data-key="body">${view}</div>
      ${updated ? html`<p class="foot" data-key="foot">Updated ${clockTime(updated)}</p>` : ""}`;
  },
};
