// Reddit's post game thread for a finished game. Reddit turns away apps that
// aren't signed in, so, as in V3, the thread is looked up in Arctic Shift, a
// free public archive that follows Reddit within minutes. Only a link is made:
// nothing from Reddit is shown or run in the app.
import { getJson } from "./api.js";
import { byKey } from "./leagues.js";
import { sportsToday } from "./util.js";

const ARCHIVE = "https://arctic-shift.photon-reddit.com/api/posts/search", HOUR = 3600e3;
const id = (g) => `${g.lg}/${g.id}`, match = (g) => g.sport === "soccer" || g.sport === "cricket";

/* ---- is this post the thread for that game? ---- */
const flat = (s) => ` ${String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’.]/g, "").replace(/#\d+\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim()} `;
const POST = /post[-\s]?(game|match)|\bpgt\b/i, NOT = /pre[-\s]?(game|match)|preview|index|weekly|daily|prediction|trash talk|highlights?\b/i, WOMEN = /\b(women'?s?|wbb|ncaaw|wsl|nwsl|uwcl)\b|\(w\)/i;
const LOOSE = new Set(["the", "fc", "cf", "sc", "afc", "united", "city", "university", "college", "club"]);
const SIDE = /^(north|south|east|west|northern|southern|eastern|western|central|new)$/, MORE = /^(state|st|tech|southern)$/;
// In college, "Michigan" must not match "Western Michigan" or "Michigan State".
function said(title, name, college) {
  if (!college) return title.includes(name);
  for (let i = title.indexOf(name); i >= 0; i = title.indexOf(name, i + 1)) {
    const before = title.slice(0, i).trim().split(" ").pop(), after = title.slice(i + name.length).trim().split(" ")[0];
    if (!SIDE.test(before) && !MORE.test(after)) return true;
  }
  return false;
}
function names(title, raw, t, college) {
  for (const n of [t.full, t.name].map(flat)) {
    if (!n.trim()) continue;
    if (said(title, n, college)) return true;
    const w = n.trim().split(" ").filter((x) => x.length > 2 && !LOOSE.has(x));
    if (w.length > 1 ? w.every((x) => title.includes(` ${x} `)) : w.length === 1 && w[0].length > 3 && said(title, ` ${w[0]} `, college)) return true;
  }
  return t.abbr?.length > 1 && new RegExp(`\\b${t.abbr.replace(/\W/g, "")}\\b`).test(raw); // "PGT: STL at VGK"
}
export function pickThread(posts, g) {
  const start = Date.parse(g.date), ok = (posts || []).filter((p) => {
    const tag = `${p.link_flair_text || ""} ${p.title || ""}`, at = p.created_utc * 1000;
    if (!/^[a-z0-9]{4,12}$/.test(p.id || "") || !POST.test(tag) || NOT.test(p.title) || p.author === "[deleted]" || !(at > start + HOUR && at < start + 14 * HOUR)) return false;
    if (WOMEN.test(p.title) && !/^w/.test(g.lg)) return false;
    const title = flat(p.title); return [g.home, g.away].every((t) => names(title, p.title, t, byKey[g.lg].college));
  }).sort((a, b) => a.created_utc - b.created_utc);
  // Two people often post one at once; the busy one is the one people are in.
  return ok.filter((p) => p.created_utc - ok[0].created_utc < 5400).sort((a, b) => (b.num_comments || 0) - (a.num_comments || 0))[0]?.id || "";
}

/* ---- looking it up ---- */
const KEEP = "sportsV4threads", read = () => { try { return JSON.parse(localStorage.getItem(KEEP)) || {}; } catch { return {}; } };
const found = new Map(Object.entries(read())), tried = new Map(), busy = new Set();
let line = Promise.resolve();

async function postsIn(sub, from, to) {
  const out = []; let before = Math.floor(to / 1000); const after = Math.floor(from / 1000);
  for (let page = 0; page < 8 && before > after; page++) {
    const q = new URLSearchParams({ subreddit: sub, sort: "desc", limit: "100", after, before, fields: "id,created_utc,title,author,link_flair_text,num_comments" });
    const list = (await getJson(`${ARCHIVE}?${q}`, { timeout: 15000 }))?.data || [];
    out.push(...list); if (list.length < 100) break;
    before = Math.min(...list.map((p) => p.created_utc));
  }
  return out;
}
const due = (g) => { const t = tried.get(id(g)); return byKey[g.lg].sub && !found.has(id(g)) && !busy.has(id(g)) && (!t || Date.now() - t.at > (t.err ? 2 * 60000 : Date.now() - Date.parse(g.date) < 10 * HOUR ? 4 * 60000 : 6 * HOUR)); };
// One trip per subreddit and day covers every finished game on the page.
export function loadThreads(seen, all, done) {
  const groups = new Map();
  for (const g of seen.filter(due)) { const d = sportsToday(new Date(g.date)), k = `${byKey[g.lg].sub}|${d}`; if (!groups.has(k)) groups.set(k, all.filter((x) => due(x) && byKey[x.lg].sub === byKey[g.lg].sub && sportsToday(new Date(x.date)) === d)); }
  for (const [k, games] of groups) {
    games.forEach((g) => busy.add(id(g)));
    line = line.then(async () => {
      const t = games.map((g) => Date.parse(g.date)); let err = false, posts = [];
      try { posts = await postsIn(k.split("|")[0], Math.min(...t) + HOUR, Math.min(Date.now(), Math.max(...t) + 8 * HOUR)); } catch { err = true; }
      for (const g of games) { const p = pickThread(posts, g); busy.delete(id(g)); if (p) found.set(id(g), p); else tried.set(id(g), { at: Date.now(), err }); }
      try { localStorage.setItem(KEEP, JSON.stringify(Object.fromEntries([...found].slice(-400)))); } catch { /* private browsing */ }
      done();
    });
  }
}

// { url, text } for a finished game, or null where there's no subreddit for it.
export function threadFor(g) {
  const sub = byKey[g.lg].sub; if (!sub || g.state !== "post" || g.off) return null;
  const p = found.get(id(g)), t = tried.get(id(g)), word = match(g) ? "match" : "game";
  if (p) return { url: `https://www.reddit.com/r/${sub}/comments/${p}/`, text: `Post ${word} thread`, sure: true };
  const q = `${[`Post ${word} thread`, `Post-${word} thread`, `Post${word} thread`].map((x) => `title:"${x}"`).join(" OR ")}`, age = (Date.now() - Date.parse(g.date)) / (24 * HOUR);
  return { url: `https://www.reddit.com/r/${sub}/search/?${new URLSearchParams({ restrict_sr: "1", sort: "new", t: age > 25 ? "year" : age > 6 ? "month" : "week", q: `(${q}) title:"${g.away.name}" title:"${g.home.name}"` })}`, text: t ? "Search Reddit" : `Post ${word} thread`, sure: false };
}
