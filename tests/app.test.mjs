// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { isPromo, isFiller, plainName } from "../js/clean.js";
import { html, raw, safeUrl, sportsToday, addDays, teamInk, contrast, deep, washes } from "../js/util.js";
import { toGame, isTight, toTable, toField, groupRounds, mergeNews } from "../js/api.js";
import { byKey, LEAGUES } from "../js/leagues.js";
import { circuit } from "../js/draw.js";
import { matchClips } from "../js/views/recap.js";
import { mlbClips, mlbGame, pickVideo, wantsLink, officialLink } from "../js/highlights.js";
import { watchLink, bestStation } from "../js/watch.js";
import { readLine, readLive } from "../js/odds.js";
import { pickThread, threadFor } from "../js/threads.js";

const root = new URL("../", import.meta.url);
const file = (p) => readFileSync(new URL(p, root), "utf8");
const event = (o = {}) => ({ id: "1", date: "2026-12-31T01:00Z", competitions: [{ status: { period: 4, displayClock: "2:00", type: { state: "in", shortDetail: "2:00 - 4th" } }, competitors: [
  { homeAway: "home", score: "20", team: { id: "1", name: "Bears" } }, { homeAway: "away", score: "17", team: { id: "2", name: "Lions" } }], ...o }] });

test("betting promos are dropped", () => {
  for (const title of ["DraftKings promo code: Bet $5, get $200", "NFL Week 17 best bets", "Lions vs. Bears odds, picks, line, prediction", "FanDuel offers bonus bets for bowl season", "Top player props for Thursday", "How to bet the Rose Bowl", "Georgia vs. BYU prediction, pick, odds, spread: Bulldogs draw Cougars", "Kalshi promo code for New Year's Eve"])
    assert.equal(isPromo({ title }), true, title);
});
test("real news is kept, including news about gambling", () => {
  for (const title of ["Lions hold off Giants", "NBA suspends guard after betting investigation", "Player charged in gambling probe", "DraftKings sued over data breach", "Best of the bowl season", "Coach parlayed a hot start into an extension", "Alabama picks a new coach"])
    assert.equal(isPromo({ title }), false, title);
});
test("sales lines inside a story are removed", () => {
  for (const t of ["Subscribe to our newsletter", "ADVERTISEMENT", "Sign up for the morning email", "New FanDuel users get $200 in bonus bets", "------", "See AP’s full NBA coverage here", ""]) assert.equal(isFiller(t), true, t);
  assert.equal(isFiller("Goff finished 24 of 32 for 275 yards and a touchdown."), false);
});
test("sponsors come off event names", () => {
  const cases = { "Las Vegas Bowl Presented by AWM": "Las Vegas Bowl", "Old El Paso Sun Bowl": "Sun Bowl", "Kinder's Texas Bowl": "Texas Bowl", "College Football Playoff Quarterfinal at the Vrbo Fiesta Bowl": "Quarterfinal at the Fiesta Bowl",
    "College Football Playoff Quarterfinal at the Rose Bowl Game Pres. by Prudential": "Quarterfinal at the Rose Bowl", "College Football Playoff Quarterfinal at the Goodyear Cotton Bowl Classic": "Quarterfinal at the Cotton Bowl", "College Football Playoff National Championship Presented by AT&T": "National Championship",
    "PGA Tour Q-School presented by Korn Ferry": "PGA Tour Q-School", "Etihad Airways Abu Dhabi GP": "Abu Dhabi GP", "Carabao Cup": "League Cup", "AFC Wild Card Playoffs": "AFC Wild Card Playoffs", "Super Bowl LXI": "Super Bowl LXI" };
  for (const [a, b] of Object.entries(cases)) assert.equal(plainName(a), b);
});
test("feed text cannot become markup", () => {
  assert.equal(String(html`<b>${"<img onerror=x>"}</b>${raw("<i></i>")}${[1, null, false]}`), "<b>&lt;img onerror=x&gt;</b><i></i>1");
  assert.equal(safeUrl("javascript:alert(1)"), ""); assert.equal(safeUrl("http://a.com/x"), "https://a.com/x");
});
test("the sports day ends at 4 a.m.", () => {
  assert.equal(sportsToday(new Date(2026, 11, 31, 0, 5)), "20261230"); assert.equal(sportsToday(new Date(2026, 11, 31, 4, 5)), "20261231"); assert.equal(addDays("20261231", 1), "20270101");
});
test("a one-score game late is flagged, an early one isn't", () => {
  const g = toGame(event(), "nfl"); assert.equal(g.tight, true); assert.equal(g.home.name, "Bears");
  assert.equal(isTight({ ...g, period: 2 }), false); assert.equal(isTight({ ...g, home: { ...g.home, score: "40" } }), false);
});
test("hockey's clock counts down", () => {
  const g = (clock, period = 3) => isTight({ sport: "hockey", lg: "nhl", state: "in", period, clock, home: { score: "2" }, away: { score: "2" } });
  assert.equal(g("9:24"), true); assert.equal(g("20:00"), false); assert.equal(g("3:00", 1), false); assert.equal(g("4:00", 4), true);
});
test("the sportsbook in ESPN's data never reaches a game", () => {
  const g = toGame(event({ odds: [{ provider: { name: "DraftKings" }, link: { href: "https://sportsbook.draftkings.com" } }] }), "nfl");
  assert.doesNotMatch(JSON.stringify(g), /draftkings/i);
});
test("golf ties share a place", () => {
  const f = toField({ id: "9", name: "Open", date: "2026-07-10", competitions: [{ status: { type: { state: "post" } }, competitors: ["-9", "-7", "-7", "-6"].map((score, i) => ({ order: i + 1, score, athlete: { displayName: `P${i}` } })) }] }, "pga");
  assert.deepEqual(f.sessions[0].rows.map((r) => r.pos), ["1", "T2", "T2", "4"]);
});
test("tables sort by the right number for the sport", () => {
  const e = (name, o) => ({ team: { id: name, displayName: name }, stats: Object.entries(o).map(([type, value]) => ({ type, value, displayValue: String(value) })) });
  assert.deepEqual(toTable({ name: "x", standings: { entries: [e("A", { points: 10, wins: 5 }), e("B", { points: 12, wins: 4 })] } }, byKey.nhl)[0].rows.map((r) => r.name), ["B", "A"]);
  assert.deepEqual(toTable({ name: "x", standings: { entries: [e("A", { winpercent: 0.4 }), e("B", { winpercent: 0.6 })] } }, byKey.nba)[0].rows.map((r) => r.name), ["B", "A"]);
});
test("playoff games group by round, and repeat meetings become a series", () => {
  const g = (id, note, date, h = "1", a = "2") => ({ id, note, date, seasonType: 3, home: { id: h }, away: { id: a } });
  const cfp = groupRounds([g("1", "Quarterfinal at the Rose Bowl", "2027-01-01"), g("2", "First Round Game", "2026-12-19")], "cfb");
  assert.deepEqual(cfp.map((r) => r.name), ["First round", "Quarterfinals"]);
  assert.equal(groupRounds([g("1", "East 1st Round - Game 1", "2026-04-18"), g("2", "East 1st Round - Game 2", "2026-04-20", "2", "1")], "nba")[0].series[0].length, 2);
});
test("the same story from two feeds shows once, newest first", () => {
  assert.deepEqual(mergeNews([{ key: "a", title: "Big win", at: "2026-01-01" }, { key: "b", title: "Big Win!", at: "2026-01-02" }, { key: "c", title: "Other", at: "2026-01-03" }]).map((s) => s.key), ["c", "a"]);
});
test("team colours stay readable on both backgrounds", () => {
  for (const bg of ["ffffff", "20242e"]) for (const c of ["ffffff", "000000", "20242e", "ffd200", ""]) assert.ok(contrast(teamInk(c, "", bg).slice(1), bg) >= 3);
});
test("every team colour makes a background white text can be read on", () => {
  for (const c of ["ffffff", "000000", "ffd200", "fdb927", "95bfe5", "0b162a", "e31937", "#5086ce", "a5acaf", "", null]) assert.ok(contrast(deep(c).slice(1), "ffffff") >= 7, String(c));
});
test("two teams in the same colour still get different backgrounds", () => {
  const red = { color: "d11317", alt: "ffffff" }, red2 = { color: "ce1126", alt: "000000" }, blue = { color: "003e7e", alt: "ffffff" };
  for (const [a, b] of [[red, red2], [red, blue], [red, { color: "e81828", alt: "003278" }], [{ color: "e81828", alt: "003278" }, red]]) { const [x, y] = washes(a, b); assert.notEqual(x, y); }
});
test("a football spot becomes yards from the home goal line", () => {
  const at = (possessionText) => toGame(event({ situation: { possessionText, distance: 6 }, competitors: [{ homeAway: "home", team: { id: "1", abbreviation: "SEA" } }, { homeAway: "away", team: { id: "2", abbreviation: "LAR" } }] }), "nfl").sit.yard;
  assert.equal(at("SEA 35"), 35); assert.equal(at("LAR 20"), 80); assert.equal(at("50"), 50); assert.equal(at(""), null);
});
test("cricket scores are split into runs and overs", () => {
  const side = (homeAway, winner, l) => ({ homeAway, winner, score: "112 (16.4/20 ov, target 196)", team: { id: homeAway, displayName: homeAway, color: "#5086ce" }, linescores: [l] });
  const g = toGame({ id: "1", competitions: [{ status: { summary: "Home won by 5 runs", type: { state: "post", shortDetail: "Final" } }, competitors: [side("home", "true", { isBatting: true, runs: 167, wickets: 5, overs: 20 }), side("away", "false", { isBatting: true, runs: 112, wickets: 10, overs: 16.4 })] }] }, "ipl");
  assert.deepEqual([g.home.score, g.away.score, g.home.win, g.away.win, g.home.color, g.note], ["167/5", "112", true, false, "5086ce", "Home won by 5 runs"]);
});
test("circuits on the calendar have an outline that closes", () => {
  for (const [name, city] of [["Yas Marina Circuit", "Abu Dhabi"], ["Autódromo José Carlos Pace", "São Paulo"], ["Silverstone Circuit", "Silverstone"], ["Circuit de Monaco", "Monte Carlo"], ["Circuit of the Americas", "Austin"], ["Las Vegas Strip Circuit", "Las Vegas"]]) { const p = circuit(name, city); assert.ok(p, name); assert.deepEqual(p[0], p[p.length - 1]); }
  assert.equal(circuit("Somewhere new", ""), null);
});
test("the recap puts clips in game order and knows which scores have none", () => {
  const T = Date.parse("2026-12-31T01:00Z"), min = (n) => new Date(T + n * 60000).toISOString();
  const play = (id, n, text, scoringPlay = true) => ({ id, wallclock: min(n), text, scoringPlay });
  const plays = [play("a", 0, "Jordan Lyle 7 Yd Run"), play("x", 10, "J.Smith sacked", false), play("b", 30, "Creed Whittemore 20 Yd pass from Devon Dampier"), play("c", 60, "Jake Weinberg 31 Yd Field Goal"), play("d", 61.5, "Wayshawn Parker 19 Yd Run")];
  const clip = (title, n) => ({ title, at: Date.parse(min(n)) });
  const clips = [clip("Wayshawn Parker dashes in to add to Utah's lead", 67), clip("Devon Dampier links up with Creed Whittemore to extend the lead", 36), clip("Jordan Lyle powers in for the opening TD", 6), clip("Another look at Jordan Lyle's TD", 7)];
  const { shown, missing } = matchClips(clips, plays, plays.filter((p) => p.scoringPlay));
  assert.deepEqual(shown.map((x) => x.play?.id), ["a", "b", "d"]); assert.deepEqual(missing.map((p) => p.id), ["c"]);
  const save = matchClips([clip("Anton Forsberg makes beautiful save", 20)], [play("g", 14, "Alex Forsberg Goal"), play("s", 13, "Shot saved by Anton Forsberg", false)], [play("g", 14, "Alex Forsberg Goal")]);
  assert.equal(save.shown[0].play.id, "s");
});
test("the page forbids outside scripts and frames, and links to no sportsbook", () => {
  const csp = file("index.html").match(/Content-Security-Policy" content="([^"]+)/)[1];
  assert.match(csp, /script-src 'self';/); assert.match(csp, /frame-src 'none'/); assert.match(csp, /default-src 'none'/);
  const code = ["js", "js/views"].flatMap((d) => readdirSync(new URL(d, root)).filter((f) => f.endsWith(".js")).map((f) => file(`${d}/${f}`))).join("\n") + file("index.html");
  assert.doesNotMatch(code, /sportsbook\.\w+\.com|<iframe|youtube\.com\/embed|googletag|doubleclick|platform\.twitter/i);
  for (const host of new Set([...file("js/api.js").matchAll(/https:\/\/([\w.-]+(?:espn\.com|workers\.dev))/g)].map((m) => m[1]))) assert.ok(csp.includes(host), host);
});
test("every file kept for offline use exists, and none is missing", () => {
  const sw = file("sw.js"), names = [...sw.matchAll(/"((?:views\/)?[a-z]+)"/g)].map((m) => m[1]).filter((n) => existsSync(new URL(`js/${n}.js`, root)));
  const all = ["js", "js/views"].flatMap((d) => readdirSync(new URL(d, root)).filter((f) => f.endsWith(".js")).map((f) => `${d}/${f}`.replace(/^js\//, "").replace(".js", "")));
  assert.deepEqual([...names].sort(), all.sort());
});
test("league keys are unique and watch links resolve", () => {
  assert.equal(new Set(LEAGUES.map((l) => l.key)).size, LEAGUES.length); assert.match(watchLink("ESPN"), /tv\.youtube/); assert.match(watchLink("ESPN+"), /espn\.com\/watch/); assert.equal(watchLink("ABTV"), "");
});
test("baseball clips keep plays and recaps, and drop interviews", () => {
  const item = (id, headline, duration, tags, guid) => ({ id, headline, duration, guid, date: "2026-10-29T01:00:00Z", keywordsAll: tags.map((value) => ({ value })), playbacks: [{ name: "mp4Avc", url: `https://mlb-cuts-diamond.mlb.com/${id}.mp4` }], image: { templateUrl: "https://img.mlbstatic.com/{formatInstructions}/x" } });
  const got = mlbClips({ highlights: { highlights: { items: [item("p", "Contreras' RBI double", "00:00:31", ["highlight"], "u1"), item("i", "Yelich: 'Best feeling ever'", "00:01:15", ["highlight", "interview"]), item("c", "Condensed Game", "00:23:58", ["condensed-game"]), item("r", "Game 5 Highlights", "00:07:28", ["game-recap"]), item("a", "Ball 1 overturned after ABS challenge", "00:00:20", ["highlight"], "u2")] } } });
  assert.deepEqual(got.map((c) => [c.kind, c.len]), [["reel", 448], ["long", 1438], ["play", 31]]); assert.match(got[0].poster, /w_640/);
  const team = (name) => ({ team: { name } }), games = [1, 2].map((n) => ({ gamePk: n, gameDate: `2026-07-01T${n === 1 ? 17 : 23}:00:00Z`, teams: { home: team("Tampa Bay Rays"), away: team("Milwaukee Brewers") } }));
  assert.equal(mlbGame({ dates: [{ games }] }, { date: "2026-07-01T23:05Z", home: { full: "Tampa Bay Rays" }, away: { full: "Milwaukee Brewers" } }), 2);
});
test("a highlight link opens the exact official video, or says there isn't one", () => {
  const T = (full, name = full) => ({ full, name }), v = (title, channelName, pubDate, videoId = "9hzZOpj72Ug") => ({ title, channelName, pubDate, videoId });
  const g = { lg: "epl", id: "1", sport: "soccer", state: "post", date: "2026-12-30T20:15Z", home: T("Aston Villa"), away: T("Liverpool") };
  const right = v("Aston Villa v. Liverpool | PREMIER LEAGUE HIGHLIGHTS | 12/30/2026", "NBC Sports", "2026-12-30T23:24:12Z");
  const fan = v("Aston Villa 2-5 Liverpool | Premier League Highlights", "Xtreme Sport", "2026-12-31T08:55:05Z", "jwbwVT53EPg"), other = v("Fulham v. Arsenal | PREMIER LEAGUE HIGHLIGHTS | 12/30/2026", "NBC Sports", "2026-12-30T22:04:52Z", "uayIccobeSM");
  assert.deepEqual(pickVideo([fan, other, right], g), { id: "9hzZOpj72Ug", by: "NBC Sports" });
  assert.equal(pickVideo([fan, other, { ...right, pubDate: "2026-04-01T00:00:00Z" }, { ...right, title: "Reactions to Aston Villa v. Liverpool highlights" }], g), null);
  const mu = { ...g, home: T("Manchester United", "Man United"), away: T("Brighton & Hove Albion", "Brighton") };
  assert.ok(pickVideo([v("Manchester United v. Brighton | PREMIER LEAGUE HIGHLIGHTS", "NBC Sports", "2026-12-30T23:24:12Z")], mu)); assert.equal(pickVideo([v("Manchester City v. Brighton | PREMIER LEAGUE HIGHLIGHTS", "NBC Sports", "2026-12-30T23:24:12Z")], mu), null);
  const f1 = { lg: "f1", sport: "racing", field: true, state: "post", name: "Etihad Airways Abu Dhabi Grand Prix", date: "2026-12-04T09:30Z", end: "2026-12-06T13:00Z" };
  assert.equal(pickVideo([v("Qualifying Highlights | 2026 Abu Dhabi Grand Prix", "FORMULA 1", "2026-12-05T15:44:26Z", "slwwnfLeQyM"), v("Race Highlights | 2026 Abu Dhabi Grand Prix", "FORMULA 1", "2026-12-06T15:27:19Z", "gYVEQWkpIMA")], f1).id, "gYVEQWkpIMA");
  assert.equal(officialLink(g, { id: "9hzZOpj72Ug", by: "NBC Sports" }).url, "https://www.youtube.com/watch?v=9hzZOpj72Ug"); assert.equal(officialLink(g, undefined).url, undefined); assert.match(officialLink(g, null).url, /\/results\?search_query=Aston%20Villa%20v\.%20Liverpool/);
  assert.equal(wantsLink(g, [{ kind: "talk" }]), true); assert.equal(wantsLink(g, [{ kind: "play" }]), false); assert.equal(wantsLink({ ...g, state: "in" }), false);
  assert.match(officialLink(f1, null).url, /Race%20Highlights%202026%20Abu%20Dhabi%20Grand%20Prix/);
});

test("dragging a league tab keeps hidden leagues and loses none", async () => {
  const { reorder } = await import("../js/leaguebar.js");
  const l = [{ key: "a", on: true }, { key: "b", on: false }, { key: "c", on: true }, { key: "d", on: true }];
  const r = reorder(l, ["d", "a", "c"]);
  assert.deepEqual(r.map((x) => x.key), ["d", "a", "c", "b"]);
  assert.equal(r.find((x) => x.key === "b").on, false);
});

test("each score points at the service that has the game", () => {
  const g = { lg: "nfl", id: "401873156", tv: [] }, best = (tv, own, o = {}) => bestStation({ ...g, ...o, tv }, own);
  assert.equal(best([]), null);
  assert.equal(best(["Prime Video"]).name, "Prime Video");
  assert.equal(best(["ESPN Unlmtd"]).url, "https://www.espn.com/nfl/game/_/gameId/401873156"); // the exact game
  assert.equal(best(["ESPN+"], false, { lg: "epl" }).url, "https://www.espn.com/soccer/match/_/gameId/401873156");
  assert.deepEqual([best(["NBC"]).via, best(["NBC"], true).via], ["YouTube TV", "Peacock"]);
  assert.match(best(["ABC", "ESPN"], true).url, /espn\.com\/nfl\/game/);
  assert.equal(best(["MLB.TV", "Apple TV"]).name, "Apple TV"); // season packages come last
  assert.equal(best(["NESN", "NBA League Pass"]).name, "NBA League Pass");
  assert.equal(best(["NESN"]).url, "");
  assert.equal(best(["USA Net"], true).via, "YouTube TV"); // no app of its own listed
});

test("odds: home and away the right way round, and only a live line is called live", () => {
  const o = (id, name, x) => ({ provider: { id, name }, ...x });
  const pre = o("100", "Book", { spread: -11.5, overUnder: 52.5, awayTeamOdds: { moneyLine: 486 }, homeTeamOdds: { moneyLine: -670 } }), live = o("200", "Book - Live Odds", { spread: -9.5, overUnder: 54.5, awayTeamOdds: { moneyLine: 377 }, homeTeamOdds: { moneyLine: -576 } });
  assert.deepEqual(readLive({ items: [pre, live] }), { home: { sp: "−9.5", ml: "−576" }, away: { sp: "+9.5", ml: "+377" }, draw: "", total: 54.5 });
  assert.equal(readLive({ items: [pre] }), null); // the NHL's feed stops at kickoff's line
  const board = readLine({ spread: 1.5, overUnder: 215.5, moneyline: { home: { close: { odds: "+101" } }, away: { close: { odds: "-119" } } } });
  assert.deepEqual([board.away, board.home], [{ sp: "−1.5", ml: "−119" }, { sp: "+1.5", ml: "+101" }]);
  assert.equal(readLine({ spread: 0, overUnder: 40 }).home.sp, "PK");
  assert.equal(readLine({}), null);
});

test("Reddit threads: the right game, or none", () => {
  const start = Date.parse("2026-12-31T20:00Z"), T = (full, name, abbr) => ({ full, name, abbr });
  const g = (lg, away, home) => ({ lg, id: "1", state: "post", date: new Date(start).toISOString(), away, home });
  const p = (id, title, h = 3, x = {}) => ({ id, title, created_utc: start / 1000 + h * 3600, author: "u", num_comments: 5, ...x });
  const nba = g("nba", T("New Orleans Pelicans", "Pelicans", "NO"), T("Detroit Pistons", "Pistons", "DET"));
  const win = "[Post Game Thread] The Detroit Pistons (20-11) defeat the New Orleans Pelicans (8-25), 115 - 97";
  assert.equal(pickThread([p("aaaaa", "[Game Thread] New Orleans Pelicans at Detroit Pistons", 0), p("bbbbb", win), p("ccccc", win.replace("Pistons", "Bulls"))], nba), "bbbbb");
  assert.equal(pickThread([p("bbbbb", win, 3, { num_comments: 2 }), p("ddddd", win, 3.1, { num_comments: 900 })], nba), "ddddd"); // posted twice
  assert.equal(pickThread([p("bbbbb", win, -20), p("eeeee", win, 30)], nba), ""); // another day's meeting
  assert.equal(pickThread([p("fffff", "PGT: NO at DET")], nba), "fffff");
  const cfb = g("cfb", T("Ohio State Buckeyes", "Ohio State", "OSU"), T("Michigan Wolverines", "Michigan", "MICH"));
  assert.equal(pickThread([p("ggggg", "[Postgame Thread] Western Michigan Defeats Ohio State 31-10"), p("hhhhh", "[Postgame Thread] Michigan State Defeats Ohio State 31-10")], cfb), "");
  assert.equal(pickThread([p("iiiii", "[Postgame Thread] #2 Ohio State Defeats Michigan 31-10")], cfb), "iiiii");
  const cbb = g("cbb", T("UConn Huskies", "UConn", "CONN"), T("Butler Bulldogs", "Butler", "BUT"));
  assert.equal(pickThread([p("jjjjj", "[Post Game Thread] UConn (W) defeats Butler, 88-40")], cbb), ""); // the women's game
  const epl = g("epl", T("Manchester United", "Man United", "MUN"), T("Brighton & Hove Albion", "Brighton", "BHA"));
  assert.equal(pickThread([p("kkkkk", "Post Match Thread: Brighton & Hove Albion 1-2 Manchester United | English Premier League")], epl), "kkkkk");
  const nhl = g("nhl", T("Colorado Avalanche", "Avalanche", "COL"), T("St. Louis Blues", "Blues", "STL"));
  assert.equal(pickThread([p("lllll", "Post Game Thread: Colorado Avalanche @ St. Louis Blues")], nhl), "lllll");
  assert.match(threadFor(nba).url, /reddit\.com\/r\/nba\/search/);
  assert.equal(threadFor({ ...nba, state: "in" }), null);
});
