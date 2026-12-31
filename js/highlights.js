// Highlights ESPN doesn't carry. Baseball's own feed has every play as a plain
// video file, so those play in the app. Nobody publishes ad-free video of the
// Premier League or most NFL games in the US, so those get a link that opens the
// exact official video in YouTube, never a player inside the app.
import { getJson, NEWS } from "./api.js";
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

/* ---- the official video on YouTube ----
   The news Worker can search YouTube. Each search counts against a daily
   allowance, so the app only looks when someone opens the Clips tab, and keeps
   what it finds. A video counts only if it's on the official channel, went up
   just after the game and names both teams: better no link than a wrong one. */
const day = (g) => new Date(g.date).toLocaleDateString("en-US", { timeZone: "America/New_York" });
const CHANNEL = {
  epl: { on: ["nbc sports", "usa sports"], ask: (a, b, g) => `${b} v. ${a} Premier League Highlights ${day(g)}` },
  ucl: { on: ["cbs sports golazo"], ask: (a, b) => `${b} vs. ${a} Extended Highlights UCL CBS Sports Golazo` },
  mls: { on: ["major league soccer"], ask: (a, b) => `${b} vs. ${a} Full Match Highlights MLS` },
  nfl: { on: ["nfl"], best: /game highlights/i, ask: (a, b) => `${a} vs ${b} Game Highlights NFL` },
  nba: { on: ["nba"], best: /full game highlights/i, ask: (a, b) => `${a} at ${b} Full Game Highlights NBA` },
  nhl: { on: ["nhl"], best: /(game|nhl) highlights/i, ask: (a, b) => `${a} vs. ${b} NHL Highlights` },
  bbl: { on: ["cricket.com.au"], ask: (a, b) => `${b} v ${a} BBL match highlights` },
  ipl: { on: ["ipl"], ask: (a, b) => `${b} vs ${a} IPL match highlights` },
  f1: { on: ["formula 1"], only: /^race highlights/i, ask: (y, name) => `Race Highlights ${y} ${name.match(/(?:\S+ )?\S+ grand prix/i)?.[0] || name}` },
  pga: { on: ["pga tour"], only: /round 4|final round/i, ask: (y, name) => `PGA TOUR Highlights Round 4 ${name} ${y}` },
  dpw: { on: ["dp world tour"], only: /round 4|final round/i, ask: (y, name) => `Round 4 Highlights ${y} ${name}` },
};
// First words that belong to more than one team.
const SHARED = /^(manchester|west|real|borussia|sporting|atletico|club|new|los|san|st|saint|york|city|united)$/;
const NICK = [[/wolverhampton/, "wolves"], [/tottenham/, "spurs"], [/paris saint/, "psg"], [/nottingham/, "nott'm forest"], [/manchester united/, "man utd"], [/manchester city/, "man city"]];
const bare = (t) => plain(t.full || t.name).replace(/\b(a?fc|cf|sc)\b/g, "").replace(/\s+/g, " ").trim();
const calls = (t) => { const f = bare(t), one = f.split(" ")[0]; return [f, plain(t.name), one.length > 3 && !SHARED.test(one) ? one : "", ...NICK.filter(([re]) => re.test(f)).map((n) => n[1])].filter(Boolean); };
const JUNK = /\b(women|podcast|preview|reacts?|reactions?|all goals|every (goal|touchdown)|takeaways|shorts)\b/i;
const COMMON = /^(tour|championship|classic|presented|invitational|tournament|masters|world|open|challenge)$/;

export function pickVideo(items, g) {
  const c = CHANNEL[g.lg], from = Date.parse(g.date), to = Date.parse(g.end || g.date) + 4 * DAY; if (!c) return null;
  const words = g.field && g.sport === "golf" ? plain(g.name).split(/[^a-z']+/).filter((w) => w.length > 3 && !COMMON.test(w)) : [];
  const ok = (items || []).filter((v) => {
    const s = plain(v.title), at = Date.parse(v.pubDate);
    if (!/^[\w-]{11}$/.test(v.videoId || "") || !c.on.includes(plain(v.channelName).trim()) || !/highlight/.test(s) || JUNK.test(s) || !(at > from && at < to)) return false;
    return g.field ? c.only.test(v.title) && (!words.length || words.some((w) => s.includes(w))) : [g.home, g.away].every((t) => calls(t).some((n) => s.includes(n)));
  });
  const v = ok.sort((a, b) => (c.best ? c.best.test(b.title) - c.best.test(a.title) : 0) || c.on.indexOf(plain(a.channelName).trim()) - c.on.indexOf(plain(b.channelName).trim()))[0];
  return v ? { id: v.videoId, by: v.channelName.trim() } : null;
}
const question = (g) => (g.field ? CHANNEL[g.lg].ask(new Date(g.date).getFullYear(), g.name) : CHANNEL[g.lg].ask(...[g.away, g.home].map((t) => String(t.full || t.name).replace(/\b(AFC|FC)\b/g, "").trim()), g));

const KEEP = "sportsV4videos";
const kept = () => { try { return JSON.parse(localStorage.getItem(KEEP)) || {}; } catch { return {}; } };
export async function findVideo(g) {
  const key = `${g.lg}/${g.id}`, all = kept(); if (all[key]) return all[key];
  const days = Math.max(2, Math.ceil((Date.now() - Date.parse(g.date)) / DAY) + 1);
  const d = await getJson(`${NEWS}/highlights?q=${encodeURIComponent(question(g))}&days=${days}&max=6`, { ttl: 10 * 60000, timeout: 15000, again: false });
  const v = pickVideo(d.items, g);
  if (v) { const e = [...Object.entries(kept()), [key, v]].slice(-150); try { localStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(e))); } catch { /* private browsing */ } }
  return v;
}

// Does this game need a link? `vids` is what already plays in the app.
export const wantsLink = (g, vids = []) => g.state === "post" && !g.off && !!CHANNEL[g.lg] && !vids.some((v) => v.kind !== "talk");
// `video`: undefined while looking, null when there isn't one yet.
export function officialLink(g, video) {
  const title = g.field ? g.name : g.sport === "soccer" || g.sport === "cricket" ? `${g.home.name} v ${g.away.name}` : `${g.away.name} ${g.neutral ? "v" : "at"} ${g.home.name}`;
  if (video) return { title, by: `${video.by} on YouTube`, url: `https://www.youtube.com/watch?v=${video.id}`, pic: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg` };
  if (video === undefined) return { title, by: "Finding the video" };
  return { title, by: "No official video found yet. Search YouTube", url: `https://www.youtube.com/results?search_query=${encodeURIComponent(question(g))}` };
}

export const extras = async (g) => (g.lg === "mlb" && !g.off && g.state !== "pre" ? { clips: await mlb(g) } : null);
