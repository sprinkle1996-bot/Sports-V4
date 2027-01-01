// Where a game is being shown, and a link that opens it there.
// The addresses are ones each service hands to its own iPhone app, checked
// against the list Apple keeps (app-site-association, Dec 31 2026), so a tap
// opens the app when it's installed and the website when it isn't.
// No referral codes.
import { byKey } from "./leagues.js";

const nav = globalThis.navigator || {};
const handheld = /iPhone|iPad|Android/.test(nav.userAgent || "") || (/Mac/.test(nav.platform || "") && nav.maxTouchPoints > 1);

const YTTV = "https://tv.youtube.com/live";
const PEACOCK = "https://www.peacocktv.com/watch/sports", PARAMOUNT = "https://www.paramountplus.com/live-tv", MAX = "https://play.hbomax.com/sports", FOX = "https://www.foxone.com/";
const PRIME = handheld ? "https://app.primevideo.com/" : "https://www.amazon.com/gp/video/sports";

// ESPN's app opens the exact game from its web address.
const espn = (g) => {
  const [sport, league] = (byKey[g?.lg]?.path || "").split("/");
  if (!g?.id || g.field || !league || sport === "cricket") return "https://www.espn.com/watch/";
  return `https://www.espn.com/${sport === "soccer" ? "soccer/match" : `${league}/game`}/_/gameId/${g.id}`;
};
const apple = (g) => (g?.lg === "mls" ? "https://tv.apple.com/us/channel/mls/tvs.sbd.7000" : "https://tv.apple.com/");

// Streaming services: [channel name, link, service, rank]. Lower ranks win when a game
// is on several; season packages come last because they black out local games.
const APPS = [
  [/espn\s*(\+|plus|select|unlimited|unlmtd)|secn\s?\+|sec network\s?\+|accnx|acc network extra/i, espn, "ESPN", 0],
  [/peacock/i, PEACOCK, "Peacock", 0], [/paramount/i, PARAMOUNT, "Paramount+", 0], [/prime video|amazon/i, PRIME, "Prime Video", 0],
  [/apple\s*tv/i, apple, "Apple TV", 0], [/^(hbo )?max$/i, MAX, "HBO Max", 0], [/netflix/i, "https://www.netflix.com/browse", "Netflix", 0], [/fox one/i, FOX, "FOX One", 0],
  [/^youtube$/i, "https://www.youtube.com/", "YouTube", 0], [/hulu/i, "https://www.hulu.com/hub/sports", "Hulu", 0], [/willow/i, "https://www.willow.tv/", "Willow", 0], [/f1\s*tv/i, "https://f1tv.formula1.com/", "F1 TV", 0],
  [/nfl\+/i, "https://www.nfl.com/plus/", "NFL+", 2], [/league pass/i, "https://www.nba.com/watch/featured", "NBA League Pass", 2], [/^[\w ]+\.tv$/i, "https://www.mlb.com/live-stream-games", "MLB.TV", 2],
];
// TV channels, with the network's own app where it has one.
const CHANNELS = [
  [/^(abc|espn|espn2|espnu|espnews|secn|sec network|accn|acc network)$/i, espn, "ESPN"],
  [/^(nbc|nbcsn|tele|telemundo)$/i, PEACOCK, "Peacock"], [/^cbs$/i, PARAMOUNT, "Paramount+"], [/^(fox|fs1|fs2|btn|big ten network)$/i, FOX, "FOX One"], [/^(tnt|tbs|trutv)$/i, MAX, "HBO Max"], [/^nba ?tv$/i, "https://www.nba.com/watch/nba-tv", "the NBA app"],
  [/^(the )?cw$/i, "https://www.cwtv.com/", "the CW app"],
  [/^(usa|usa net(work)?|cnbc|nfl net(work)?|nhl net(work)?|golf( channel| chnl)?|cbssn|ion|univision|tudn)$/i],
];
const FULL = { "USA Net": "USA Network", Tele: "Telemundo", "ESPN Unlmtd": "ESPN Unlimited", "NFL Net": "NFL Network", "NHL Net": "NHL Network", SECN: "SEC Network", ACCN: "ACC Network", BTN: "Big Ten Network", CBSSN: "CBS Sports Network", "Golf Chnl": "Golf Channel", Fox: "FOX" };

// `own` opens a TV channel in its network's app rather than YouTube TV.
export function station(raw, g, own = false) {
  const n = String(raw).trim(), name = FULL[n] || n, go = (u) => (typeof u === "function" ? u(g) : u);
  const app = APPS.find(([re]) => re.test(n));
  if (app) return { name, via: "", url: go(app[1]), rank: app[3] };
  const ch = CHANNELS.find(([re]) => re.test(n));
  if (!ch) return { name, via: "", url: "", rank: 3 };
  return own && ch[1] ? { name, via: name === ch[2] ? "" : ch[2], url: go(ch[1]), rank: 1 } : { name, via: "YouTube TV", url: YTTV, rank: 1 };
}
export const watchLink = (n, g, own) => station(n, g, own).url;

// The one place to send someone for this game.
export function bestStation(g, own, tv = g.tv) {
  return (tv || []).map((n) => station(n, g, own)).sort((a, b) => a.rank - b.rank)[0] || null;
}
