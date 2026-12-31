// Pieces of the interface used by more than one view.
import { html, raw, clockTime, sportsToday, ymd, relDay, monthDay, weekday, teamInk } from "./util.js";
import { small, darkLogo } from "./api.js";
import { byKey } from "./leagues.js";
import { isFollowed, isHidden } from "./store.js";

export const night = () => document.documentElement.dataset.look === "night";
export const SURFACE = { board: "1d4b39", day: "f8faf7", night: "143527" };
export const ink = (t, on = night() ? "night" : "day") => teamInk(t.color, t.alt, SURFACE[on]);

const I = (d, extra = "") => raw(`<svg class="i" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${d}</svg>`);
export const icon = {
  board: I('<path d="M3 5h18v14H3zM3 12h18M14 5v14"/>'),
  tables: I('<path d="M4 6h16M4 12h16M4 18h16M9 3.5v17"/>'),
  news: I('<path d="M4 4h13v16H6a2 2 0 0 1-2-2zM17 9h3v9a2 2 0 0 1-2 2h-1M7.5 8h6M7.5 12h6M7.5 16h4"/>'),
  teams: I('<path d="M6 21V3.5M6 4.5h12.5l-3 4.2 3 4.3H6"/>'),
  search: I('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>'),
  gear: I('<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.4"/><circle cx="8.5" cy="17" r="2.4"/>'),
  back: I('<path d="M15 4.5 7.5 12l7.5 7.5"/>'),
  cal: I('<path d="M4 6h16v14H4zM4 10.5h16M8.5 3v4M15.5 3v4"/>'),
  flag: (on) => I('<path d="M6 21V3.5M6 4.5h12.5l-3 4.2 3 4.3H6"/>', on ? 'data-on="1"' : ""),
  up: I('<path d="M6 14.5 12 8.5l6 6"/>'), down: I('<path d="M6 9.5l6 6 6-6"/>'),
};

export const logo = (t, { on = night() ? "dark" : "light", w = 28 } = {}) => {
  const u = t.logo;
  if (!u) return html`<span class="logo none" style="--w:${w}px" aria-hidden="true">${(t.abbr || t.name || "").slice(0, 3)}</span>`;
  const main = on === "dark" ? darkLogo(u) : u;
  return html`<img class="logo" style="--w:${w}px" src="${small(main, w * 3)}" data-alt-src="${main === u ? "" : small(u, w * 3)}" data-abbr="${(t.abbr || t.name || "").slice(0, 3)}" alt="" loading="lazy" decoding="async">`;
};

export const plate = (v, cls = "") => html`<span class="plate ${cls}" data-flip>${v}</span>`;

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
    return m ? { main: m[1], sub: m[2] } : { main: g.detail, sub: "" };
  }
  return { main: g.off || g.detail || "Final", sub: "" };
}

// Soccer lists the home side first; North American sports list it second.
export const ordered = (g) => (g.sport === "soccer" ? [g.home, g.away] : [g.away, g.home]);

const liveLine = (g) => {
  const s = g.sit; if (!s) return "";
  if (g.sport === "football") return s.down || s.last;
  if (g.sport === "baseball") {
    const on = s.on.map((b, i) => (b ? ["first", "second", "third"][i] : "")).filter(Boolean);
    const bases = on.length === 3 ? "Bases loaded" : on.length ? `Runner${on.length > 1 ? "s" : ""} on ${on.join(" and ")}` : "Bases empty";
    return `${bases}, ${s.outs ?? 0} out`;
  }
  return s.last;
};

export function gameRow(g, { day = "", league = false, href } = {}) {
  const hidden = isHidden(g);
  const st = statusOf(g, day);
  const live = g.state === "in";
  const scored = g.state !== "pre" && !g.off;
  const [a, b] = ordered(g);
  const team = (t) => html`
    <span class="t ${g.state === "post" && !hidden && !t.win && (a.win || b.win) ? "lost" : ""}">
      ${logo(t)}
      <span class="t-name">${t.rank ? html`<span class="rank">${t.rank}</span>` : ""}${t.name}</span>
      ${live && g.sit?.poss && g.sit.poss === t.id && !hidden ? html`<span class="poss" title="Has the ball"></span>` : ""}
      ${isFollowed(g.lg, t.id) ? html`<span class="mine" title="Your team"></span>` : ""}
      <span class="t-rec">${t.record}</span>
    </span>`;
  const line = hidden ? "" : live ? liveLine(g) : g.state === "pre" ? g.note : g.note;
  const label = `${a.full}${hidden || !scored ? "" : ` ${a.score}`}, ${b.full}${hidden || !scored ? "" : ` ${b.score}`}, ${st.main} ${st.sub}`;
  return html`
    <a class="g ${live ? "live" : ""}" data-key="${g.lg}-${g.id}" href="${href || `#~game/${g.lg}/${g.id}`}" aria-label="${label}">
      <span class="g-teams">${team(a)}${team(b)}</span>
      ${scored ? html`<span class="g-plates">${plate(hidden ? "" : a.score, live ? "on" : a.win || !b.win ? "win" : "")}${plate(hidden ? "" : b.score, live ? "on" : b.win || !a.win ? "win" : "")}</span>` : ""}
      <span class="g-status">
        <span class="g-main">${live ? html`<span class="lamp"></span>` : ""}${st.main}</span>
        ${st.sub ? html`<span class="g-sub">${st.sub}</span>` : ""}
        ${g.state !== "post" && g.tv.length ? html`<span class="g-sub">${g.tv[0]}</span>` : ""}
        ${g.tight && !hidden ? html`<span class="tight">Close one</span>` : ""}
        ${league ? html`<span class="g-sub">${byKey[g.lg].label}</span>` : ""}
      </span>
      ${line ? html`<span class="g-line">${line}</span>` : ""}
    </a>`;
}

export function fieldRow(f, { day = "", rows = 5 } = {}) {
  const s = f.sessions[f.main];
  const racing = f.sport === "racing";
  const today = racing && day ? f.sessions.find((x) => sportsToday(new Date(x.date)) === day) || s : s;
  const top = today?.rows || [];
  const mine = top.filter((r) => isFollowed(f.lg, r.id));
  const list = [...top.slice(0, rows), ...mine.filter((m) => top.indexOf(m) >= rows)];
  const hidden = isHidden(f);
  const live = today?.state === "in";
  return html`
    <a class="g field ${live ? "live" : ""}" data-key="${f.lg}-${f.id}" href="#~event/${f.lg}/${f.id}">
      <span class="f-head"><span class="f-name">${f.name}</span>
        <span class="g-main">${live ? html`<span class="lamp"></span>` : ""}${racing ? `${today?.name || ""}${today?.state === "pre" ? `, ${clockTime(today.date)}` : ""}` : today?.detail}</span></span>
      ${hidden ? html`<span class="g-line">Results hidden</span>` : today?.state === "pre" || !list.length ? html`<span class="g-line">${dates(f)}</span>`
        : html`<span class="f-rows">${list.map((r) => html`<span class="f-row ${isFollowed(f.lg, r.id) ? "is-mine" : ""}"><span class="f-pos">${r.pos}</span><span class="f-who">${r.name}</span>${r.thru ? html`<span class="f-thru">${r.thru === "F" ? "Done" : `Thru ${r.thru}`}</span>` : ""}${racing ? "" : plate(r.score, live ? "on" : r.pos === "1" ? "win" : "")}</span>`)}</span>`}
    </a>`;
}
export const dates = (f) => { const a = monthDay(f.date), b = monthDay(f.end || f.date); return a === b ? a : `${a} to ${b}`; };

export const panel = (title, body, { key, note = "", href = "" } = {}) => html`
  <section class="panel" data-key="${key || title}">
    <h2 class="strip">${href ? html`<a href="${href}">${title}</a>` : title}${note ? html`<span class="strip-note">${note}</span>` : ""}</h2>
    <div class="rows">${body}</div>
  </section>`;

export const tabs = (items, current, action, label) => html`
  <div class="tabs" role="group" aria-label="${label}" data-key="tabs-${action}">${items.map(([v, text, extra]) => html`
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
