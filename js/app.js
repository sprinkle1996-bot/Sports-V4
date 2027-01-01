// Routing, refresh timing and input. Views live in js/views.
import { patch, html, deep } from "./util.js";
import { prefs, onPrefs, toggleFollow } from "./store.js";
import { icon } from "./parts.js";
import { boardView, pickBoard } from "./views/board.js";
import { tablesView } from "./views/tables.js";
import { newsView, reader } from "./views/news.js";
import { teamPage, playerPage, eventPage, searchPage, settingsPage } from "./views/teams.js";
import { game } from "./views/game.js";
import { sweep } from "./onscreen.js";
import { sel, elsewhere, setupLeagueBar, justDropped } from "./leaguebar.js";

const BASE = { board: boardView, tables: tablesView, news: newsView };
const DETAIL = { game, team: teamPage, player: playerPage, event: eventPage, story: reader, search: searchPage, settings: settingsPage };
const $ = (s) => document.querySelector(s);
const main = $("#main"), pane = $("#pane"), paneBody = $("#pane-body"), nav = $("#nav");

/* ---- look ---- */
const dark = matchMedia("(prefers-color-scheme: dark)");
function look() {
  const night = prefs.theme === "night" || (prefs.theme === "auto" && dark.matches);
  document.documentElement.dataset.look = night ? "night" : "day";
}
look();
dark.addEventListener("change", () => { look(); drawAll(); });

// The app wears the colours of what's on screen: the league you picked, or
// your first team when you're looking at everything.
const HOUSE = "#0f4a5e";
function tint() {
  const lg = BASE[base].tint?.(), team = prefs.follows.find((f) => f.color);
  const c = lg ? `#${lg}` : team ? deep(team.color) : HOUSE;
  document.documentElement.style.setProperty("--tint", c);
  const [a, b] = detail?.wash || [c, c];
  pane.style.setProperty("--wa", a); pane.style.setProperty("--wb", b);
  if (detail?.look) pane.dataset.look = detail.look; else delete pane.dataset.look;
}

/* ---- the side column ----
   iPhone Duo keeps its clock and camera in a column down one side, closed or
   open on its side. Only one edge is reserved, which is how to tell it from an
   ordinary phone lying down. The tabs then move into that column. */
const edge = document.body.appendChild(Object.assign(document.createElement("div"), { ariaHidden: "true" }));
edge.style.cssText = "position:fixed;top:0;left:0;height:0;width:0;box-sizing:content-box;visibility:hidden;pointer-events:none;padding:0 env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px)";
function rail() {
  const s = getComputedStyle(edge), r = parseFloat(s.paddingRight) || 0, l = parseFloat(s.paddingLeft) || 0, el = document.documentElement;
  if (Math.abs(r - l) >= 50) { el.dataset.rail = r > l ? "right" : "left"; el.style.setProperty("--rail", `${Math.max(r, l)}px`); } else delete el.dataset.rail;
}
rail();
new ResizeObserver(rail).observe(edge, { box: "border-box" });

/* ---- drawing ---- */
let base = "board", detail = null, trail = [], scrolls = new Map();
let mainQueued = false;
function drawMain() {
  if (mainQueued || sel.dragging) return; mainQueued = true;
  requestAnimationFrame(() => { mainQueued = false; if (sel.dragging) return; patch(main, BASE[base].render()); centre(); tint(); sweep(drawAll); });
}
function drawPane() {
  if (!detail) return;
  patch(paneBody, detail.render()); tint();
  $("#pane-title").textContent = detail.title;
  patch($("#pane-score"), detail.bar?.() || "");
  for (const b of paneBody.querySelectorAll('.tabs [aria-pressed="true"]')) { const s = b.parentElement, x = b.offsetLeft - s.offsetLeft; if (x + b.offsetWidth > s.scrollLeft + s.clientWidth || x < s.scrollLeft) s.scrollLeft = x - 20; }
}
const drawAll = () => { drawMain(); drawPane(); };
addEventListener("scroll", () => sweep(drawAll), { passive: true, capture: true });
onPrefs(() => { look(); drawAll(); });

// Keep the chosen day and league in the middle of their strips.
let centred = "";
function centre() {
  const key = [base, main.querySelector("[data-center]")?.dataset.center, main.querySelector("[data-on].leagues")?.dataset.on].join("|");
  if (key === centred) return; centred = key;
  for (const b of main.querySelectorAll('.days [aria-pressed="true"], .leagues [aria-pressed="true"]')) {
    const s = b.parentElement, x = b.offsetLeft - s.offsetLeft;
    s.scrollLeft = s.matches(".leagues") && x + b.offsetWidth < s.clientWidth * .8 ? 0 : x - (s.clientWidth - b.offsetWidth) / 2;
  }
}

addEventListener("resize", () => { rail(); centred = ""; centre(); });
// Opening a game beside the list narrows it without a window resize.
let wide = 0;
new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w !== wide) { wide = w; centred = ""; centre(); } }).observe(main);

/* ---- loading and refreshing ---- */
let baseAt = 0, detailAt = 0, baseBusy = false, detailBusy = false;
async function loadBase(force = false) {
  if (baseBusy && !force) return;
  baseBusy = true; const v = BASE[base];
  try { await v.load(force, () => { if (BASE[base] === v) drawMain(); }); } finally { baseBusy = false; baseAt = Date.now(); if (BASE[base] === v) drawMain(); }
}
async function loadDetail(force = false) {
  const v = detail; if (!v || (detailBusy && !force)) return;
  detailBusy = true;
  try { await v.load(force); } finally { detailBusy = false; detailAt = Date.now(); if (detail === v) drawPane(); }
}
setInterval(() => {
  if (document.hidden) return;
  sweep(drawAll);
  if (Date.now() - baseAt >= BASE[base].every()) loadBase();
  const e = detail?.every(); if (e && Date.now() - detailAt >= e) loadDetail();
}, 1000);
const wake = () => { if (!document.hidden && Date.now() - Math.max(baseAt, 0) > 4000) { loadBase(); loadDetail(); } };
document.addEventListener("visibilitychange", wake);
addEventListener("online", wake);

/* ---- routes ----  #/tables/nfl is a page, #~game/nfl/123 opens beside it */
function route() {
  const h = location.hash.slice(1);
  if (trail.length > 1 && trail[trail.length - 2] === h) trail.pop(); else if (trail[trail.length - 1] !== h) trail.push(h);
  if (h.startsWith("~")) {
    const [name, ...parts] = h.slice(1).split("/");
    if (!DETAIL[name]) return void location.replace("#/board");
    if (detail?.hash === h) return;
    if (detail) { scrolls.set(detail.hash, pane.scrollTop); detail.close?.(); }
    const v = DETAIL[name](name === "story" ? parts : parts.map(decodeURIComponent), { update: () => { if (detail === v) drawPane(); } });
    v.hash = h; detail = v; detailBusy = false;
    paneBody.replaceChildren();
    document.documentElement.classList.add("has-pane"); pane.hidden = false; pane.classList.remove("rolled");
    drawPane(); pane.scrollTop = 0;
    if (v.focus) paneBody.querySelector(v.focus)?.focus(); else pane.focus({ preventScroll: true });
    loadDetail().then(() => { if (detail === v && scrolls.has(h)) { pane.scrollTop = scrolls.get(h); scrolls.delete(h); } });
    if (!main.childElementCount) { drawNav(); drawMain(); loadBase(); }
    return;
  }
  if (detail) { detail.close?.(); detail = null; pane.hidden = true; document.documentElement.classList.remove("has-pane"); paneBody.replaceChildren(); }
  const [name = "board", arg] = h.replace(/^\//, "").split("/");
  const next = BASE[name] ? name : "board";
  if (name === "teams") sel.pick = "yours";
  // A link can name a league. Drop it from the address once used, so coming
  // back here later keeps whichever league you moved on to.
  if (arg) sel.pick = arg;
  if (arg || name === "teams") { history.replaceState(null, "", `#/${next}`); trail[trail.length - 1] = `/${next}`; }
  const changed = next !== base || !main.childElementCount || arg || name === "teams";
  if (changed) { scrolls.set(`base-${base}`, scrollY); base = next; main.replaceChildren(); patch(main, BASE[base].render()); centred = ""; centre(); scrollTo(0, scrolls.get(`base-${base}`) || 0); loadBase(); }
  drawNav(); tint(); document.title = `${BASE[base].title} | Sports`;
}
addEventListener("hashchange", route);
function goBack() { if (trail.length > 1) history.back(); else location.replace(`#/${base}`); }

// Tapping a league keeps you on Scores, Standings or News. Live and All are
// only about scores, so they take you there.
function choose(k) {
  const same = k === (base === "board" ? sel.pick : elsewhere()); sel.pick = k;
  if ((k === "live" || k === "all") && base !== "board") return void (location.hash = "#/board");
  const y = main.querySelector(".top")?.offsetHeight || 0;
  if (same) scrollTo({ top: 0, behavior: "smooth" }); else if (scrollY > y) scrollTo(0, y);
  drawMain(); loadBase(same || base !== "board");
}
setupLeagueBar(() => { centred = ""; drawAll(); });
addEventListener("scroll", () => document.documentElement.classList.toggle("rolled", scrollY > 24), { passive: true });

const NAV = [["board", "Scores", icon.board], ["tables", "Standings", icon.tables], ["news", "News", icon.news]];
const drawNav = () => patch(nav, html`<div class="bar">${NAV.map(([k, t, i]) => html`<a href="#/${k}" data-nav="${k}" ${k === base ? "aria-current=page" : ""}>${i}<span>${t}</span></a>`)}</div><a class="find" href="#~search" aria-label="Search teams and players">${icon.search}</a>`);

/* ---- input ---- */
document.addEventListener("click", (e) => {
  const n = e.target.closest("[data-nav]");
  if (n && n.dataset.nav === base && !detail) { e.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }); loadBase(true); return; }
  if (e.target.closest("[data-dead]")) return e.preventDefault();
  if (e.target.closest("[data-back]")) return goBack();
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const { act, v, item } = b.dataset;
  if (act === "follow") { toggleFollow(JSON.parse(item)); if (base === "board") loadBase(); return; }
  const inPane = pane.contains(b);
  if (act === "league") { if (!justDropped()) choose(v); return; }
  if (act === "retry") return inPane ? loadDetail(true) : loadBase(true);
  if (inPane ? detail?.act?.(act, v) : BASE[base].act?.(act, v)) { if (!inPane) { drawMain(); if (!/^(more|show|nohome|unfollow)$/.test(act)) loadBase(base !== "board"); } }
});
document.addEventListener("input", (e) => {
  if (e.target.matches("[data-q]")) detail?.input?.(e.target.value);
  else if (e.target.matches("[data-scrub]")) detail?.scrub?.(+e.target.value);
});
document.addEventListener("change", (e) => {
  if (e.target.matches("[data-date]") && e.target.value) { pickBoard(e.target.value.replace(/-/g, "")); drawMain(); loadBase(); }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && detail) return goBack();
  if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { e.preventDefault(); location.hash = "~search"; }
});

const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
// Pictures that fail: try the regular logo, then fall back to letters.
document.addEventListener("error", (e) => {
  const im = e.target; if (im.tagName !== "IMG") return;
  if (im.dataset.altSrc) { const u = im.dataset.altSrc; im.dataset.altSrc = ""; im.src = u; return; }
  if (im.classList.contains("logo")) { im.classList.add("gone"); im.alt = im.dataset.abbr || ""; } else { im.classList.add("gone"); if (im.classList.contains("face")) im.src = BLANK; }
}, true);

// One video at a time.
document.addEventListener("play", (e) => { for (const v of document.querySelectorAll("video")) if (v !== e.target && !v.paused) v.pause(); }, true);

/* ---- replaying the win-probability chart ---- */
let scrub = null;
const move = (e) => {
  const box = scrub, pts = detail?.wp; if (!box || !pts?.length) return;
  const r = box.querySelector("svg").getBoundingClientRect();
  const i = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (pts.length - 1)), p = pts[i];
  const [hn, an] = [...box.querySelectorAll(".wp-names span")].map((s) => s.textContent.replace(" winning", ""));
  box.querySelector("[data-wp-cur]").setAttribute("d", `M${(i / (pts.length - 1)) * 600} 0V150`);
  box.querySelector("[data-wp-pct]").textContent = `${p.p >= 0.5 ? hn : an} ${Math.round((p.p >= 0.5 ? p.p : 1 - p.p) * 100)}%`;
  box.querySelector("[data-wp-when]").textContent = [p.score ? `${an} ${p.score[0]}, ${hn} ${p.score[1]}` : "", p.when, p.clock].filter(Boolean).join(", ");
  box.querySelector("[data-wp-play]").textContent = p.text;
};
document.addEventListener("pointerdown", (e) => { const b = e.target.closest?.("[data-wp] svg"); if (b) { scrub = b.closest("[data-wp]"); move(e); } });
document.addEventListener("pointermove", (e) => { if (!scrub && e.pointerType === "mouse") { const b = e.target.closest?.("[data-wp] svg"); if (b) { scrub = b.closest("[data-wp]"); move(e); scrub = null; } } else move(e); });
for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, () => { scrub = null; });

// Swap the big scoreboard for the small one in the bar as the page scrolls.
pane.addEventListener("scroll", () => pane.classList.toggle("rolled", pane.scrollTop > 150), { passive: true });

// Home Screen apps on iPhone have no back swipe, so the page adds one.
if (navigator.standalone) {
  let x0 = null, y0 = 0;
  pane.addEventListener("touchstart", (e) => { const t = e.touches[0]; x0 = t.clientX < 26 ? t.clientX : null; y0 = t.clientY; }, { passive: true });
  pane.addEventListener("touchend", (e) => { if (x0 === null) return; const t = e.changedTouches[0]; if (t.clientX - x0 > 80 && Math.abs(t.clientY - y0) < 60) goBack(); x0 = null; }, { passive: true });
}

route();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
