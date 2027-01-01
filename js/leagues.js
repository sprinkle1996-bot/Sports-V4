// Every league the app knows. `on` is the default; people change it in Settings.
// The second value is the background colour while that league is on screen.
const L = (key, tint, path, label, name, o = {}) => ({ key, tint, path, label, name, sport: path.split("/")[0], kind: "team", on: true, rss: [], ...o });
const cbs = (s) => ["CBS Sports", `https://www.cbssports.com/rss/headlines/${s}/`];
const yahoo = (s) => ["Yahoo Sports", `https://sports.yahoo.com/${s}/rss.xml`];
const guardian = (s) => ["The Guardian", `https://www.theguardian.com/${s}/rss`];
const bbc = (s) => ["BBC Sport", `https://feeds.bbci.co.uk/sport/${s}/rss.xml`];

export const LEAGUES = [
  L("cfb", "7a2f12", "football/college-football", "CFB", "College football", { sub: "CFB",
    params: "groups=80&limit=200", college: true, playoffs: true, polls: true, rss: [cbs("college-football"), yahoo("ncaaf")] }),
  L("cbb", "7d3a0c", "basketball/mens-college-basketball", "CBB", "College basketball", { sub: "CollegeBasketball",
    params: "groups=50&limit=200", college: true, polls: true, playoffs: [3, 15, 4, 10], rss: [cbs("college-basketball"), yahoo("ncaab")] }),
  L("nfl", "12326b", "football/nfl", "NFL", "NFL", { sub: "nfl",
    divisions: true, cut: 7, playoffs: true, rss: [["ProFootballTalk", "https://profootballtalk.nbcsports.com/feed/"], cbs("nfl"), yahoo("nfl")] }),
  L("epl", "4a1260", "soccer/eng.1", "EPL", "Premier League", { sub: "soccer",
    rss: [guardian("football/premierleague"), bbc("football/premier-league"), ["Sky Sports", "https://www.skysports.com/rss/0,20514,11095,00.xml"]] }),
  L("ucl", "18267a", "soccer/uefa.champions", "UCL", "Champions League", { sub: "soccer",
    playoffs: [2, 10, 6, 10], rss: [guardian("football/championsleague"), bbc("football/champions-league")] }),
  L("f1", "7d1414", "racing/f1", "F1", "Formula 1", {
    kind: "field", rss: [["Formula 1", "https://www.formula1.com/content/fom-website/en/latest/all.xml"], ["The Race", "https://www.the-race.com/rss"], bbc("formula1")] }),
  L("pga", "14513a", "golf/pga", "PGA", "PGA Tour", {
    kind: "field", rss: [["GOLF.com", "https://golf.com/feed"], guardian("sport/golf"), bbc("golf")] }),
  L("dpw", "5c4310", "golf/eur", "DP World", "DP World Tour", { kind: "field" }),
  L("nhl", "1b4459", "hockey/nhl", "NHL", "NHL", { sub: "hockey",
    divisions: true, playoffs: [4, 16, 6, 30], rss: [guardian("sport/nhl"), cbs("nhl"), yahoo("nhl")] }),
  L("nba", "7a2036", "basketball/nba", "NBA", "NBA", { sub: "nba",
    divisions: true, cut: 6, cut2: 10, playoffs: [4, 12, 6, 30], rss: [guardian("sport/nba"), cbs("nba"), yahoo("nba")] }),
  L("mlb", "173f78", "baseball/mlb", "MLB", "MLB", { sub: "baseball",
    divisions: true, cut: 6, playoffs: [9, 28, 11, 10], rss: [["MLB Trade Rumors", "https://www.mlbtraderumors.com/feed"], cbs("mlb"), yahoo("mlb")] }),
  L("cbase", "5d2b1b", "baseball/college-baseball", "CBase", "College baseball", { sub: "collegebaseball",
    params: "limit=400", college: true, rss: [["D1Baseball", "https://d1baseball.com/feed/"], ["Baseball America", "https://www.baseballamerica.com/feed/"]] }),
  L("ipl", "1c3b8a", "cricket/8048", "IPL", "Indian Premier League", { sub: "Cricket",
    rss: [["ESPNcricinfo", "https://www.espncricinfo.com/rss/content/story/feeds/6.xml"], bbc("cricket")] }),
  L("bbl", "1f5f56", "cricket/8044", "BBL", "Big Bash League", { sub: "Cricket", on: false, rss: [bbc("cricket")] }),
  L("wcbb", "6a1f4a", "basketball/womens-college-basketball", "WCBB", "Women's college basketball", { sub: "NCAAW",
    on: false, params: "groups=50&limit=200", college: true, polls: true }),
  L("wnba", "8a3410", "basketball/wnba", "WNBA", "WNBA", { sub: "wnba", on: false }),
  L("mls", "2b3f52", "soccer/usa.1", "MLS", "Major League Soccer", { sub: "MLS", on: false }),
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
