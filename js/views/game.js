// The game page: scoreboard, live field, win probability, plays, box score, clips.
import { html, raw, dayLong, monthDay, safeUrl } from "../util.js";
import { summary, toGame, small } from "../api.js";
import { byKey } from "../leagues.js";
import { prefs, isHidden, reveal } from "../store.js";
import { cleanStory } from "../clean.js";
import { logo as anyLogo, statusOf, ordered, washOf, tabs, ink as anyInk, loading, failed, face, startLabel, offsite, watchBar } from "../parts.js";
import { extras, wantsLink, officialLink, findVideo } from "../highlights.js";
import { winProb, shotChart } from "../draw.js";
import { liveField } from "./live.js";
import { recapOf, player } from "./recap.js";
import { watchLink } from "../watch.js";

// Game pages are always painted in the teams' colours, whatever the app's look.
const logo = (t, o) => anyLogo(t, { on: "dark", ...o }), ink = (t) => anyInk(t, "night");
const PERIODS = { football: ["1", "2", "3", "4"], basketball: ["1", "2", "3", "4"], hockey: ["1", "2", "3"], baseball: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] };
const remember = new Map(); // game id -> { tab, team, all }

function model(d, lgKey, id) {
  const comp = d.header?.competitions?.[0] || {};
  const g = toGame({ id, date: comp.date, competitions: [{ ...comp, notes: comp.notes?.length ? comp.notes : d.header?.gameNote ? [{ headline: d.header.gameNote }] : [] }], season: d.header?.season }, lgKey);
  const plays = [];
  if (d.drives) for (const dr of [...(d.drives.previous || []), ...(d.drives.current && !(d.drives.previous || []).some((p) => p.id === d.drives.current.id) ? [d.drives.current] : [])]) for (const p of dr.plays || []) plays.push(p);
  if (!plays.length) plays.push(...(d.plays || []));
  return { g, plays, d };
}

/* ---- the scoreboard at the top ---- */
function hero(m) {
  const { g } = m, hidden = isHidden(g), live = g.state === "in", st = statusOf(g), [a, b] = ordered(g), scored = g.state !== "pre" && !g.off;
  const long = [a, b].some((t) => t.score.length > 3);
  const team = (t) => html`<a class="h-team" href="#~team/${g.lg}/${t.id}">${logo(t, { w: 76 })}<b>${t.rank ? html`<span class="rank">${t.rank}</span>` : ""}${t.name}</b><span class="soft">${t.record}</span></a>`;
  const num = (t, o) => html`<span class="h-num ${g.state === "post" && !hidden && !t.win && o.win ? "lost" : ""}"><span data-flip>${hidden ? "–" : t.score}</span>${live && !hidden && g.sit?.poss === t.id ? html`<i class="poss" title="Has the ball"></i>` : ""}</span>`;
  return html`<div class="hero-g ${long ? "long" : ""}" data-key="hero">
    ${g.state !== "post" && !g.off ? watchBar(g) : ""}
    ${g.note && g.sport !== "cricket" ? html`<p class="h-note">${g.note}</p>` : ""}
    <div class="h-row">${team(a)}
      <div class="h-mid">${scored ? html`<div class="h-score">${num(a, b)}${num(b, a)}</div>` : ""}
        <p class="h-when">${live && !g.off ? html`<span class="pulse"></span>` : ""}${g.state === "pre" ? startLabel(g) : st.main}</p>
        <p class="soft">${g.state === "pre" ? dayLong(g.date) : st.sub || (g.state === "post" ? monthDay(g.date) : "")}</p>
        ${g.tight && !hidden ? html`<span class="tight">Close one</span>` : ""}</div>
    ${team(b)}</div>
    ${g.sport === "cricket" && g.note && !hidden ? html`<p class="h-note">${g.note}</p>` : ""}
    ${hidden ? html`<button type="button" class="btn" data-act="reveal" data-v="${g.id}">Show the score</button>` : lineScore(g)}
  </div>`;
}
function lineScore(g) {
  const heads = PERIODS[g.sport], live = g.state === "in";
  if (!heads || g.state === "pre" || g.off || !(g.home.lines.length || g.away.lines.length)) return "";
  const base = g.lg === "cbb" ? ["1", "2"] : heads, n = Math.max(base.length, g.home.lines.length, g.away.lines.length), ball = g.sport === "baseball";
  const cols = Array.from({ length: n }, (_, i) => base[i] || (ball ? String(i + 1) : i - base.length ? (g.sport === "hockey" ? "SO" : `OT${i - base.length + 1}`) : "OT"));
  return html`<div class="lines ${ball ? "ball" : ""}"><table><thead><tr><td></td>${cols.map((c) => html`<th scope="col">${c}</th>`)}<th scope="col">${ball ? "R" : g.sport === "hockey" ? "G" : "T"}</th>${ball ? html`<th scope="col">H</th><th scope="col">E</th>` : ""}</tr></thead>
    <tbody>${ordered(g).map((t) => html`<tr><th scope="row">${t.abbr}</th>${cols.map((_, i) => html`<td class="${live && i === g.period - 1 ? "now" : ""}">${t.lines[i] ?? ""}</td>`)}<td class="tot">${t.score}</td>${ball ? html`<td>${t.hits ?? ""}</td><td>${t.errors ?? ""}</td>` : ""}</tr>`)}</tbody></table></div>`;
}
// The same score, small enough for the bar once the big one scrolls away.
const barScore = (g) => { const [a, b] = ordered(g), s = g.state !== "pre" && !g.off && !isHidden(g); return html`${logo(a, { w: 26 })}<b class="num">${s ? a.score : a.abbr}</b><span>${g.state === "pre" ? startLabel(g) : statusOf(g).main}</span><b class="num">${s ? b.score : b.abbr}</b>${logo(b, { w: 26 })}`; };

/* ---- win probability with the play behind every point ---- */
function wpPoints(m) {
  const { g, d, plays } = m, idx = new Map(plays.map((p) => [String(p.id), p]));
  let period = 0;
  const unit = g.sport === "baseball" ? "inning" : g.sport === "hockey" ? "period" : g.lg === "cbb" ? "half" : "quarter", reg = { inning: 99, period: 3, half: 2, quarter: 4 }[unit];
  const when = (n) => (!n ? "" : n > reg ? "overtime" : `${n}${["", "st", "nd", "rd"][n] || "th"} ${unit}`);
  return (d.winprobability || []).filter((p) => typeof p.homeWinPercentage === "number").map((p) => {
    const pl = idx.get(String(p.playId));
    period = pl?.period?.number || period;
    return { p: p.homeWinPercentage, period, when: when(period), text: pl?.text || "", clock: pl?.clock?.displayValue || "", score: pl ? [pl.awayScore, pl.homeScore] : null };
  });
}

/* ---- leaders, side by side ---- */
function leaders(m) {
  const { g, d } = m;
  const of = (id) => (d.leaders || []).find((l) => String(l.team?.id) === id)?.leaders || [];
  const [a, b] = ordered(g), A = of(a.id), B = of(b.id);
  const names = [...new Set([...A, ...B].map((x) => x.name))].slice(0, 5);
  const cell = (list, n, right) => {
    const l = list.find((x) => x.name === n)?.leaders?.[0];
    if (!l?.athlete) return html`<span class="ld ${right ? "r" : ""}"></span>`;
    return html`<a class="ld ${right ? "r" : ""}" href="#~player/${g.lg}/${l.athlete.id}">${face(l.athlete.id, g.lg, 44)}<span><b>${l.athlete.shortName || l.athlete.displayName}</b><span>${l.displayValue}</span></span></a>`;
  };
  const rows = names.map((n) => { const lab = [...A, ...B].find((x) => x.name === n)?.displayName || n; return html`<div class="ld-row"><h3>${lab.replace(/ Leader$/, "").replace(/(?!^)\b[A-Z](?=[a-z])/g, (c) => c.toLowerCase())}</h3>${cell(A, n)}${cell(B, n, true)}</div>`; });
  return rows.length ? html`<section class="panel" data-key="leaders"><h2>${g.state === "pre" ? "Season leaders" : "Top performers"}</h2>${rows}</section>` : "";
}

/* ---- scoring summary / soccer events ---- */
// The feed sometimes lists one run twice.
const once = (p, i, all) => !i || p.text !== all[i - 1].text || p.awayScore !== all[i - 1].awayScore || p.homeScore !== all[i - 1].homeScore;
const goalish = (e) => e.scoringPlay || /card|goal|penalty/i.test(e.type?.text || "");
function scoring(m) {
  const { g, d, plays } = m;
  let list = [];
  if (g.sport === "soccer") {
    list = (d.keyEvents || []).filter(goalish).filter((e) => !/shootout|start|end/i.test(e.type?.text || ""));
    if (!list.length) return "";
    return html`<section class="panel" data-key="scoring"><h2>Goals and cards</h2><ol class="events">${list.map((e) => {
      const home = String(e.team?.id) === g.home.id, card = /yellow card/i.test(e.type?.text) ? "yellow" : /red card/i.test(e.type?.text) ? "redc" : "";
      return html`<li class="${home ? "" : "r"} ${e.scoringPlay ? "goal" : ""}"><span class="ev-t">${e.clock?.displayValue || ""}</span>${card ? html`<i class="card ${card}"></i>` : ""}<span>${e.participants?.[0]?.athlete?.displayName || e.shortText || ""}${e.scoringPlay && /own/i.test(e.type?.text) ? " (own goal)" : e.scoringPlay && /penalty/i.test(e.type?.text) ? " (penalty)" : ""}</span></li>`; })}</ol></section>`;
  }
  if (g.sport === "football") list = d.scoringPlays || [];
  else if (["hockey", "baseball"].includes(g.sport)) list = plays.filter((p) => p.scoringPlay).filter(once);
  if (!list.length) return "";
  return html`<section class="panel" data-key="scoring"><h2>Scoring</h2><ol class="score-list">${list.map((p) => {
    const t = String(p.team?.id) === g.home.id ? g.home : g.away;
    return html`<li>${logo(t, { w: 26 })}<span class="sl-text">${p.text}<span class="soft">${p.period?.displayValue || (p.period?.number > 4 ? "Overtime" : `Quarter ${p.period?.number}`)}${p.clock?.displayValue && g.sport !== "baseball" ? `, ${p.clock.displayValue}` : ""}</span></span><b class="num">${p.awayScore}-${p.homeScore}</b></li>`; })}</ol></section>`;
}

/* ---- before the game ---- */
function preview(m) {
  const { g, d } = m, pc = d.pickcenter?.[0], w = d.gameInfo?.weather, v = d.gameInfo?.venue;
  const facts = [];
  if (g.tv.length) facts.push(["Watch", g.tv.map((n, i) => { const u = watchLink(n, g, prefs.tv === "own"); return html`${i ? ", " : ""}${u ? html`<a href="${u}" target="_blank" rel="noopener noreferrer">${n}</a>` : n}`; })]);
  if (v?.fullName) facts.push(["Where", [v.fullName, v.address?.city, v.address?.state].filter(Boolean).join(", ")]);
  if (g.state === "pre" && w && (w.temperature || w.displayValue)) facts.push(["Weather", [w.temperature ? `${w.temperature}°` : "", w.displayValue || ""].filter(Boolean).join(", ")]);
  if (g.state === "pre" && prefs.showLine && pc) {
    const ml = (o) => (o?.moneyLine ? `${o.moneyLine > 0 ? "+" : ""}${o.moneyLine}` : "");
    const mls = [ml(pc.awayTeamOdds), ml(pc.homeTeamOdds)];
    facts.push(["Line", [pc.details, pc.overUnder ? `total ${pc.overUnder}` : "", mls[0] && mls[1] ? `${g.away.abbr} ${mls[0]}, ${g.home.abbr} ${mls[1]}` : ""].filter(Boolean).join("; ")]);
  }
  const ser = d.seasonseries?.find((s) => s.type === "season" || s.type === "playoff");
  if (ser?.summary && ser.totalCompetitions > 1) facts.push(["Series", ser.summary]);
  if (d.gameInfo?.attendance > 0) facts.push(["Crowd", Number(d.gameInfo.attendance).toLocaleString("en-US")]);
  return facts.length ? html`<dl class="panel facts" data-key="facts">${facts.map(([k, x]) => html`<div><dt>${k}</dt><dd>${x}</dd></div>`)}</dl>` : "";
}
function outlook(m) {
  const { g, d } = m, pr = d.predictor;
  if (g.state !== "pre" || !pr?.homeTeam?.gameProjection) return "";
  const h = Number(pr.homeTeam.gameProjection), a = 100 - h, up = h >= a;
  return html`<section class="panel" data-key="outlook"><h2>${up ? g.home.name : g.away.name} ${Math.round(Math.max(h, a))}% to win</h2><div class="split"><i style="width:${a}%;background:${ink(g.away)}"></i><i style="width:${h}%;background:${ink(g.home)}"></i></div><div class="split-l"><span>${g.away.name} ${a.toFixed(0)}%</span><span>${g.home.name} ${h.toFixed(0)}%</span></div><p class="soft">ESPN's computer projection</p></section>`;
}
function lastFive(m) {
  const { g, d } = m;
  if (g.state !== "pre" || !d.lastFiveGames?.length) return "";
  return html`<section class="panel" data-key="five"><h2>Last five</h2>${ordered(g).map((t) => {
    const ev = d.lastFiveGames.find((x) => String(x.team?.id) === t.id)?.events || [];
    return ev.length ? html`<div class="five"><b>${t.name}</b><span>${ev.slice(0, 5).map((e) => html`<span class="res ${e.gameResult === "W" ? "w" : e.gameResult === "L" ? "l" : ""}" title="${e.opponent?.displayName || ""} ${e.score || ""}">${e.gameResult || "?"}<small>${e.atVs === "@" ? "at " : ""}${e.opponent?.abbreviation || ""}</small></span>`)}</span></div>` : ""; })}</section>`;
}
function injuries(m) {
  const { g, d } = m;
  if (g.state !== "pre") return "";
  const list = (d.injuries || []).map((t) => ({ t, out: (t.injuries || []).filter((i) => /out|doubtful|questionable|injured/i.test(i.status || "")) })).filter((x) => x.out.length);
  return list.length ? html`<section class="panel" data-key="inj"><h2>Injuries</h2>${list.map(({ t, out }) => html`<details data-key="inj-${t.team?.id}"><summary>${t.team?.displayName}<span class="soft">${out.length} listed</span></summary><ul class="inj">${out.map((i) => html`<li><a href="#~player/${g.lg}/${i.athlete?.id}">${i.athlete?.displayName}</a><span class="soft">${i.athlete?.position?.abbreviation || ""}</span><b>${i.status}</b></li>`)}</ul></details>`)}</section>` : "";
}

/* ---- one team's shots ---- */
function shots(m, mem) {
  const { g, plays } = m;
  if (g.sport !== "basketball") return "";
  const all = plays.filter((p) => p.shootingPlay && p.coordinate && Math.abs(p.coordinate.x) < 60 && Math.abs(p.coordinate.y) < 100);
  if (!all.length) return "";
  const t = mem.shotTeam === "home" ? g.home : g.away;
  const mine = all.filter((p) => String(p.team?.id) === t.id).map((p) => ({ x: p.coordinate.x, y: Math.max(0, p.coordinate.y), made: !!p.scoringPlay }));
  const made = mine.filter((s) => s.made).length;
  return html`<section class="panel" data-key="shots"><h2>Shot chart</h2>${tabs([["away", g.away.name], ["home", g.home.name]], mem.shotTeam || "away", "shot-team", "Team")}
    ${shotChart(mine, ink(t))}<p class="soft">${made} of ${mine.length} from the field. Dots went in. Crosses missed.</p></section>`;
}

/* ---- team stats ---- */
const STATS = {
  football: ["totalYards", "netPassingYards", "rushingYards", "yardsPerPlay", "firstDowns", "thirdDownEff", "fourthDownEff", "redZoneAttempts", "turnovers", "sacksYardsLost", "totalPenaltiesYards", "possessionTime"],
  basketball: ["fieldGoalPct", "threePointFieldGoalPct", "freeThrowPct", "totalRebounds", "offensiveRebounds", "assists", "steals", "blocks", "totalTurnovers", "fastBreakPoints", "pointsInPaint", "fouls", "largestLead"],
  hockey: ["shotsTotal", "powerPlayGoals", "powerPlayOpportunities", "faceoffPercent", "hits", "blockedShots", "takeaways", "giveaways", "penaltyMinutes"],
  soccer: ["possessionPct", "totalShots", "shotsOnTarget", "wonCorners", "saves", "passPct", "totalPasses", "foulsCommitted", "offsides", "yellowCards", "redCards"],
  baseball: ["runs", "hits", "homeRuns", "RBIs", "walks", "strikeouts", "runnersLeftOnBase", "stolenBases", "avg", "OPS"],
};
const LABEL = { fieldGoalPct: "Field goal %", threePointFieldGoalPct: "Three-point %", freeThrowPct: "Free throw %", totalYards: "Total yards", netPassingYards: "Passing yards", rushingYards: "Rushing yards", yardsPerPlay: "Yards per play", firstDowns: "First downs", thirdDownEff: "Third down", fourthDownEff: "Fourth down", redZoneAttempts: "Red zone", sacksYardsLost: "Sacked, yards lost", totalPenaltiesYards: "Penalties, yards", possessionTime: "Possession", totalTurnovers: "Turnovers", totalRebounds: "Rebounds", offensiveRebounds: "Offensive rebounds", fastBreakPoints: "Fast-break points", pointsInPaint: "Points in the paint", largestLead: "Biggest lead", shotsTotal: "Shots", powerPlayGoals: "Power-play goals", powerPlayOpportunities: "Power plays", faceoffPercent: "Faceoffs won %", blockedShots: "Blocked shots", penaltyMinutes: "Penalty minutes", possessionPct: "Possession %", totalShots: "Shots", shotsOnTarget: "Shots on target", wonCorners: "Corners", passPct: "Passes completed %", totalPasses: "Passes", foulsCommitted: "Fouls", yellowCards: "Yellow cards", redCards: "Red cards", homeRuns: "Home runs", runnersLeftOnBase: "Left on base", stolenBases: "Stolen bases", avg: "Batting average" };
function teamStats(m) {
  const { g, d } = m;
  const of = (id) => {
    const t = (d.boxscore?.teams || []).find((x) => String(x.team?.id) === id);
    const o = new Map();
    for (const s of t?.statistics || []) { if (Array.isArray(s.stats)) { if (s.name === "batting") for (const x of s.stats) o.set(x.name, x); } else o.set(s.name, s); }
    return o;
  };
  const [a, b] = ordered(g), A = of(a.id), B = of(b.id);
  let names = (STATS[g.sport] || []).filter((n) => A.has(n) || B.has(n));
  if (!names.length) names = [...A.keys()].slice(0, 12);
  if (!names.length) return "";
  const val = (s, n) => { const v = s?.displayValue ?? ""; return n === "passPct" && Number(v) <= 1 ? String(Math.round(Number(v) * 100)) : v; };
  const n2 = (v) => { const x = String(v); if (/^\d+:\d+$/.test(x)) { const [p, q] = x.split(":"); return +p * 60 + +q; } const f = x.match(/^(\d+)[-/](\d+)$/); if (f) return null; return Number(x.replace(/,/g, "")); };
  return html`<section class="panel" data-key="stats"><h2>Team stats</h2><div class="st-head"><span>${logo(a, { w: 24 })}${a.abbr}</span><span>${b.abbr}${logo(b, { w: 24 })}</span></div>
    ${names.map((n) => { const x = val(A.get(n), n), y = val(B.get(n), n), nx = n2(x), ny = n2(y), sum = nx + ny, bar = nx != null && ny != null && sum > 0;
      return html`<div class="st"><b class="num ${bar && nx > ny ? "more" : ""}">${x}</b><span>${LABEL[n] || (A.get(n) || B.get(n)).displayName || (A.get(n) || B.get(n)).label}</span><b class="num ${bar && ny > nx ? "more" : ""}">${y}</b>${bar ? html`<div class="split"><i style="width:${(nx / sum) * 100}%;background:${ink(a)}"></i><i style="width:${(ny / sum) * 100}%;background:${ink(b)}"></i></div>` : ""}</div>`; })}</section>`;
}

/* ---- box score ---- */
const TRIM = { "forwards": ["G", "A", "S", "+/-", "HT", "BS", "PIM", "TOI"], "defenses": ["G", "A", "S", "+/-", "HT", "BS", "PIM", "TOI"], "skaters": ["G", "A", "S", "+/-", "HT", "BS", "PIM", "TOI"], batting: ["AB", "R", "H", "RBI", "HR", "BB", "K", "AVG"], pitching: ["IP", "H", "R", "ER", "BB", "K", "HR", "PC-ST", "ERA"] };
const GROUP = { defenses: "Defense", defensive: "Defense", kickReturns: "Kick returns", puntReturns: "Punt returns" };
function boxScore(m, mem) {
  const { g, d } = m, [a, b] = ordered(g), side = mem.team === "b" ? b : a;
  const pick = tabs([["a", a.name], ["b", b.name]], mem.team || "a", "box-team", "Team");
  if (g.sport === "soccer") {
    const r = (d.rosters || []).find((x) => String(x.team?.id) === side.id);
    if (!r?.roster?.length) return "";
    const st = (p, n) => Number(p.stats?.find((s) => s.name === n)?.displayValue || 0);
    const li = (p) => html`<tr><th scope="row"><span class="soft num">${p.jersey}</span> <a href="#~player/${g.lg}/${p.athlete.id}">${p.athlete.displayName}</a>${p.subbedOut ? html` <span class="soft">off</span>` : ""}${p.subbedIn ? html` <span class="soft">on</span>` : ""}</th><td>${p.position?.abbreviation || ""}</td><td>${st(p, "totalGoals") || ""}</td><td>${st(p, "goalAssists") || ""}</td><td>${st(p, "totalShots") || ""}</td><td>${st(p, "yellowCards") ? html`<i class="card yellow"></i>` : ""}${st(p, "redCards") ? html`<i class="card redc"></i>` : ""}</td></tr>`;
    const tb = (name, list) => (list.length ? html`<h3>${name}</h3><div class="tbl"><table><thead><tr><th></th><th>Pos</th><th>G</th><th>A</th><th>Sh</th><th></th></tr></thead><tbody>${list.map(li)}</tbody></table></div>` : "");
    return html`<section class="panel" data-key="box">${pick}${tb(`Lineup${r.formation ? `, ${r.formation}` : ""}`, r.roster.filter((p) => p.starter))}${tb("Bench", r.roster.filter((p) => !p.starter))}</section>`;
  }
  if (g.sport === "cricket") return cricketCard(m);
  const t = (d.boxscore?.players || []).find((x) => String(x.team?.id) === side.id);
  if (!t) return "";
  const groups = (t.statistics || []).filter((s) => s.athletes?.length).map((s) => {
    const labels = s.labels || s.names || [], type = s.name || s.type || "";
    const want = TRIM[type]?.filter((l) => labels.includes(l));
    const ix = want?.length ? want.map((l) => labels.indexOf(l)) : labels.map((_, i) => i);
    const rows = s.athletes.filter((p) => p.stats?.length && !p.didNotPlay);
    const out = s.athletes.filter((p) => !p.stats?.length || p.didNotPlay);
    if (!rows.length) return "";
    return html`${type || t.statistics.length > 1 ? html`<h3>${GROUP[type] || (type || "Players").replace(/^./, (c) => c.toUpperCase())}</h3>` : ""}<div class="tbl"><table><thead><tr><th></th>${ix.map((i) => html`<th>${labels[i]}</th>`)}</tr></thead><tbody>
      ${rows.map((p) => html`<tr class="${p.active && g.state === "in" ? "on-now" : ""}"><th scope="row"><a href="#~player/${g.lg}/${p.athlete.id}">${p.athlete.shortName || p.athlete.displayName}</a>${g.sport === "basketball" && p.starter ? html` <span class="soft">${p.athlete.position?.abbreviation || ""}</span>` : ""}</th>${ix.map((i) => html`<td>${p.stats[i]}</td>`)}</tr>`)}
      ${s.totals?.some(Boolean) ? html`<tr class="total"><th scope="row">Team</th>${ix.map((i) => html`<td>${s.totals[i] ?? ""}</td>`)}</tr>` : ""}</tbody></table></div>${out.length && g.sport === "basketball" ? html`<p class="soft dnp">Did not play: ${out.map((p) => p.athlete.shortName || p.athlete.displayName).join(", ")}</p>` : ""}`;
  });
  return html`<section class="panel" data-key="box">${pick}${groups}</section>`;
}

function cricketCard({ d }) {
  const COLS = { Batting: [["runs", "R"], ["ballsFaced", "B"], ["fours", "4s"], ["sixes", "6s"]], Bowling: [["overs", "O"], ["maidens", "M"], ["conceded", "R"], ["wickets", "W"], ["economyRate", "Econ"]] };
  const cards = (d.matchcards || []).filter((c) => COLS[c.headline] && c.playerDetails?.length); if (!cards.length) return "";
  return html`<section class="panel" data-key="box">${cards.map((c) => { const cols = COLS[c.headline]; return html`<h3>${c.teamName} ${c.headline.toLowerCase()}</h3><div class="tbl"><table><thead><tr><th></th>${cols.map(([, h]) => html`<th>${h}</th>`)}</tr></thead><tbody>${c.playerDetails.filter((p) => p[cols[0][0]] !== "").map((p) => html`<tr><th scope="row">${p.playerName}${p.dismissal ? html` <span class="soft">${p.dismissal}</span>` : ""}</th>${cols.map(([k]) => html`<td>${p[k]}</td>`)}</tr>`)}</tbody></table></div>`; })}</section>`;
}

/* ---- plays ---- */
function playList(m, mem) {
  const { g, d, plays } = m, live = g.state === "in";
  if (g.sport === "football" && d.drives) {
    const drives = [...(d.drives.previous || [])];
    if (d.drives.current && !drives.some((x) => x.id === d.drives.current.id)) drives.push(d.drives.current);
    if (live) drives.reverse();
    return html`<section class="panel" data-key="plays"><h2>Drives</h2>${drives.map((dr, i) => { const t = String(dr.team?.id) === g.home.id ? g.home : g.away;
      return html`<details class="drive" data-key="dr-${dr.id}" ${live && !i ? raw("open") : ""}><summary>${logo(t, { w: 24 })}<span><b>${dr.displayResult || "In progress"}</b><span class="soft">${dr.description || ""}${dr.start?.text ? ` from ${dr.start.text}` : ""}</span></span>${dr.isScore ? html`<span class="scored">Score</span>` : ""}</summary><ol>${(dr.plays || []).map((p) => html`<li class="${p.scoringPlay ? "is-score" : ""}"><b>${p.start?.down > 0 && p.start.shortDownDistanceText ? `${p.start.shortDownDistanceText}${p.start.possessionText ? `, ${p.start.possessionText}` : ""}` : p.type?.text || ""}</b><span>${p.text}</span></li>`)}</ol></details>`; })}</section>`;
  }
  let list, all = mem.all;
  if (g.sport === "soccer") {
    list = [...(d.commentary || [])].sort((a, b) => a.sequence - b.sequence).map((c) => ({ id: c.sequence, text: c.text, t: c.time?.displayValue || "", key: goalish(c.play || {}) || /^(goal|penalty|second half|first half|match ends)/i.test(c.text), per: c.play?.period?.number > 1 || parseInt(c.time?.displayValue, 10) > 45 ? "Second half" : "First half" }));
  } else {
    list = plays.filter((p) => p.text && (g.sport !== "baseball" || /play-result|start-inning|end-inning/.test(p.type?.type || "") || p.scoringPlay)).filter(once).map((p) => ({ id: p.id, text: p.text, t: g.sport === "baseball" ? "" : p.clock?.displayValue || "", key: !!p.scoringPlay, score: p.scoringPlay ? `${p.awayScore}-${p.homeScore}` : "", per: `${g.sport === "baseball" && p.period?.type ? `${p.period.type} ` : ""}${p.period?.displayValue || `Period ${p.period?.number}`}`, team: String(p.team?.id || "") }));
  }
  if (!list.length) return "";
  if (!all) { const k = list.filter((x) => x.key); if (k.length) list = k; else all = true; }
  if (live) list.reverse();
  const groups = [];
  for (const p of list) { const last = groups[groups.length - 1]; if (last && last.per === p.per) last.items.push(p); else groups.push({ per: p.per, items: [p] }); }
  return html`<section class="panel" data-key="plays">${tabs([["key", g.sport === "soccer" ? "Key moments" : "Scoring"], ["all", "Every play"]], all ? "all" : "key", "play-filter", "Which plays")}
    ${groups.map((gr) => html`<h3>${gr.per}</h3><ol class="plays">${gr.items.map((p) => html`<li class="${p.key ? "is-score" : ""}"><span class="ev-t">${p.t}</span><span>${p.text}</span>${p.score ? html`<b class="num">${p.score}</b>` : ""}</li>`)}</ol>`)}</section>`;
}

/* ---- clips: ESPN's own files in a plain player, so there is nothing to insert an ad ---- */
export function clipsOf(d) {
  const seen = new Set();
  // Some clips are licensed for other countries only. Those stay out.
  const here = (v) => { const r = v.geoRestrictions, l = r?.countries || []; return !l.length || (r.type === "blacklist" ? !l.includes("US") : l.includes("US")); };
  return (d.videos || []).filter(here).map((v) => ({ id: String(v.id), title: v.headline || v.description || "Highlight", src: safeUrl(v.links?.source?.HD?.href || v.links?.source?.href || v.links?.source?.mezzanine?.href), poster: safeUrl(v.thumbnail), len: Number(v.duration) || 0, at: Date.parse(v.originalPublishDate) || 0,
    kind: /highlight/i.test(v.tracking?.coverageType || "") || /(game|full|extended) highlights/i.test(v.headline || "") ? "reel" : /one ?play/i.test(v.tracking?.coverageType || "") ? "play" : "talk" }))
    .filter((v) => /\.mp4(\?|$)/i.test(v.src) && !seen.has(v.id) && seen.add(v.id));
}
const clips = (list) => !list.length ? "" : html`<section class="panel" data-key="clips"><h2>All clips</h2><div class="clips">${list.map((c) => html`<figure data-key="v-${c.id}"><video controls playsinline preload="none" poster="${c.poster}" src="${c.src}"></video><figcaption>${c.title}${c.len ? html`<span class="soft">${Math.floor(c.len / 60)}:${String(c.len % 60).padStart(2, "0")}</span>` : ""}</figcaption></figure>`)}</div></section>`;

function recap(m) {
  const a = m.d.article;
  if (m.g.state !== "post" || !a?.story) return "";
  const body = cleanStory(a.story), img = safeUrl(a.images?.find((i) => i.type !== "Media" && i.width > i.height)?.url || "");
  return html`<section class="panel story" data-key="recap">${img ? html`<img class="hero" src="${small(img, 900)}" alt="" loading="lazy">` : ""}<h2 class="headline">${a.headline}</h2><p class="soft">${a.source === "AP" ? "Associated Press" : a.byline || "ESPN"}</p><div class="prose">${raw(body)}</div></section>`;
}

export function game([lgKey, id], ctx) {
  const mem = remember.get(id) || {}; remember.set(id, mem);
  let m = null, err = null, timer = 0;
  const show = player(() => ctx.update());
  const stop = () => { clearInterval(timer); timer = 0; mem.playing = false; };
  // Runs the whole game back in about fifteen seconds.
  const play = () => {
    if (timer) return stop();
    if (mem.at == null || mem.at >= mem.frames - 1) mem.at = 0;
    mem.playing = true;
    const step = Math.max(1, Math.ceil(mem.frames / 160)), gap = Math.min(900, Math.max(90, 15000 / mem.frames));
    timer = setInterval(() => { mem.at = (mem.at ?? 0) + step; if (mem.at >= mem.frames - 1) { mem.at = null; stop(); } ctx.update(); }, gap);
  };
  const view = {
    title: "Game", wp: null, look: "night", close() { stop(); show.stop(); },
    every: () => (m?.g.state === "in" ? 8000 : m?.g.state === "pre" && Date.parse(m.g.date) - Date.now() < 900000 ? 30000 : m?.g.state === "post" && Date.now() - Date.parse(m.g.date) < 8 * 3600e3 ? 60000 : 0), // clips keep arriving after the final whistle
    async load() { try { m = model(await summary(lgKey, id), lgKey, id); err = null; extras(m.g).then((x) => { if (x) { mem.extra = x; ctx.update(); } }).catch(() => {}); const [a, b] = ordered(m.g); view.wash = washOf(m.g); view.title = `${a.abbr} ${m.g.neutral || a === m.g.home ? "v" : "at"} ${b.abbr}`; } catch (e) { err = e; } },
    bar: () => (m ? barScore(m.g) : ""),
    scrub(v) { stop(); mem.at = v >= mem.frames - 1 ? null : v; ctx.update(); },
    act(name, v) {
      if (name === "game-tab") { mem.tab = v; stop(); show.stop(); } else if (show.act(name, v)) return true; else if (name === "box-team") mem.team = v; else if (name === "shot-team") mem.shotTeam = v; else if (name === "play-filter") mem.all = v === "all"; else if (name === "reveal") reveal(id);
      else if (name === "map") { mem.map = v; stop(); } else if (name === "inn") mem.inn = v; else if (name === "field-play") play(); else if (name === "field-now") { stop(); mem.at = null; } else return false;
      ctx.update(); return true;
    },
    render() {
      if (!m) return err ? failed("This game") : loading(6);
      const { g, d } = m;
      if (isHidden(g)) return html`${hero(m)}<div class="stack">${preview(m)}</div>`;
      const vids = mem.extra?.clips?.length ? mem.extra.clips : clipsOf(d), link = wantsLink(g, vids), film = g.state === "post" && !g.off ? show.load(() => recapOf(m, vids), `${vids.length}`) : null, box = boxScore(m, mem), pl = g.state === "pre" ? "" : playList(m, mem), stats = g.sport === "cricket" ? "" : teamStats(m);
      const list = [["sum", g.state === "pre" ? "Preview" : g.state === "in" ? "Live" : "Game"], pl && ["plays", "Plays"], g.state !== "pre" && String(box) && ["box", g.sport === "soccer" ? "Lineups" : g.sport === "cricket" ? "Scorecard" : "Box score"], g.state !== "pre" && String(stats) && ["stats", "Stats"], (vids.length || film || link) && ["clips", "Clips"]].filter(Boolean);
      const tab = list.some(([k]) => k === mem.tab) ? mem.tab : "sum";
      if (tab === "clips" && link && !mem.looking) { mem.looking = true; findVideo(g).catch(() => null).then((v) => { mem.video = v; if (!v) setTimeout(() => { mem.looking = false; }, 600000); ctx.update(); }); }
      view.wp = wpPoints(m);
      let body;
      if (tab === "plays") body = pl; else if (tab === "box") body = box; else if (tab === "stats") body = html`${shots(m, mem)}${stats}`; else if (tab === "clips") body = html`${film ? show.render() : ""}${link ? offsite(officialLink(g, mem.video)) : ""}${clips(vids)}`;
      else if (g.state === "pre") body = html`${liveField(m, mem)}${preview(m)}${outlook(m)}${leaders(m)}${lastFive(m)}${stats}${injuries(m)}`;
      else body = html`${liveField(m, mem)}${view.wp.length > 8 ? html`<section class="panel" data-key="wpb"><h2>Win probability</h2>${winProb(view.wp, g.home, g.away, ink(g.home), ink(g.away), g.state === "post")}</section>` : ""}${scoring(m)}${leaders(m)}${recap(m)}${preview(m)}`;
      return html`${hero(m)}${list.length > 1 ? tabs(list, tab, "game-tab", "Game sections") : ""}<div class="stack" data-key="body-${tab}">${body}</div>${err ? html`<p class="stale">Couldn't refresh. Showing the last update.</p>` : ""}`;
    },
  };
  return view;
}
