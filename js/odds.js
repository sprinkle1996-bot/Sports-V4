// The betting line, as plain numbers. ESPN's feeds attach sportsbook names,
// logos and links to it; none of that is read here.
import { getJson } from "./api.js";
import { byKey } from "./leagues.js";

const num = (v) => { const n = /^even$/i.test(v) ? 100 : Number(v); return v !== "" && v != null && Number.isFinite(n) ? n : null; };
const signed = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const price = (...vs) => { const n = vs.map(num).find((x) => x); return n ? signed(n) : ""; };

// `spread` is always the home side's.
export function readLine(o) {
  if (!o) return null;
  const s = num(o.spread), sp = (n) => (n == null ? "" : n === 0 ? "PK" : signed(n)), total = num(o.overUnder), m = o.moneyline || {};
  const line = { home: { sp: sp(s), ml: price(o.homeTeamOdds?.moneyLine, m.home?.close?.odds) }, away: { sp: sp(s == null ? null : -s), ml: price(o.awayTeamOdds?.moneyLine, m.away?.close?.odds) },
    draw: price(o.drawOdds?.moneyLine, m.draw?.close?.odds), total: total > 0 ? total : "" };
  return line.home.sp || line.home.ml || line.total ? line : null;
}
// A game's list holds the closing pregame line first and, in some sports, a
// second entry that moves during play. Only that one may be called live.
export const readLive = (d) => readLine((d?.items || []).find((i) => String(i.provider?.id) === "200" || /\blive\b/i.test(i.provider?.name || "")));

const got = new Map(), busy = new Set(), id = (g) => `${g.lg}/${g.id}`;
export const lineFor = (g) => (g.state === "in" ? got.get(id(g))?.line : g.state === "pre" ? g.line : null) || null;

// Live lines for the games on screen: every 25 s, or every 3 min where there's none.
export function loadOdds(games, _, done) {
  for (const g of games) {
    const k = id(g), had = got.get(k); if (busy.has(k) || (had && Date.now() - had.at < (had.line ? 25000 : 180000))) continue;
    const [sport, league] = byKey[g.lg].path.split("/"); busy.add(k);
    getJson(`https://sports.core.api.espn.com/v2/sports/${sport}/leagues/${league}/events/${g.id}/competitions/${g.id}/odds`, { again: false })
      .then(readLive, () => null).then((line) => { got.set(k, { at: Date.now(), line }); busy.delete(k); if (JSON.stringify(line) !== JSON.stringify(had?.line || null)) done(); });
  }
}
