// Talks to ESPN's public feeds and the news Worker, and turns their
// replies into the small, flat shapes the views use.
import { readLine } from "./odds.js";
import { byKey, byPath } from "./leagues.js";
import { isPromo, plainName, plainText } from "./clean.js";
import { safeUrl, sportsToday } from "./util.js";

const SITE = "https://site.api.espn.com/apis/site/v2/sports";
const STAND = "https://site.api.espn.com/apis/v2/sports";
const WEB = "https://site.web.api.espn.com/apis";
export const NEWS = "https://sportshub-news.sprinkle1996.workers.dev";

/* ---- fetching ---- */
const inflight = new Map();
const cache = new Map();
export async function getJson(url, { ttl = 0, timeout = 12000, again = true } = {}) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  if (inflight.has(url)) return inflight.get(url);
  const once = async () => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(url, { signal: ctl.signal, credentials: "omit", referrerPolicy: "no-referrer" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (ttl) {
        cache.set(url, { at: Date.now(), data });
        if (cache.size > 80) cache.delete(cache.keys().next().value);
      }
      return data;
    } finally { clearTimeout(t); }
  };
  // One quiet retry: ESPN drops the odd request, and phones change networks.
  const job = once().catch(async (e) => { if (!again) throw e; await new Promise((r) => setTimeout(r, 700)); return once(); }).finally(() => inflight.delete(url));
  inflight.set(url, job);
  return job;
}
// Soccer data is also filed under "all", which covers cups and Europe and
// still answers when a league's own address doesn't.
const orAll = (path, rest, opts) => getJson(`${SITE}/${path}/${rest}`, { ...opts, again: !path.startsWith("soccer/") })
  .catch((e) => { if (!path.startsWith("soccer/")) throw e; return getJson(`${SITE}/soccer/all/${rest}`, opts); });

/* ---- pictures ---- */
export const darkLogo = (u) => (u || "").replace(/\/teamlogos\/([a-z]+)\/500\//, "/teamlogos/$1/500-dark/");
const logoOf = (t) => {
  const u = safeUrl(t?.logo || t?.logos?.find((l) => l.rel?.includes("default"))?.href || t?.logos?.[0]?.href || "");
  return u.replace("/scoreboard/", "/").replace("/500-dark/", "/500/");
};
export const small = (u, w = 80) => {
  const s = safeUrl(u);
  const m = s.match(/^https:\/\/a\.espncdn\.com(\/(?:i|photo|guid|media)\/.+)$/);
  return m ? `https://a.espncdn.com/combiner/i?img=${m[1]}&w=${w}&h=${/^\/photo|\/media/.test(m[1]) ? Math.round(w * 0.5625) : w}&scale=crop&cquality=80` : s;
};

/* ---- one game ---- */
const scoreOf = (s) => (s && typeof s === "object" ? s.displayValue ?? String(s.value ?? "") : s ?? "");
const recordOf = (c) => {
  const r = c.records || c.record;
  if (!Array.isArray(r)) return "";
  const x = r.find((i) => i.type === "total" || i.name === "overall") || r[0];
  return x?.summary || x?.displayValue || "";
};
const hex = (c) => String(c || "").replace("#", "");
// Cricket scores arrive as "112 (16.4/20 ov, target 196)"; split off the overs.
const cricketScore = (c) => {
  const l = (c.linescores || []).filter((x) => x.isBatting).pop();
  if (!l) return { score: "", overs: "" };
  return { score: `${l.runs}${l.wickets < 10 ? `/${l.wickets}` : ""}`, overs: l.overs ? `${l.overs} ov` : "" };
};
export function side(c = {}, college = false, cricket = false) {
  const t = c.team || {};
  const rank = c.curatedRank?.current ?? c.rank;
  if (cricket) return { id: String(t.id || ""), name: t.displayName || t.name || "To be decided", full: t.displayName || "", abbr: t.abbreviation || "", logo: logoOf(t), color: hex(t.color), alt: hex(t.alternateColor),
    win: String(c.winner) === "true", rank: 0, record: recordOf(c), form: "", lines: [], ...cricketScore(c) };
  return {
    id: String(t.id || c.id || ""), name: t.shortDisplayName || (college ? t.location || t.nickname : t.name) || t.displayName || "To be decided",
    full: t.displayName || t.name || "", abbr: t.abbreviation || "", logo: logoOf(t),
    color: t.color || "", alt: t.alternateColor || "", score: String(scoreOf(c.score)), win: c.winner === true,
    rank: rank > 0 && rank <= 25 ? rank : 0, record: recordOf(c), form: c.form || "",
    lines: (c.linescores || []).map((l) => String(l.displayValue ?? l.value ?? "")),
    hits: c.hits, errors: c.errors,
  };
}

const tvOf = (comp) => {
  const names = new Set();
  for (const b of comp.broadcasts || []) { (b.names || []).forEach((n) => names.add(n)); if (b.media?.shortName) names.add(b.media.shortName); }
  if (!names.size) for (const b of comp.geoBroadcasts || []) if (b.media?.shortName) names.add(b.media.shortName);
  return [...names].filter((n) => !/^(ERADM|ESPN Deportes|.*radio.*)$/i.test(n));
};

const secs = (clock) => { const p = String(clock || "").split(":").map(Number); return p.length === 2 ? p[0] * 60 + p[1] : p[0] || 0; };

// Is this one worth switching to right now?
export function isTight(g) {
  if (g.state !== "in" || !g.home) return false;
  const diff = Math.abs(Number(g.home.score) - Number(g.away.score));
  if (Number.isNaN(diff)) return false;
  const left = secs(g.clock), p = g.period;
  switch (g.sport) {
    case "football": return diff <= 8 && (p > 4 || (p === 4 && left <= 600));
    case "basketball": { const last = g.lg === "cbb" ? 2 : 4; return diff <= 6 && (p > last || (p === last && left <= 360)); }
    case "hockey": return diff <= 1 && (p > 3 || (p === 3 && left <= 600));
    case "soccer": return diff <= 1 && parseInt(g.clock, 10) >= 75;
    case "baseball": return diff <= 2 && p >= 8;
    default: return false;
  }
}

// "SEA 35" as yards from the home goal line, 0 to 100.
const spot = (text, g) => {
  const m = String(text || "").match(/^(?:(\S+)\s+)?(\d{1,2})$/); if (!m) return null;
  return +m[2] === 50 ? 50 : m[1] === g.home.abbr ? +m[2] : m[1] === g.away.abbr ? 100 - m[2] : null;
};

export function toGame(ev, lgKey) {
  const lg = byKey[lgKey];
  const comp = ev.competitions?.[0] || {};
  const st = ev.status || comp.status || {};
  const type = comp.status?.type || st.type || {};
  const cs = comp.competitors || [];
  const g = {
    id: String(ev.id), lg: lgKey, sport: lg.sport, date: ev.date || comp.date, state: type.state || "pre",
    detail: type.shortDetail || type.detail || "", off: /POSTPONED|CANCELED|SUSPENDED|DELAYED/.test(type.name || "") ? type.description : "",
    tbd: comp.timeValid === false || ev.timeValid === false, period: comp.status?.period ?? st.period ?? 0, clock: comp.status?.displayClock || st.displayClock || "",
    home: side(cs.find((c) => c.homeAway === "home") || cs[0], lg.college, lg.sport === "cricket"), away: side(cs.find((c) => c.homeAway === "away") || cs[1], lg.college, lg.sport === "cricket"),
    note: plainName(comp.notes?.[0]?.headline || ""), tv: tvOf(comp), neutral: !!comp.neutralSite, venue: comp.venue?.fullName || "",
    round: ev.season?.slug || "", seasonType: ev.season?.type, series: comp.series?.summary || "",
  };
  // In a few leagues the "Final" detail repeats the date; keep the short part.
  if (g.state === "post") g.detail = g.off || (type.shortDetail || type.description || "Final").replace(/^FT$/, "Final").replace(/^\d+\/\d+ - /, "");
  if (g.sport === "cricket" && g.state !== "pre") { g.note = comp.status?.summary || st.summary || g.note; if (g.state === "in") g.detail = g.period > 1 ? "2nd innings" : "1st innings"; }
  const s = comp.situation;
  if (g.state === "in" && s) {
    g.sit = { last: s.lastPlay?.text || "", down: s.shortDownDistanceText ? `${s.shortDownDistanceText}${s.possessionText ? ` at ${s.possessionText}` : ""}` : "",
      poss: s.possession ? String(s.possession) : "", red: !!s.isRedZone, balls: s.balls, strikes: s.strikes, outs: s.outs,
      on: [!!s.onFirst, !!s.onSecond, !!s.onThird], yard: spot(s.possessionText, g), toGo: s.distance || 0 };
  }
  if (g.state === "pre" && comp.odds?.[0]) g.line = readLine(comp.odds[0]);
  g.tight = isTight(g);
  return g;
}

/* ---- golf and racing ---- */
const F1_SESSION = { FP1: "Practice 1", FP2: "Practice 2", FP3: "Practice 3", Qual: "Qualifying", Race: "Race", SS: "Sprint qualifying", SQ: "Sprint qualifying", SR: "Sprint", Sprint: "Sprint" };
export function toField(ev, lgKey) {
  const lg = byKey[lgKey];
  const racing = lg.sport === "racing";
  const sessions = (ev.competitions || []).map((c) => {
    const ty = c.status?.type || ev.status?.type || {};
    let last = null, place = 0;
    const list = (c.competitors || []).slice().sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    const rows = list.map((r, i) => {
      const score = String(scoreOf(r.score));
      if (score !== last) { place = i + 1; last = score; }
      const rounds = (r.linescores || []).filter((x) => x.value !== undefined).map((x) => ({
        n: x.period, total: x.value, par: x.displayValue,
        holes: (x.linescores || []).map((h) => ({ n: h.period, s: h.value, d: h.scoreType?.displayValue || "" })).sort((a, b) => a.n - b.n),
      }));
      const cur = rounds[rounds.length - 1];
      return { id: String(r.athlete?.id || r.id || ""), name: r.athlete?.displayName || r.team?.displayName || "", flag: safeUrl(r.athlete?.flag?.href), country: r.athlete?.flag?.alt || "",
        pos: racing ? String(i + 1) : (r.status?.position?.displayName || String(place)), score, win: r.winner === true,
        thru: !racing && ty.state === "in" && cur ? (cur.holes.length >= 18 ? "F" : cur.holes.length ? String(cur.holes.length) : "") : "", rounds };
    });
    // Shared places read T3, T3 the way a leaderboard prints them.
    if (!racing) { const n = {}; rows.forEach((r) => { n[r.pos] = (n[r.pos] || 0) + 1; }); rows.forEach((r) => { if (n[r.pos] > 1 && /^\d+$/.test(r.pos)) r.pos = `T${r.pos}`; }); }
    return { id: String(c.id), name: F1_SESSION[c.type?.abbreviation] || c.type?.text || c.type?.abbreviation || "", date: c.date, state: ty.state || "pre", detail: ty.shortDetail || ty.detail || "", rows, tv: tvOf(c) };
  });
  const live = sessions.find((s) => s.state === "in");
  const done = sessions.filter((s) => s.state === "post" && s.rows.length);
  const main = live || (racing ? done[done.length - 1] || sessions[0] : sessions[0]);
  return { id: String(ev.id), lg: lgKey, sport: lg.sport, field: true, name: plainName(ev.name || ev.shortName), date: ev.date, end: ev.endDate || sessions[0]?.end || sessions[sessions.length - 1]?.date || ev.date,
    state: live ? "in" : ev.status?.type?.state || main?.state || "pre", detail: main?.detail || "", sessions, main: Math.max(0, sessions.indexOf(main)), venue: ev.circuit?.fullName || "", city: ev.circuit?.address?.city || "" };
}

export async function board(lgKey, day) {
  const lg = byKey[lgKey];
  const field = lg.kind === "field";
  const q = [lg.params, field ? "" : `dates=${day}`].filter(Boolean).join("&");
  const d = await getJson(`${SITE}/${lg.path}/scoreboard${q ? `?${q}` : ""}`);
  return (d.events || []).filter((e) => e.competitions?.length).map((e) => (field ? toField(e, lgKey) : toGame(e, lgKey)));
}

export async function summary(lgKey, id) {
  const { path, sport } = byKey[lgKey], d = await orAll(path, `summary?event=${encodeURIComponent(id)}`);
  if (sport === "cricket") d.balls = await balls(path, id, d.header?.competitions?.[0]?.status?.period || 1);
  return d;
}
// The latest balls of an innings, newest page last. Only one of ESPN's two
// addresses may answer a browser, so both are tried.
async function balls(path, id, inning) {
  const get = (host, page, ttl) => getJson(`${host}/${path}/playbyplay?event=${encodeURIComponent(id)}&period=${inning}&page=${page}`, { ttl, again: false }).then((d) => d.commentary || {});
  for (const host of [`${WEB}/site/v2/sports`, SITE]) {
    try {
      const first = await get(host, 1, 60000), last = first.pageCount > 1 ? await get(host, first.pageCount, 0) : first;
      return last.items?.length ? last.items : first.items || [];
    } catch { /* try the other address */ }
  }
  return [];
}

/* ---- standings ---- */
const num = (s) => { const v = Number(s?.value ?? String(s?.displayValue ?? "").replace("+", "")); return Number.isNaN(v) ? null : v; };
export function toTable(node, lg, out = [], trail = "") {
  const list = node.standings?.entries;
  if (Array.isArray(list) && list.length) {
    const rows = list.map((e) => {
      const stat = {};
      for (const s of e.stats || []) { const k = String(s.type || s.name || "").toLowerCase(); if (!(k in stat)) stat[k] = { text: s.displayValue ?? s.summary ?? "", n: num(s) }; }
      const t = e.team || e.athlete || {};
      return { id: String(t.id || ""), name: t.shortDisplayName && !lg.college ? t.shortDisplayName : t.location || t.displayName || t.name || "", full: t.displayName || t.name || "", abbr: t.abbreviation || "",
        logo: e.team ? logoOf(t) : safeUrl(t.flag?.href), person: !!e.athlete, stat, note: e.note ? { text: e.note.description, color: e.note.color } : null };
    });
    const v = (r, ...ks) => { for (const k of ks) if (r.stat[k]?.n != null) return r.stat[k].n; return -Infinity; };
    const pct = (r) => { const m = String(r.stat.vsconf?.text || "").split("-").map(Number); return m.length > 1 && m[0] + m[1] ? m[0] / (m[0] + m[1]) : -1; };
    const seeds = rows.every((r) => v(r, "playoffseed") > 0) && new Set(rows.map((r) => v(r, "playoffseed"))).size === rows.length;
    rows.sort((a, b) => {
      if (rows.every((r) => v(r, "rank") > 0)) return v(a, "rank") - v(b, "rank");
      if (lg.college) return pct(b) - pct(a) || v(b, "wins") - v(a, "wins");
      if (["hockey", "soccer", "cricket", "racing", "golf"].includes(lg.sport)) return v(b, "points", "championshippts", "matchpoints") - v(a, "points", "championshippts", "matchpoints") || v(b, "wins") - v(a, "wins") || v(b, "pointdifferential") - v(a, "pointdifferential");
      if (seeds && rows.length > 8) return v(a, "playoffseed") - v(b, "playoffseed");
      return v(b, "winpercent") - v(a, "winpercent") || v(b, "pointdifferential") - v(a, "pointdifferential");
    });
    out.push({ name: node.name || trail, rows });
  }
  for (const c of node.children || []) toTable(c, lg, out, node.name);
  return out;
}
export async function standings(lgKey, division = false) {
  const lg = byKey[lgKey];
  const d = await getJson(`${STAND}/${lg.path}/standings${division ? "?level=3" : ""}`, { ttl: 300000 });
  return toTable(d, lg);
}

export async function polls(lgKey) {
  const lg = byKey[lgKey];
  const d = await getJson(`${SITE}/${lg.path}/rankings`, { ttl: 600000 });
  return (d.rankings || []).map((p) => ({ name: p.shortName || p.name, rows: (p.ranks || []).map((r) => ({
    id: String(r.team?.id || ""), rank: r.current, prev: r.previous, record: r.recordSummary || "", name: r.team?.nickname || r.team?.location || "", logo: logoOf(r.team) })) })).filter((p) => p.rows.length);
}

/* ---- playoffs ---- */
export async function playoffs(lgKey, now = new Date()) {
  const lg = byKey[lgKey];
  const base = `${SITE}/${lg.path}/scoreboard`;
  let urls = [];
  if (lgKey === "cfb") urls = [`${base}?seasontype=3&week=999&limit=60`];
  else if (lgKey === "nfl") urls = [1, 2, 3, 5].map((w) => `${base}?seasontype=3&week=${w}`);
  else {
    // ESPN no longer accepts date ranges, so walk the window a day at a time.
    const [m1, d1, m2, d2] = lg.playoffs;
    const start = new Date(now.getFullYear(), m1 - 1, d1, 12), stop = new Date(now.getFullYear(), m2 - 1, d2, 12);
    if (now < start) return [];
    const last = Math.min(stop.getTime(), now.getTime() + 7 * 864e5);
    for (let t = start.getTime(); t <= last; t += 864e5) urls.push(`${base}?limit=100${lgKey === "cbb" ? "&groups=100" : ""}&dates=${sportsToday(new Date(t))}`);
  }
  const seen = new Map();
  for (let i = 0; i < urls.length; i += 8) {
    const got = await Promise.allSettled(urls.slice(i, i + 8).map((u) => getJson(u, { ttl: 60000 })));
    if (!seen.size && got.every((r) => r.status === "rejected")) throw got[0].reason;
    for (const r of got) if (r.status === "fulfilled") for (const e of r.value.events || []) if (e.competitions?.length) seen.set(e.id, toGame(e, lgKey));
  }
  return groupRounds([...seen.values()], lgKey);
}
const ROUNDS = { cfb: ["First Round", "Quarterfinal", "Semifinal", "National Championship"], nfl: ["Wild Card", "Divisional", "Championship", "Super Bowl"] };
const UCL = { "knockout-round-playoffs": "Knockout playoffs", "round-of-16": "Round of 16", quarterfinals: "Quarterfinals", semifinals: "Semifinals", final: "Final" };
export function groupRounds(games, lgKey) {
  const rounds = new Map();
  const add = (name, g) => { if (!rounds.has(name)) rounds.set(name, []); rounds.get(name).push(g); };
  for (const g of games.sort((a, b) => Date.parse(a.date) - Date.parse(b.date))) {
    if (ROUNDS[lgKey]) {
      const r = ROUNDS[lgKey].find((x) => new RegExp(x, "i").test(g.note));
      if (r) add({ Quarterfinal: "Quarterfinals", Semifinal: "Semifinals", "First Round": "First round", "National Championship": "National championship", Divisional: "Divisional round", Championship: "Conference championships", "Wild Card": "Wild card" }[r] || r, g);
    } else if (lgKey === "ucl") { if (UCL[g.round]) add(UCL[g.round], g); }
    else if (g.seasonType === 3) add(g.note.replace(/\s*-\s*Game\s*\d+.*$/i, "").replace(/^NCAA Men's Basketball Championship\s*-\s*/i, "").trim() || "Playoffs", g);
  }
  if (lgKey === "cfb") for (const k of ["First round"]) { const l = rounds.get(k); if (l) { rounds.delete(k); const rest = [...rounds]; rounds.clear(); rounds.set(k, l); rest.forEach(([a, b]) => rounds.set(a, b)); } }
  return [...rounds].map(([name, list]) => ({ name, series: toSeries(list) }));
}
// Two teams meeting more than once is a series: show wins, not one score.
function toSeries(list) {
  const m = new Map();
  for (const g of list) {
    const ids = [g.home.id, g.away.id].sort();
    const k = ids.some((i) => !i || Number(i) < 0) ? g.id : ids.join("-");
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(g);
  }
  return [...m.values()];
}

/* ---- teams ----
   ESPN's teams/{id} address refuses requests from other sites, so the page
   is built from the schedule, which carries the same details. */
async function teamFeeds(lgKey, id) {
  const lg = byKey[lgKey], soccer = lg.sport === "soccer";
  const base = `${SITE}/${soccer ? "soccer/all" : lg.path}/teams/${encodeURIComponent(id)}/schedule`;
  const urls = soccer ? [base, `${base}?fixture=true`] : [base];
  if (["nfl", "cfb", "nba", "nhl", "mlb", "cbb"].includes(lgKey)) urls.push(`${base}?seasontype=3`);
  const got = await Promise.allSettled(urls.map((u) => getJson(u, { ttl: 60000 })));
  const ok = got.filter((r) => r.status === "fulfilled").map((r) => r.value);
  if (!ok.length) throw got[0].reason;
  return ok;
}
export async function schedule(lgKey, id) {
  const { path, sport } = byKey[lgKey], seen = new Map();
  for (const d of await teamFeeds(lgKey, id)) for (const e of d.events || []) if (e.competitions?.length) {
    seen.set(e.id, { ...toGame(e, lgKey), cup: sport === "soccer" && e.league?.slug && `soccer/${e.league.slug}` !== path ? plainName(e.league.shortName || e.league.name) : "" });
  }
  return [...seen.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}
export async function team(lgKey, id) {
  const t = (await teamFeeds(lgKey, id)).find((d) => d.team)?.team;
  if (!t) throw new Error("No team");
  const games = await schedule(lgKey, id), old = Date.now() - 12 * 3600e3;
  return { id: String(t.id || id), lg: lgKey, name: (byKey[lgKey].college ? t.location : t.name) || t.displayName || "", full: t.displayName || t.name || "", abbr: t.abbreviation || "", logo: logoOf(t), color: hex(t.color), alt: hex(t.alternateColor),
    record: t.recordSummary || "", standing: t.standingSummary || "", next: games.find((g) => g.state === "in") || games.find((g) => g.state === "pre" && !g.off && Date.parse(g.date) > old) || null };
}
const UNITS = { offense: "Offense", defense: "Defense", specialTeam: "Special teams", injuredReserveOrOut: "Injured", suspended: "Suspended", practiceSquad: "Practice squad" };
export async function roster(lgKey, id) {
  const d = await orAll(byKey[lgKey].path, `teams/${encodeURIComponent(id)}/roster`, { ttl: 600000 });
  const list = d.athletes || [];
  const groups = list[0]?.items ? list.map((g) => ({ name: UNITS[g.position] || g.position || "", items: g.items || [] })) : [{ name: "Players", items: list }];
  const coach = byKey[lgKey].sport === "soccer" ? null : d.coach?.[0]; // ESPN's soccer coaches are years out of date
  return { coach: coach ? `${coach.firstName || ""} ${coach.lastName || ""}`.trim() : "", groups: groups.filter((g) => g.items.length).map((g) => ({ name: g.name, players: g.items.map((p) => ({
    id: String(p.id), name: p.displayName || p.fullName || "", no: p.jersey || "", pos: p.position?.abbreviation || "", size: [p.displayHeight, p.displayWeight].filter(Boolean).join(", "),
    from: p.experience?.displayValue || p.citizenship || "", hurt: p.injuries?.[0]?.status || "" })) })) };
}
export async function player(lgKey, id) {
  const base = `${WEB}/common/v3/sports/${byKey[lgKey].path}/athletes/${encodeURIComponent(id)}`;
  const [bio, over] = await Promise.allSettled([getJson(base, { ttl: 600000 }), getJson(`${base}/overview`, { ttl: 300000 })]);
  if (bio.status === "rejected" && over.status === "rejected") throw bio.reason;
  return { bio: bio.value?.athlete || {}, over: over.value || {} };
}

export async function search(q) {
  // ESPN only searches players when asked for them by type.
  const ask = (type) => getJson(`${WEB}/common/v3/search?region=us&lang=en&query=${encodeURIComponent(q)}&limit=15&type=${type}${type === "team" ? "&mode=prefix" : ""}`, { ttl: 600000 });
  const got = await Promise.allSettled([ask("team"), ask("player")]);
  if (got.every((r) => r.status === "rejected")) throw got[0].reason;
  const list = got.flatMap((r) => r.value?.items || []);
  const seen = new Set(), out = [];
  for (const i of list) {
    const lg = byPath[`${i.sport}/${i.league || i.defaultLeagueSlug}`] || byPath[`${i.sport}/${i.defaultLeagueSlug}`];
    const kind = i.type === "team" ? "team" : i.type === "player" || i.type === "athlete" ? "player" : "";
    const k = `${lg?.key}:${kind}:${i.id}`;
    if (!lg || !kind || !i.id || seen.has(k)) continue;
    seen.add(k);
    out.push({ lg: lg.key, kind, id: String(i.id), name: i.displayName || i.name, logo: kind === "team" ? logoOf(i) : safeUrl(i.headshot?.href || i.images?.[0]?.url || ""), abbr: i.abbreviation || "", team: kind === "player" ? String(i.label || "").split(" - ")[1] || "" : "" });
  }
  return out;
}

/* ---- news ---- */
const fromEspn = (a, label) => ({ key: `e/${a.id}`, title: plainText(a.headline || a.title), blurb: plainText(a.description).replace(/^—\s*/, ""), body: a.story || "", image: safeUrl(a.images?.find((i) => i.type !== "Media" && i.url)?.url || a.images?.[0]?.url || ""), at: a.published || a.lastModified || "", source: a.byline && a.story ? `ESPN, ${a.byline}` : a.source === "AP" ? "AP" : "ESPN", label });
const readable = (a) => a && !a.premium && !/^(media|eticket)$/i.test(a.type || "") && a.id && !isPromo({ title: a.headline, description: a.description, link: a.links?.web?.href });
export const stories = new Map();
const keep = (s) => { const old = stories.get(s.key); stories.set(s.key, old?.body && !s.body ? { ...s, body: old.body } : s); return s; };

export async function espnNews(lgKey, teamId = "") {
  const d = await getJson(`${SITE}/${byKey[lgKey].path}/news?limit=25${teamId ? `&team=${encodeURIComponent(teamId)}` : ""}`, { ttl: 180000 });
  return (d.articles || []).filter(readable).map((a) => keep(fromEspn(a, byKey[lgKey].label)));
}
async function feedNews(lgKey, [source, url]) {
  const d = await getJson(`${NEWS}/rss?url=${encodeURIComponent(url)}&verify=1&limit=8`, { ttl: 180000, timeout: 15000 });
  return (d.items || []).filter((i) => i.link && i.title && i.readable && String(i.articleHtml || "").length > 400)
    .map((i) => ({ key: `u/${encodeURIComponent(i.link)}`, title: plainText(i.title), blurb: plainText(i.description).slice(0, 220), body: i.articleHtml, image: safeUrl(i.thumbnail || i.enclosure?.link || ""), at: i.pubDate ? new Date(i.pubDate).toISOString() : "", source, label: byKey[lgKey].label, link: i.link }))
    .filter((s) => !isPromo({ title: s.title, description: s.blurb, link: s.link })).map(keep);
}
// Calls back as each source arrives so the first stories show quickly.
export async function news(lgKey, onPart = () => {}) {
  const jobs = [espnNews(lgKey), ...byKey[lgKey].rss.map((f) => feedNews(lgKey, f))];
  let all = [], ok = 0;
  await Promise.all(jobs.map((j) => j.then((l) => { ok++; all = mergeNews([...all, ...l]); onPart(all); }).catch(() => {})));
  if (!ok) throw new Error("No news source answered");
  return all;
}
export const mergeNews = (list) => {
  const seen = new Set();
  return list.filter((s) => { const k = s.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60); if (seen.has(k) || seen.has(s.key)) return false; seen.add(k); seen.add(s.key); return true; })
    .sort((a, b) => Date.parse(b.at || 0) - Date.parse(a.at || 0));
};
export async function story(key) {
  const have = stories.get(key);
  if (have?.body && plainText(have.body).length > 400) return have;
  if (key.startsWith("e/")) {
    const d = await getJson(`https://content.core.api.espn.com/v1/sports/news/${encodeURIComponent(key.slice(2))}`, { ttl: 600000 });
    const a = d.headlines?.[0];
    if (!a) throw new Error("Story not found");
    return keep({ ...fromEspn(a, have?.label || a.section || ""), image: have?.image || fromEspn(a).image });
  }
  const link = decodeURIComponent(key.slice(2));
  const d = await getJson(`${NEWS}/article?url=${encodeURIComponent(link)}`, { ttl: 600000, timeout: 15000 });
  if (d.status !== "ok" || !d.html) { if (have) return have; throw new Error("Story not found"); }
  return keep({ key, title: have?.title || plainText(d.title || "Story"), blurb: have?.blurb || "", body: d.html, image: have?.image || safeUrl(d.image), at: have?.at || "", source: have?.source || new URL(link).hostname.replace("www.", ""), label: have?.label || "" });
}
