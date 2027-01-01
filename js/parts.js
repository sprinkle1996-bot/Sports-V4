// Pieces of the interface used by more than one view.
import { html, raw, clockTime, sportsToday, ymd, relDay, monthDay, weekday, teamInk, washes } from "./util.js";
import { small, darkLogo } from "./api.js";
import { byKey } from "./leagues.js";
import { isFollowed, isHidden, prefs } from "./store.js";
import { bestStation } from "./watch.js";
import { lineFor } from "./odds.js";
import { threadFor } from "./threads.js";
import { ask } from "./onscreen.js";

export const night = () => document.documentElement.dataset.look === "night";
export const SURFACE = { day: "ffffff", night: "20242e" };
export const ink = (t, on = night() ? "night" : "day") => teamInk(t.color, t.alt, SURFACE[on]);

const I = (d, extra = "") => raw(`<svg class="i" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${d}</svg>`);
const FLAG = '<path d="M6 21V4.2c4-2.2 7.4 1.8 12 0v9c-4.6 1.8-8-2.2-12 0"/>';
export const icon = {
  board: I('<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M12 5v14M7.5 10.2v3.6M16.5 10.2v3.6"/>'),
  tables: I('<path d="M4 19.5V14M9.3 19.5V9M14.7 19.5v-7.5M20 19.5V4.5"/>'),
  news: I('<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M7.5 9h9M7.5 12.5h9M7.5 16h5"/>'),
  tv: I('<rect x="3.5" y="5" width="17" height="11.5" rx="2.5"/><path d="M8.5 20h7"/>'),
  teams: I('<path d="M12 3.2l7.5 2.6v5.7c0 4.5-3.1 7.7-7.5 9.3-4.4-1.6-7.5-4.8-7.5-9.3V5.8z"/>'),
  search: I('<circle cx="10.7" cy="10.7" r="6.2"/><path d="M15.3 15.3 20 20"/>'),
  gear: I('<path d="M4 7.5h9M18 7.5h2M4 16.5h2M11 16.5h9"/><circle cx="15.5" cy="7.5" r="2.3"/><circle cx="8.5" cy="16.5" r="2.3"/>'),
  back: I('<path d="M14.5 5 7.5 12l7 7"/>'),
  cal: I('<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10.5h16M8.5 3.5v3.5M15.5 3.5v3.5"/>'),
  flag: (on) => I('<path d="M12 3.2l7.5 2.6v5.7c0 4.5-3.1 7.7-7.5 9.3-4.4-1.6-7.5-4.8-7.5-9.3V5.8z"/>', on ? 'data-on="1"' : ""),
  up: I('<path d="M6 14.5 12 8.5l6 6"/>'), down: I('<path d="M6 9.5l6 6 6-6"/>'), next: I('<path d="M9.5 6l6 6-6 6"/>'),
  prev: I('<path d="M18 6v12l-9-6zM6.5 6v12" fill="currentColor"/>'), skip: I('<path d="M6 6v12l9-6zM17.5 6v12" fill="currentColor"/>'), full: I('<path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/>'),
  close: I('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  talk: I('<path d="M12 5c4.7 0 8 2.8 8 6.5S16.7 18 12 18c-.9 0-1.7-.1-2.5-.3L5.500 19.5l.9-3.2C4.9 15.1 4 13.4 4 11.5 4 7.800 7.300 5 12 5z"/>'),
  out: I('<path d="M8 16 17 7M9.5 6.5H17.5V14.5"/>'),
  play: I('<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>'), pause: I('<path d="M8.5 6v12M15.5 6v12" stroke-width="3.6"/>'),
};

export const logo = (t, { on = night() ? "dark" : "light", w = 28 } = {}) => {
  const u = t.logo;
  if (!u) return html`<span class="logo none" style="--w:${w}px" aria-hidden="true">${(t.abbr || t.name || "").slice(0, 3)}</span>`;
  const main = on === "dark" ? darkLogo(u) : u;
  return html`<img class="logo" style="--w:${w}px" src="${small(main, w * 3)}" data-alt-src="${main === u ? "" : small(u, w * 3)}" data-abbr="${(t.abbr || t.name || "").slice(0, 3)}" alt="" loading="lazy" decoding="async">`;
};

/* ---- how a game describes its own state ---- */
const nearDay = (d) => { const r = relDay(sportsToday(new Date(d))); return /day$|^Tomorrow$/.test(r) ? r : `${r}, ${monthDay(d)}`; };
export const startLabel = (g) => (g.tbd ? "Time TBD" : clockTime(g.date));
export function statusOf(g, day) {
  if (g.state === "pre") {
    const d = ymd(new Date(g.date));
    const away = day && d !== day && sportsToday(new Date(g.date)) !== day;
    return { main: startLabel(g), sub: away || !day ? (day ? weekday(g.date) : nearDay(g.date)) : "" };
  }
  if (g.state === "in") {
    if (g.off) return { main: g.off, sub: "" };
    const m = g.detail.match(/^(.+?) - (.+)$/);
    return { main: m ? `${m[2]} ${m[1]}` : g.detail, sub: "" }; // "3rd 7:41"
  }
  return { main: g.off || g.detail || "Final", sub: "" };
}

// Soccer and cricket list the home side first; North American sports list it second.
export const ordered = (g) => (g.sport === "soccer" || g.sport === "cricket" ? [g.home, g.away] : [g.away, g.home]);
export const washOf = (g) => washes(...ordered(g));

const situation = (g) => {
  const s = g.sit; if (!s) return "";
  if (g.sport === "football") return s.down.replace(" at ", ", ");
  if (g.sport === "baseball") return `${s.outs ?? 0} out${s.balls != null ? `, ${s.balls}-${s.strikes ?? 0}` : ""}`;
  return "";
};

/* ---- a small piece of the field for the scores page ---- */
const LONG = { football: [4, 900], basketball: [4, 720], hockey: [3, 1200], soccer: [2, 45] };
export function mini(g) {
  const s = g.sit, [a, b] = ordered(g), [wa, wb] = washOf(g);
  if (g.sport === "football" && s?.yard != null) {
    const x = (y) => 9 + (100 - y) * 0.82, home = s.poss === g.home.id, gain = s.yard + (home ? 1 : -1) * s.toGo;
    return html`<svg class="mini f" viewBox="0 0 100 9" preserveAspectRatio="none" aria-hidden="true"><rect class="m-bg" x="9" width="82" height="9"/><rect width="8" height="9" rx="1.5" fill="${wa}"/><rect x="92" width="8" height="9" rx="1.5" fill="${wb}"/><path class="m-l" d="M29.5 0V9M50 0V9M70.5 0V9"/>${s.toGo && gain > 0 && gain < 100 ? html`<path class="m-g" d="M${x(gain)} 0V9"/>` : ""}<path class="m-b" d="M${x(s.yard)} 0V9"/></svg>`;
  }
  if (g.sport === "baseball" && s) return html`<svg class="mini d" viewBox="0 0 34 20" aria-hidden="true">${[[26, 13], [17, 5], [8, 13]].map(([x, y], i) => html`<rect class="${s.on[i] ? "on" : ""}" x="${x - 3.6}" y="${y - 3.6}" width="7.2" height="7.2" rx="1" transform="rotate(45 ${x} ${y})"/>`)}</svg>`;
  const l = LONG[g.sport]; if (!l || !g.period) return "";
  const n = g.lg === "cbb" ? 2 : l[0], len = g.lg === "cbb" ? 1200 : g.lg === "wnba" ? 600 : l[1], p = String(g.clock).split(":").map(Number), c = p.length > 1 ? p[0] * 60 + p[1] : parseFloat(g.clock) || 0;
  const done = g.sport === "soccer" ? Math.min(1, Math.max(0, parseInt(g.clock, 10) - (g.period - 1) * 45) / 45) : 1 - Math.min(1, c / len);
  return html`<span class="mini p" aria-hidden="true">${Array.from({ length: n }, (_, i) => html`<i style="--f:${i + 1 < g.period ? 100 : i + 1 === g.period ? Math.round(done * 100) : 0}%"></i>`)}</span>`;
}

const crest = (g, t, w, on) => html`<span class="crest">${logo(t, { w, on })}<span class="nm">${t.rank ? html`<span class="rank">${t.rank}</span>` : ""}${t.name}</span></span>`;
const label = (g, st) => { const [a, b] = ordered(g), show = g.state !== "pre" && !g.off && !isHidden(g); return `${a.full}${show ? ` ${a.score}` : ""}, ${b.full}${show ? ` ${b.score}` : ""}, ${st.main} ${st.sub}`; };

// Where it's on. Tapping opens that service; the rest of the score opens the game.
export function watchBar(g, tv = g.tv) {
  const s = bestStation(g, prefs.tv === "own", tv); if (!s) return "";
  const text = html`<span><span class="w-via">${!s.url ? "On" : s.via ? "Watch" : "Watch on"}</span> <b>${s.name}</b>${s.via ? html` <span class="w-via">on ${s.via}</span>` : ""}</span>`;
  return s.url ? html`<a class="watch" data-key="watch" href="${s.url}" target="_blank" rel="noopener noreferrer" aria-label="${s.via ? `Watch ${s.name} on ${s.via}` : `Watch on ${s.name}`}">${icon.play}${text}${icon.out}</a>`
    : html`<span class="watch flat" data-key="watch">${icon.tv}${text}</span>`;
}

// Once it's over: where it was shown, for the replay, beside Reddit's thread about it.
export function afterBar(g) {
  const s = bestStation(g, prefs.tv === "own"), t = threadFor(g); if (!t) return "";
  return html`<span class="tags" data-key="tags">${s?.url ? html`<a class="watch" data-key="watch" href="${s.url}" target="_blank" rel="noopener noreferrer" aria-label="Open ${s.via || s.name}, where this was shown">${icon.play}<span><b>${s.name.replace("NBA League", "League")}</b></span></a>` : ""}<a class="watch talk" data-key="talk" href="${t.url}" target="_blank" rel="noopener noreferrer" aria-label="${t.sure ? `${t.text} on Reddit` : "Search Reddit for the thread"}">${icon.talk}<span><b>${t.text}</b></span></a></span>`;
}
export const topBlock = (g) => (g.off ? "" : g.state === "post" ? afterBar(g) : watchBar(g));

// Spread and money line under each team, total in the middle.
export function oddsRow(g) {
  const l = prefs.showLine && !g.off && !isHidden(g) ? lineFor(g) : null; if (!l) return "";
  const at = [g.away, g.home].map((t) => ordered(g).indexOf(t)), [a, b] = at[0] === 0 ? [l.away, l.home] : [l.home, l.away], live = g.state === "in";
  const one = (x) => html`<span class="od">${x.sp ? html`<b>${x.sp}</b>` : ""}${x.ml ? html`<span>${x.ml}</span>` : ""}</span>`;
  const say = ordered(g).map((t, i) => `${t.name} ${[[a, b][i].sp, [a, b][i].ml].filter(Boolean).join(", ")}`).join("; ");
  return html`<span class="odds" data-key="odds" role="note" aria-label="${live ? "Live odds" : "Odds"}: ${say}${l.total ? `; total ${l.total}` : ""}">${one(a)}<span class="od-mid">${live ? "Live odds" : "Odds"}${l.total ? html`<b>O/U ${l.total}</b>` : ""}${l.draw ? html`<span>Draw ${l.draw}</span>` : ""}</span>${one(b)}</span>`;
}
// Tells onscreen.js what this score could still use.
export const asks = (g) => (g.off ? "" : g.state === "in" && prefs.showLine && !isHidden(g) ? ask("odds", g) : g.state === "post" && byKey[g.lg].sub ? ask("thread", g) : "");

// One game. `card` is the version painted in both teams' colours, for games that matter now.
export function gameRow(g, { day = "", league = false, href, card = false, dark = card } = {}) {
  const hidden = isHidden(g), st = statusOf(g, day), live = g.state === "in", scored = g.state !== "pre" && !g.off, [a, b] = ordered(g);
  const long = [a, b].some((t) => t.score.length > 3), on = dark ? "dark" : undefined, w = card ? 50 : 40;
  const num = (t, o) => (scored ? html`<span class="sc-n ${hidden ? "off" : g.state === "post" && !t.win && o.win ? "lost" : ""}" data-flip>${hidden ? "–" : t.score}</span>` : html`<span class="rec">${t.record}</span>`);
  const ball = (t) => (live && !hidden && g.sit?.poss === t.id ? html`<i class="poss" title="Has the ball"></i>` : "");
  const sit = live && !hidden ? situation(g) : "";
  const last = card && live && !hidden ? g.sit?.last || g.note : "";
  const tag = league ? byKey[g.lg].label : "";
  const [wa, wb] = card ? washOf(g) : [];
  return html`
    <div class="g ${live ? "live" : g.state} ${card ? "card-g" : ""} ${long ? "long" : ""}" ${card ? raw('data-look="night"') : ""} style="${card ? `--wa:${wa};--wb:${wb}` : ""}" data-key="${g.lg}-${g.id}" data-ask="${asks(g)}">
      <a class="g-go" data-key="go" href="${href || `#~game/${g.lg}/${g.id}`}" aria-label="${label(g, st)}"></a>${topBlock(g)}
      ${crest(g, a, w, on)}<span class="side">${num(a, b)}${ball(a)}</span>
      <span class="mid">
        ${tag ? html`<span class="tag">${tag}</span>` : ""}
        <span class="when">${live && !g.off ? html`<span class="pulse"></span>` : ""}${st.main}</span>
        ${sit || st.sub ? html`<span class="sub">${[st.sub, sit].filter(Boolean).join(", ")}</span>` : ""}
        ${live && !hidden ? mini(g) : ""}
        ${g.tight && !hidden ? html`<span class="tight">Close one</span>` : ""}
      </span>
      <span class="side">${ball(b)}${num(b, a)}</span>${crest(g, b, w, on)}
      ${oddsRow(g)}${last ? html`<span class="g-line">${last}</span>` : !live && g.note && !(hidden && g.sport === "cricket") ? html`<span class="g-line">${g.note}</span>` : ""}
    </div>`;
}

export function fieldRow(f, { day = "", rows = 5, league = false } = {}) {
  const s = f.sessions[f.main], racing = f.sport === "racing";
  const today = racing && day ? f.sessions.find((x) => sportsToday(new Date(x.date)) === day) || s : s;
  const top = today?.rows || [], mine = top.filter((r) => isFollowed(f.lg, r.id));
  const list = [...top.slice(0, rows), ...mine.filter((m) => top.indexOf(m) >= rows)];
  const hidden = isHidden(f), live = today?.state === "in";
  return html`
    <div class="g field ${live ? "live" : ""}" data-key="${f.lg}-${f.id}">
      <a class="g-go" data-key="go" href="#~event/${f.lg}/${f.id}" aria-label="${f.name}"></a>${today && today.state !== "post" ? watchBar(f, today.tv) : ""}
      <span class="f-head"><span class="f-name">${f.name}${league ? html`<span class="tag">${byKey[f.lg].label}</span>` : ""}</span>
        <span class="when">${live ? html`<span class="pulse"></span>` : ""}${racing ? `${today?.name || ""}${today?.state === "pre" ? `, ${clockTime(today.date)}` : ""}` : today?.detail}</span></span>
      ${hidden ? html`<span class="g-line">Results hidden</span>` : today?.state === "pre" || !list.length ? html`<span class="g-line">${dates(f)}</span>`
        : html`<span class="f-rows">${list.map((r) => html`<span class="f-row ${isFollowed(f.lg, r.id) ? "is-mine" : ""}"><span class="pos">${r.pos}</span>${r.flag ? html`<img class="flag" src="${r.flag}" alt="" loading="lazy">` : ""}<span class="f-who">${r.name}</span>${r.thru ? html`<span class="soft">${r.thru === "F" ? "Done" : `Thru ${r.thru}`}</span>` : ""}${racing ? "" : html`<span class="f-sc" data-flip>${r.score}</span>`}</span>`)}</span>`}
    </div>`;
}
export const dates = (f) => { const a = monthDay(f.date), b = monthDay(f.end || f.date); return a === b ? a : `${a} to ${b}`; };

export const panel = (title, body, { key, note = "", href = "", act = "", cls = "" } = {}) => html`
  <section class="panel ${cls}" data-key="${key || title}">
    ${title ? html`<h2 class="p-head">${href ? html`<a href="${href}">${title}${icon.next}</a>` : act ? html`<button type="button" data-act="league" data-v="${act}">${title}${icon.next}</button>` : title}${note ? html`<span class="soft">${note}</span>` : ""}</h2>` : ""}
    <div class="rows">${body}</div>
  </section>`;

export const topBar = (title) => html`<header class="top" data-key="top"><h1>${title}</h1><div class="top-act"><a class="ib" href="#~settings" aria-label="Settings">${icon.gear}</a></div></header>`;

export const tabs = (items, current, action, name) => html`
  <div class="tabs" role="group" aria-label="${name}" data-key="tabs-${action}">${items.map(([v, text, extra]) => html`
    <button type="button" data-act="${action}" data-v="${v}" aria-pressed="${v === current ? "true" : "false"}" class="${extra || ""}">${text}</button>`)}</div>`;

export const empty = (title, text = "", action = "") => html`<div class="empty"><p class="empty-t">${title}</p>${text ? html`<p>${text}</p>` : ""}${action}</div>`;
export const loading = (n = 4) => html`<div class="loading" role="status" aria-label="Loading">${Array.from({ length: n }, () => html`<span></span>`)}</div>`;
export const failed = (what) => empty(`${what} didn't load`, "Check your connection, then try again.", html`<button type="button" class="btn" data-act="retry">Try again</button>`);
export const followBtn = (item) => { const on = isFollowed(item.lg, item.id); return html`<button type="button" class="btn follow ${on ? "is-on" : ""}" data-act="follow" data-item="${JSON.stringify(item)}" aria-pressed="${on ? "true" : "false"}">${icon.flag(on)}${on ? "Following" : "Follow"}</button>`; };
export const face = (id, lg, w = 48) => {
  if (byKey[lg].sport === "soccer" || byKey[lg].sport === "cricket") return "";
  const slug = { nfl: "nfl", cfb: "college-football", nba: "nba", wnba: "wnba", cbb: "mens-college-basketball", wcbb: "womens-college-basketball", nhl: "nhl", mlb: "mlb", f1: "rpm", pga: "golf", dpw: "golf" }[lg];
  return slug && id ? html`<img class="face" style="--w:${w}px" src="https://a.espncdn.com/combiner/i?img=/i/headshots/${slug}/players/full/${id}.png&w=${w * 3}&h=${w * 3}&scale=crop" alt="" loading="lazy">` : html`<span class="face none" style="--w:${w}px"></span>`;
};

/* ---- highlights on someone else's site: always a link, never a player ---- */
export function offsite(l) {
  if (!l) return "";
  const row = html`<span class="off-pic">${l.pic ? html`<img src="${l.pic}" alt="" loading="lazy">` : ""}${l.url ? icon.play : ""}</span><span><b>${l.title}</b><span class="soft">${l.by}</span></span>`;
  return html`<section class="panel" data-key="off"><h2>Official highlights</h2><div class="off">${l.url ? html`<a data-key="${l.url}" href="${l.url}" target="_blank" rel="noopener noreferrer">${row}${icon.out}</a>` : html`<div class="off-wait" data-key="wait" role="status">${row}</div>`}</div><p class="soft">Opens in YouTube, which may show its own ads.</p></section>`;
}
export const noTeams = (text) => empty("No teams yet", text, html`<a class="btn" href="#~search">Find a team</a>`);
