// Preferences, saved in this browser only. Nothing is sent anywhere.
import { LEAGUES, byKey, byPath } from "./leagues.js";

const KEY = "sportsV4";
const defaults = () => ({ look: 5, theme: "night", hideScores: false, showLine: true, tv: "yttv", follows: [], leagues: LEAGUES.map((l) => ({ key: l.key, on: l.on })) });

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

// First run: bring over pins and league order from Sports V3 when both
// are served from the same address. V3's own data is only read.
function fromV3(s) {
  const pins = read("sportsHubFavorites_v1") || {};
  for (const [path, list] of Object.entries(pins)) {
    const lg = byPath[path];
    if (!lg || !Array.isArray(list)) continue;
    for (const p of list) if (p?.id) s.follows.push({ lg: lg.key, id: String(p.id), name: p.name || "", kind: lg.kind === "field" ? "player" : "team" });
  }
  const order = read("sportsHubLeagueOrder_v1");
  if (Array.isArray(order)) {
    const rank = (k) => { const i = order.indexOf(byKey[k].path); return i < 0 ? 99 : i; };
    s.leagues = s.leagues.map((l, i) => [l, rank(l.key), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((x) => x[0]);
  }
  return s;
}

function load() {
  const saved = read(KEY);
  if (!saved) return fromV3(defaults());
  const s = { ...defaults(), ...saved };
  if (saved.look !== 5) { s.look = 5; s.theme = "night"; } // the redesign starts everyone on the dark look
  s.follows = (Array.isArray(s.follows) ? s.follows : []).filter((f) => byKey[f?.lg] && f.id);
  s.leagues = (Array.isArray(s.leagues) ? s.leagues : []).filter((l) => byKey[l?.key]);
  for (const l of LEAGUES) if (!s.leagues.some((x) => x.key === l.key)) s.leagues.push({ key: l.key, on: l.on });
  return s;
}

export const prefs = load();
const listeners = new Set();
export const onPrefs = (fn) => listeners.add(fn);
export function save(change = {}) {
  Object.assign(prefs, change);
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private mode: keep going in memory */ }
  listeners.forEach((fn) => fn(prefs));
}

export const activeLeagues = () => prefs.leagues.filter((l) => l.on).map((l) => byKey[l.key]);
export const isFollowed = (lg, id) => prefs.follows.some((f) => f.lg === lg && f.id === String(id));
export function toggleFollow(item) {
  const id = String(item.id);
  const has = isFollowed(item.lg, id);
  save({ follows: has ? prefs.follows.filter((f) => !(f.lg === item.lg && f.id === id)) : [...prefs.follows, { ...item, id }] });
  return !has;
}

// Remember a followed team's colours the first time a feed mentions them.
export function learnColor(lg, t) {
  const f = prefs.follows.find((x) => x.lg === lg && x.id === t.id);
  if (f && t.color && (f.color !== t.color || f.alt !== t.alt)) { f.color = t.color; f.alt = t.alt; save(); }
}

/* ---- last board, for an instant first paint ---- */
export const cachedBoard = () => read("sportsV4.board");
export const cacheBoard = (b) => { try { localStorage.setItem("sportsV4.board", JSON.stringify(b)); } catch { /* full: skip */ } };

/* ---- games uncovered while scores are hidden ---- */
const shown = new Set();
export const reveal = (id) => shown.add(String(id));
export const isHidden = (g) => prefs.hideScores && g.state !== "pre" && !shown.has(String(g.id));
