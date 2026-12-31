// Every league the app knows. `on` is the default; people change it in Settings.
const L = (key, path, label, name, o = {}) => ({ key, path, label, name, sport: path.split("/")[0], kind: "team", on: true, rss: [], ...o });
const cbs = (s) => ["CBS Sports", `https://www.cbssports.com/rss/headlines/${s}/`];
const yahoo = (s) => ["Yahoo Sports", `https://sports.yahoo.com/${s}/rss.xml`];
const guardian = (s) => ["The Guardian", `https://www.theguardian.com/${s}/rss`];
const bbc = (s) => ["BBC Sport", `https://feeds.bbci.co.uk/sport/${s}/rss.xml`];

export const LEAGUES = [
  L("cfb", "football/college-football", "CFB", "College football", {
    params: "groups=80&limit=200", college: true, playoffs: true, polls: true, rss: [cbs("college-football"), yahoo("ncaaf")] }),
  L("cbb", "basketball/mens-college-basketball", "CBB", "College basketball", {
    params: "groups=50&limit=200", college: true, polls: true, playoffs: [3, 15, 4, 10], rss: [cbs("college-basketball"), yahoo("ncaab")] }),
  L("nfl", "football/nfl", "NFL", "NFL", {
    divisions: true, cut: 7, playoffs: true, rss: [["ProFootballTalk", "https://profootballtalk.nbcsports.com/feed/"], cbs("nfl"), yahoo("nfl")] }),
  L("epl", "soccer/eng.1", "EPL", "Premier League", {
    rss: [guardian("football/premierleague"), bbc("football/premier-league"), ["Sky Sports", "https://www.skysports.com/rss/0,20514,11095,00.xml"]] }),
  L("ucl", "soccer/uefa.champions", "UCL", "Champions League", {
    playoffs: [2, 10, 6, 10], rss: [guardian("football/championsleague"), bbc("football/champions-league")] }),
  L("f1", "racing/f1", "F1", "Formula 1", {
    kind: "field", rss: [["Formula 1", "https://www.formula1.com/content/fom-website/en/latest/all.xml"], ["The Race", "https://www.the-race.com/rss"], bbc("formula1")] }),
  L("pga", "golf/pga", "PGA", "PGA Tour", {
    kind: "field", rss: [["GOLF.com", "https://golf.com/feed"], guardian("sport/golf"), bbc("golf")] }),
  L("dpw", "golf/eur", "DP World", "DP World Tour", { kind: "field" }),
  L("nhl", "hockey/nhl", "NHL", "NHL", {
    divisions: true, playoffs: [4, 16, 6, 30], rss: [guardian("sport/nhl"), cbs("nhl"), yahoo("nhl")] }),
  L("nba", "basketball/nba", "NBA", "NBA", {
    divisions: true, cut: 6, cut2: 10, playoffs: [4, 12, 6, 30], rss: [guardian("sport/nba"), cbs("nba"), yahoo("nba")] }),
  L("mlb", "baseball/mlb", "MLB", "MLB", {
    divisions: true, cut: 6, playoffs: [9, 28, 11, 10], rss: [["MLB Trade Rumors", "https://www.mlbtraderumors.com/feed"], cbs("mlb"), yahoo("mlb")] }),
  L("cbase", "baseball/college-baseball", "CBase", "College baseball", {
    params: "limit=400", college: true, rss: [["D1Baseball", "https://d1baseball.com/feed/"], ["Baseball America", "https://www.baseballamerica.com/feed/"]] }),
  L("ipl", "cricket/8048", "IPL", "Indian Premier League", {
    rss: [["ESPNcricinfo", "https://www.espncricinfo.com/rss/content/story/feeds/6.xml"], bbc("cricket")] }),
  L("wcbb", "basketball/womens-college-basketball", "WCBB", "Women's college basketball", {
    on: false, params: "groups=50&limit=200", college: true, polls: true }),
  L("wnba", "basketball/wnba", "WNBA", "WNBA", { on: false }),
  L("mls", "soccer/usa.1", "MLS", "Major League Soccer", { on: false }),
];

export const byKey = Object.fromEntries(LEAGUES.map((l) => [l.key, l]));
export const byPath = Object.fromEntries(LEAGUES.map((l) => [l.path, l]));

// Standings columns: [stat types to look for, heading]
export const COLUMNS = {
  football: [[["wins"], "W"], [["losses"], "L"], [["ties"], "T"], [["winpercent"], "Pct"], [["pointdifferential", "differential"], "Diff"], [["streak"], "Strk"]],
  basketball: [[["wins"], "W"], [["losses"], "L"], [["winpercent"], "Pct"], [["gamesbehind"], "GB"], [["streak"], "Strk"]],
  baseball: [[["wins"], "W"], [["losses"], "L"], [["winpercent"], "Pct"], [["gamesbehind"], "GB"], [["streak"], "Strk"]],
  hockey: [[["gamesplayed"], "GP"], [["wins"], "W"], [["losses"], "L"], [["otlosses"], "OTL"], [["points"], "Pts"]],
  soccer: [[["gamesplayed"], "GP"], [["wins"], "W"], [["ties"], "D"], [["losses"], "L"], [["pointdifferential"], "GD"], [["points"], "Pts"]],
  cricket: [[["matchesplayed", "gamesplayed"], "M"], [["wins", "matcheswon"], "W"], [["losses", "matcheslost"], "L"], [["netrr", "netrunrate"], "NRR"], [["points", "matchpoints"], "Pts"]],
  racing: [[["championshippts", "points"], "Pts"]],
  golf: [[["wins"], "W"], [["cuppoints", "points"], "Pts"]],
  college: [[["vsconf"], "Conf"], [["total"], "Overall"], [["streak"], "Strk"]],
};
