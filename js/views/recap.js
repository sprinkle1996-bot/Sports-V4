// The game recap: a short film put together when a game goes final. It opens on
// the matchup, runs the game's clips in the order they happened with the score
// between them, draws any score nobody filmed, and closes on the result.
// The clips play straight from ESPN and MLB; nothing is copied or saved.
import { html, dayLong } from "../util.js";
import { logo as anyLogo, ordered, washOf, icon } from "../parts.js";
import { fieldFor } from "./live.js";

const logo = (t, w) => anyLogo(t, { on: "dark", w });
const MIN = 60000, CARD = 1700, DRAWN = 4600;
const SCORES = /\b(TD|TDs|touchdown|end zone|field goal|goal|scor\w+|nets|tall(y|ies)|homers?|homered|home run|grand slam|dunks?|slams?|drains|drills|lay-?up|3-point\w*|three)\b/i;
const DENIED = /\b(saves?|robs|denie[sd]|rejection|blocks?|intercept\w*|fumbles?|stops?|stuffs?)\b/i;
const last = (l) => l[l.length - 1];
const time = (p) => Date.parse(p?.wallclock) || 0;
const bare = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""); // Díaz, Diaz
const names = (t) => [...bare(t).matchAll(/(?=\b([A-Z][\w'’.-]+) ([A-Z][\w'’-]+))/g)].map((x) => x[2].replace(/['’]s?$/, "")).filter((n) => n.length > 2);

// Which play does a clip show? ESPN posts clips a few minutes after the play,
// and names the player in the headline.
export function matchClips(clips, plays, scoring) {
  const timed = plays.filter(time), taken = new Map(), out = [];
  for (const c of [...clips].sort((a, b) => a.at - b.at)) {
    const who = names(c.title), near = (p) => time(p) && time(p) <= c.at && c.at - time(p) < 20 * MIN, hits = (p) => who.filter((n) => bare(p.text).includes(n)).length;
    const pick = (l) => l.map((p) => [hits(p), time(p), p]).filter((x) => x[0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).pop()?.[2];
    const open = scoring.filter((p) => near(p) && !taken.has(p.id)), named = pick(open);
    const goal = !DENIED.test(c.title) && (SCORES.test(c.title) || !!named);
    let play = goal ? named : null;
    if (goal && !play) { const again = pick(scoring.filter((p) => near(p) && taken.has(p.id))); if (again && c.at - taken.get(again.id) < 3 * MIN) continue; } // the same play twice
    if (play) taken.set(play.id, c.at); else if (!goal) play = pick(timed.filter((p) => near(p) && !p.scoringPlay));
    out.push({ c, play });
  }
  const sure = out.filter((x) => x.play?.scoringPlay), lags = (sure.length > 2 ? sure : out.filter((x) => x.play)).map((x) => x.c.at - time(x.play)).sort((a, b) => a - b), lag = lags[lags.length >> 1] || 5 * MIN;
  const end = Math.max(0, ...timed.map(time));
  for (const x of out) x.when = x.play ? time(x.play) : end && /\b(champions|walk-?offs?|final out)\b/i.test(x.c.title) ? Math.max(end, x.c.at - lag) : x.c.at - lag;
  // A score with no clip of its own, unless an unplaced clip probably shows it.
  const loose = out.filter((x) => !x.play);
  const missing = scoring.filter((p) => !taken.has(p.id) && !(time(p) && loose.some((x) => x.c.at - time(p) > 0 && x.c.at - time(p) < 16 * MIN)));
  return { shown: out, missing };
}

const ordinal = (n) => `${n}${["", "st", "nd", "rd"][n] || "th"}`;
function whenOf(g, p) {
  const n = p?.period?.number; if (!n) return "";
  if (g.sport === "baseball") return `${p.period.type || ""} ${ordinal(n)}`.trim();
  const reg = { football: 4, basketball: g.lg === "cbb" ? 2 : 4, hockey: 3, soccer: 2 }[g.sport] || 9;
  return [n > reg ? "Overtime" : `${ordinal(n)} ${{ hockey: "period", soccer: "half" }[g.sport] || (g.lg === "cbb" ? "half" : "quarter")}`, p.clock?.displayValue].filter(Boolean).join(", ");
}

// Too many runs to draw them all: keep the ones that changed who was ahead, then the biggest.
function biggest(list, max) {
  if (list.length <= max) return list;
  let lead = 0, prev = [0, 0];
  const rated = list.map((p, i) => { const d = Math.sign(p.awayScore - p.homeScore), runs = p.awayScore + p.homeScore - prev[0] - prev[1], swing = d !== lead ? 10 : 0; lead = d; prev = [p.awayScore, p.homeScore]; return { p, i, w: swing + runs }; });
  return rated.sort((a, b) => b.w - a.w || b.i - a.i).slice(0, max).sort((a, b) => a.i - b.i).map((x) => x.p);
}

// Baseball films nearly everything. Keep every score, then the best of the rest.
const MAX = 16, FINE = /\b(catch|grab|diving|leaping|robs|double play|escapes|strands|throws? out|strikes? out|fans|fantastic|outstanding|incredible|great)\b/i;
function best(shown) {
  if (shown.length <= MAX) return shown;
  const w = ({ c, play }) => (play?.scoringPlay ? 4 : /\b(walk-?off|champions?|wins?)\b/i.test(c.title) ? 3 : FINE.test(c.title) ? 2 : 1);
  const keep = new Set([...shown].sort((a, b) => w(b) - w(a)).slice(0, MAX));
  return shown.filter((x) => keep.has(x));
}

export function recapOf(m, vids) {
  const { g, d, plays } = m, field = fieldFor(m), chapters = [], byId = new Map(plays.map((p) => [String(p.id), p]));
  const at = (p) => (field?.ids ? field.ids.indexOf(String(p.id)) : -1);
  let scoring = g.sport === "football" ? (d.scoringPlays || []).map((p) => ({ ...byId.get(String(p.id)), ...p, scoringPlay: true })) : plays.filter((p) => p.scoringPlay).filter((p, i, l) => !i || p.awayScore !== l[i - 1].awayScore || p.homeScore !== l[i - 1].homeScore);
  const singles = vids.filter((v) => v.kind === "play"), reel = vids.find((v) => v.kind === "reel");
  const drawn = (p, i, extra = {}) => ({ kind: "drawn", i, from: field.from ? Math.max(field.from(i), i - 11) : i, when: whenOf(g, p), score: p && p.awayScore != null ? [p.awayScore, p.homeScore] : null, ms: DRAWN, ...extra });

  if (reel && singles.length < 4) chapters.push({ kind: "clip", c: reel, title: "The highlights", when: "", score: null });
  else {
    const draws = !["basketball", "cricket"].includes(g.sport), { shown, missing } = matchClips(singles, plays, scoring);
    const items = best(shown).map((x) => ({ when: x.when, ch: { kind: "clip", c: x.c, title: x.c.title, when: whenOf(g, x.play) } }));
    if (draws && g.sport !== "soccer") for (const p of biggest(missing, singles.length ? 6 : 10)) if (at(p) >= 0) items.push({ when: time(p), order: plays.indexOf(byId.get(String(p.id))), ch: drawn(p, at(p), g.sport === "football" ? { title: `${(p.scoringType?.displayName || "Score").toLowerCase().replace(/^./, (x) => x.toUpperCase())}, ${(String(p.team?.id) === g.home.id ? g.home : g.away).name}`, text: p.text } : {}) });
    // Without times (older games) the play order is all there is, and it's enough.
    items.sort((a, b) => (a.when && b.when ? a.when - b.when : (a.order ?? 0) - (b.order ?? 0)));
    for (const x of items) {
      if (x.ch.kind === "clip") { const before = scoring.filter((p) => time(p) && time(p) < x.when - 1000); x.ch.score = x.when && scoring.some(time) ? (before.length ? [last(before).awayScore, last(before).homeScore] : [0, 0]) : null; }
      chapters.push(x.ch);
    }
    if (g.sport === "soccer" && field) for (const i of field.goals) chapters.push({ kind: "drawn", i, from: i, when: "", score: null, ms: DRAWN });
    if (g.sport === "basketball" && field && !chapters.length) for (const n of new Set(field.periods)) { const i = field.periods.lastIndexOf(n), end = last(plays.filter((p) => p.period?.number === n)); chapters.push(drawn(end, i, { title: `End of the ${whenOf(g, { period: { number: n } }).toLowerCase()}`, text: "Every shot so far", when: "" })); }
    if (g.sport === "cricket" && field) for (const [k, t] of field.options) chapters.push({ kind: "drawn", i: null, inn: k, from: 0, title: t, when: "", score: null, ms: DRAWN });
  }
  if (!chapters.length) return null;
  const list = [{ kind: "open", ms: 2800 }, ...chapters, { kind: "close", ms: 6000 }];
  for (const c of list) c.ms ||= CARD;
  return { m, field, list, total: Math.round(list.reduce((a, c) => a + c.ms + (c.c?.len || 0) * 1000, 0) / 1000), clips: chapters.filter((c) => c.kind === "clip").length };
}

/* ---- the pictures between clips ---- */
const pair = (g, s) => { const [a, b] = ordered(g), v = (t) => (t === g.away ? s[0] : s[1]); return html`<div class="rc-score">${logo(a, 34)}<b class="num">${v(a)}</b><b class="num">${v(b)}</b>${logo(b, 34)}</div>`; };
function stars({ g, d }) {
  return ordered(g).map((t) => { const x = (d.leaders || []).find((l) => String(l.team?.id) === t.id)?.leaders?.find((l) => l.leaders?.[0]?.athlete), l = x?.leaders?.[0]; return l ? html`<span><b>${l.athlete.shortName || l.athlete.displayName}</b> ${l.displayValue}${/^\d+$/.test(l.displayValue) ? ` ${(x.displayName || x.name).toLowerCase().replace(/^(?=goals|assists|points|rebounds)(.*)s$/, l.displayValue === "1" ? "$1" : "$&")}` : ""}</span>` : ""; });
}
function card(film, c, step) {
  const { g } = film.m, [a, b] = ordered(g);
  if (c.kind === "open") return html`<div class="rc-open"><div class="rc-vs">${logo(a, 84)}<span>${g.neutral || a === g.home ? "v" : "at"}</span>${logo(b, 84)}</div><b>${a.name} ${g.neutral || a === g.home ? "v" : "at"} ${b.name}</b><span class="soft">${g.note && g.sport !== "cricket" ? g.note : dayLong(g.date)}</span></div>`;
  if (c.kind === "close") return html`<div class="rc-open"><span class="soft">${g.off || g.detail || "Final"}</span><div class="rc-vs big">${logo(a, 60)}<b class="num ${!a.win && b.win ? "lost" : ""}">${a.score}</b><b class="num ${!b.win && a.win ? "lost" : ""}">${b.score}</b>${logo(b, 60)}</div>${g.sport === "cricket" ? html`<span>${g.note}</span>` : html`<div class="rc-stars">${stars(film.m)}</div>`}</div>`;
  if (c.kind === "clip") return html`<div class="rc-open">${c.score ? pair(g, c.score) : ""}<b>${c.title}</b><span class="soft">${c.when}</span></div>`;
  const f = film.field.at(c.i === null ? null : step, { inn: c.inn }); if (!f) return "";
  return html`<div class="rc-drawn ${g.sport}"><p><b>${c.title || f.title}</b><span class="soft">${c.when || f.when}</span></p><div class="stage">${f.art}</div><p class="rc-x"><span>${c.text || f.text || ""}</span>${f.tally ? html`<b class="num">${f.tally.join("-")}</b>` : c.score ? html`<b class="num">${(a === g.home ? [...c.score].reverse() : c.score).join("-")}</b>` : ""}</p></div>`;
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/* ---- the player ---- */
export function player(update) {
  let film = null, tag = "", i = -1, phase = "idle", playing = false, spent = 0, step = 0, tick = 0, prev = 0, unlocked = false, frac = 0, stuck = 0, asked = false;
  const $ = (s) => document.querySelector(`#pane [data-recap] ${s}`), video = () => $("video");
  const cur = () => film?.list[i];
  const mark = (f) => { frac = Math.min(100, f * 100); $(".rc-segs i.now")?.style.setProperty("--f", `${frac}%`); };
  const halt = () => { clearInterval(tick); tick = 0; };
  const run = () => { halt(); prev = performance.now(); tick = setInterval(beat, 80); };

  function go(n) {
    const v = video(); if (!film || !v) return;
    if (n >= film.list.length) { i = film.list.length - 1; phase = "done"; playing = false; halt(); return update(); }
    i = Math.max(0, n); phase = "card"; spent = 0; stuck = 0; frac = 0; asked = false; step = cur().from ?? 0;
    v.pause();
    // Load the next clip while its title is up, so the film doesn't stop to buffer.
    const next = cur().c || (unlocked ? null : film.list.find((c) => c.c)?.c);
    if (next && v.getAttribute("src") !== next.src) { v.preload = "auto"; v.src = next.src; v.load(); } else if (next) v.currentTime = 0;
    // Phones only let a video start with sound from a tap, so the first tap starts it and holds it.
    if (!unlocked && next) { unlocked = true; v.play().then(() => { if (phase === "card") v.pause(); }).catch(() => {}); }
    update();
  }
  const start = (v) => v.play().catch((e) => { if (e.name === "NotAllowedError") { playing = asked = false; halt(); update(); } });
  function beat() {
    const now = performance.now(), dt = Math.min(400, now - prev), c = cur(), v = video(); prev = now;
    if (!playing || !c || !v) return;
    if (phase === "card") {
      spent += dt;
      if (c.kind === "drawn" && c.i !== null && c.i > c.from) { const s = Math.min(c.i, c.from + Math.floor((spent / (c.ms * 0.62)) * (c.i - c.from + 1))); if (s !== step) { step = s; update(); } }
      mark(c.kind === "clip" ? 0 : spent / c.ms);
      if (spent < c.ms) return;
      if (c.kind !== "clip") return go(i + 1);
      // iPhones fetch nothing until asked to play, so ask, and keep the title up until there's a picture.
      if (!asked) { asked = true; start(v); }
      if (v.readyState >= 3 && !v.paused) { phase = "clip"; update(); } else if (spent > c.ms + 14000) go(i + 1);
    } else if (phase === "clip") {
      mark(v.duration ? v.currentTime / v.duration : 0);
      stuck = v.readyState < 3 ? stuck + dt : 0; if (stuck > 15000) go(i + 1);
    }
  }
  // Video events don't bubble, so they're caught on the way down.
  const on = (e) => {
    if (e.target !== video() || !film) return;
    if (e.type === "ended" && phase === "clip") go(i + 1);
    else if (e.type === "error" && cur()?.c && e.target.getAttribute("src") === cur().c.src) go(i + 1);
    else if (e.type === "pause" && phase === "clip" && playing && !e.target.ended && e.target.currentTime > 0) { playing = false; update(); }
    else if (e.type === "play" && phase === "clip" && !playing) { playing = true; run(); update(); }
  };
  const EVENTS = ["ended", "error", "pause", "play"];
  let bound = false;
  const bind = () => { if (!bound) { bound = true; EVENTS.forEach((t) => document.addEventListener(t, on, true)); } };
  function toggle() {
    bind();
    if (phase === "idle" || phase === "done") { playing = true; run(); return go(0); }
    playing = !playing;
    if (playing) { run(); if (phase === "clip" || (cur()?.c && spent >= cur().ms)) { asked = true; start(video()); } } else { halt(); asked = false; video()?.pause(); }
    update();
  }
  return {
    // Rebuild when more clips have arrived, but never under someone watching.
    load(make, t) { if (t !== tag && (phase === "idle" || phase === "done")) { tag = t; film = make(); i = -1; phase = "idle"; } return film; },
    stop() { halt(); playing = false; phase = "idle"; i = -1; unlocked = false; video()?.pause(); if (bound) { bound = false; EVENTS.forEach((t) => document.removeEventListener(t, on, true)); } },
    act(name, v) {
      if (name === "rc-play") toggle();
      else if (name === "rc-go" || name === "rc-step") { bind(); const n = name === "rc-go" ? +v : (phase === "idle" ? 0 : i + +v); playing = true; run(); go(n); }
      else if (name === "rc-full") { const s = document.querySelector("#pane [data-recap]"), vid = video(); if (document.fullscreenElement) document.exitFullscreen(); else if (s?.requestFullscreen) s.requestFullscreen().catch(() => {}); else if (phase === "clip") vid?.webkitEnterFullscreen?.(); }
      else return false;
      return true;
    },
    render() {
      const [wa, wb] = washOf(film.m.g), c = cur() || film.list[0], n = film.list.length, live = phase !== "idle";
      const label = phase === "idle" || phase === "done" ? `${film.clips ? `${film.clips} clip${film.clips === 1 ? "" : "s"}, ` : ""}${mmss(film.total)}` : c.title ? c.title : c.kind === "open" ? "The matchup" : c.kind === "close" ? "Final" : film.field.at(c.i, { inn: c.inn })?.title || "";
      return html`<section class="panel recapbox" data-key="recapbox"><div class="rc-stage ${phase === "clip" ? "on-clip" : ""} ${playing ? "" : phase === "idle" ? "idle" : "held"}" data-recap style="--wa:${wa};--wb:${wb}">
          <video data-key="rcv" playsinline preload="none"></video>
          <div class="rc-card" data-key="card-${live ? i : "x"}">${phase === "clip" ? "" : card(film, c, step)}</div>
          <button type="button" class="rc-tap" data-act="rc-play" aria-label="${playing ? "Pause the recap" : "Play the recap"}">${playing ? "" : html`<span class="round">${icon.play}</span>`}</button>
          <div class="rc-segs" aria-hidden="true">${film.list.map((_, k) => html`<i class="${live && k === i ? "now" : ""}" style="${k < i || phase === "done" ? "--f:100%" : k === i ? `--f:${frac}%` : "--f:0%"}"></i>`)}</div>
        </div>
        <div class="rc-bar"><span><b>Game recap</b><span class="soft">${label}</span></span>
          <button type="button" class="ib" data-act="rc-step" data-v="-1" aria-label="Back one part" ${live && i > 0 ? "" : "disabled"}>${icon.prev}</button><button type="button" class="ib" data-act="rc-step" data-v="1" aria-label="Skip to the next part" ${live && i < n - 1 ? "" : "disabled"}>${icon.skip}</button><button type="button" class="ib" data-act="rc-full" aria-label="Full screen" ${phase === "clip" || document.fullscreenEnabled ? "" : "disabled"}>${icon.full}</button></div></section>`;
    },
  };
}
