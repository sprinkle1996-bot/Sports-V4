// Highlights ESPN doesn't carry. Baseball's own feed has every play as a plain
// video file, so those play in the app. Nobody publishes ad-free video of the
// Premier League or most NFL games in the US, so those get a link to the
// league's or broadcaster's official video, never a player inside the app.
import { getJson } from "./api.js";
import { safeUrl } from "./util.js";

const DAY = 86400e3;
export const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'").toLowerCase();

/* ---- baseball ---- */
const MLB = "https://statsapi.mlb.com/api/v1";
const secs = (d) => String(d || "").split(":").reduce((a, n) => a * 60 + Number(n), 0) || 0;
const TALK = /interview|postgame|press-conference|imagen-interview/;
const DULL = /\b(challenge|overturned|confirmed|checked on|hit by pitch|anthem|first pitch|field view)\b/i;
export function mlbClips(d) {
  const out = [];
  for (const i of d?.highlights?.highlights?.items || []) {
    const tags = (i.keywordsAll || []).map((k) => k.value), src = safeUrl(i.playbacks?.find((p) => p.name === "mp4Avc")?.url || ""), len = secs(i.duration);
    if (!/\.mp4(\?|$)/i.test(src) || tags.some((t) => TALK.test(t))) continue;
    const kind = tags.includes("game-recap") || tags.includes("mlb_recap") ? "reel" : tags.some((t) => /^condensed.game$/.test(t)) ? "long" : i.guid && len <= 150 && !DULL.test(i.headline) ? "play" : "";
    if (!kind) continue;
    out.push({ id: `mlb-${i.id}`, title: String(i.headline).trim(), src, len, at: Date.parse(i.date) || 0, kind, poster: safeUrl((i.image?.templateUrl || "").replace("{formatInstructions}", "w_640,h_360,f_jpg,c_fill,g_auto")) });
  }
  const order = { reel: 0, long: 1, play: 2 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || a.at - b.at);
}
export function mlbGame(sched, g) {
  const all = (sched?.dates || []).flatMap((d) => d.games || []), named = (x, t) => plain(x.team?.name) === plain(t.full);
  return all.filter((x) => named(x.teams.home, g.home) && named(x.teams.away, g.away)).sort((a, b) => Math.abs(Date.parse(a.gameDate) - Date.parse(g.date)) - Math.abs(Date.parse(b.gameDate) - Date.parse(g.date)))[0]?.gamePk;
}
async function mlb(g) {
  const at = Date.parse(g.date), day = (t) => new Date(t).toISOString().slice(0, 10);
  const pk = mlbGame(await getJson(`${MLB}/schedule?sportId=1&startDate=${day(at - DAY)}&endDate=${day(at + DAY)}&fields=dates,games,gamePk,gameDate,teams,away,home,team,name`, { ttl: 6 * 3600e3 }), g);
  return pk ? mlbClips(await getJson(`${MLB}/game/${pk}/content`, { ttl: 50000, timeout: 20000 })) : [];
}

/* ---- the Premier League's own list of match highlights ---- */
const PL = "https://api.premierleague.com/content/premierleague/en?contentTypes=TEXT&limit=40&onlyRestrictedContent=false&tagNames=label%3AMatch%20highlights&detail=DETAILED&offset=";
const NICK = [[/manchester city/, ["man city"]], [/manchester united/, ["man utd", "man united"]], [/tottenham/, ["tottenham", "spurs"]], [/nottingham/, ["nott'm forest", "forest"]], [/wolverhampton/, ["wolves"]], [/crystal palace/, ["palace"]], [/aston villa/, ["villa"]], [/west ham/, ["west ham"]], [/brighton/, ["brighton"]], [/bournemouth/, ["bournemouth"]]];
const calls = (t) => { const f = plain(t.full).replace(/\b(afc|fc)\b/g, "").trim(); return [f, plain(t.name), ...(NICK.find(([re]) => re.test(f))?.[1] || [f.split(" ")[0]])]; };
// Only YouTube links that play in the US: the rest open a club's app or a login.
export function plMatch(items, g) {
  const at = Date.parse(g.date), has = (s, t) => calls(t).some((n) => n && s.includes(n));
  const x = (items || []).find((i) => {
    const d = Date.parse(i.date) - at, s = plain(i.title), land = (i.allowedTerritories || []).flatMap((a) => a.countryCodes || []);
    return d > 0 && d < 4 * DAY && has(s, g.home) && has(s, g.away) && (!land.length || land.includes("US")) && /^https:\/\/(www\.youtube\.com\/watch|youtu\.be\/)/.test(i.hotlinkUrl || "");
  });
  const id = x?.hotlinkUrl.match(/(?:v=|youtu\.be\/)([\w-]{11})/)?.[1];
  return id ? { url: `https://www.youtube.com/watch?v=${id}`, pic: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } : null;
}
async function pl(g) {
  for (let n = 0; n < 3; n++) {
    const items = (await getJson(PL + n * 40, { ttl: 10 * 60000 })).content || [], x = plMatch(items, g);
    if (x || !items.length || Date.parse(items[items.length - 1].date) < Date.parse(g.date)) return x;
  }
  return null;
}

/* ---- official channels ---- */
const tube = (name, handle) => (q) => ({ by: `${name} on YouTube`, url: `https://www.youtube.com/@${handle}/search?query=${encodeURIComponent(q)}` });
const CHANNEL = {
  nfl: tube("NFL", "NFL"), epl: tube("NBC Sports", "NBCSports"), ucl: tube("CBS Sports Golazo", "CBSSportsGolazo"), mls: tube("MLS", "mls"), nba: tube("NBA", "NBA"), nhl: tube("NHL", "NHL"),
  f1: tube("Formula 1", "Formula1"), pga: tube("PGA Tour", "pgatour"), dpw: tube("DP World Tour", "DPWorldTour"), bbl: tube("cricket.com.au", "cricketcomau"), ipl: () => ({ by: "iplt20.com", url: "https://www.iplt20.com/videos?category=highlights" }),
};
// Every link for a game, best first. `vids` is what already plays in the app.
export function officialLinks(g, vids, match) {
  if (g.state !== "post" || g.off || !CHANNEL[g.lg] || vids.some((v) => v.kind !== "talk")) return [];
  const home = g.sport === "soccer" || g.sport === "cricket" ? `${g.home.name} v ${g.away.name}` : `${g.away.name} ${g.neutral ? "v" : "at"} ${g.home.name}`;
  const out = [];
  if (match) out.push({ ...match, title: home, by: "Match highlights on YouTube" });
  out.push({ title: match ? "Extended highlights" : home, ...CHANNEL[g.lg](`${home.replace(/ (v|at) /, " ")} ${g.sport === "football" ? "game " : ""}highlights ${new Date(g.date).getFullYear()}`) });
  return out;
}
export const eventLinks = (ev) => (ev.state !== "post" || !CHANNEL[ev.lg] ? [] : [{ title: ev.name, ...CHANNEL[ev.lg](`${ev.name} ${new Date(ev.date).getFullYear()} highlights`) }]);

export async function extras(g) {
  if (g.off || g.state === "pre") return null;
  if (g.lg === "mlb") return { clips: await mlb(g) };
  if (g.lg === "epl" && g.state === "post") return { match: await pl(g) };
  return null;
}
