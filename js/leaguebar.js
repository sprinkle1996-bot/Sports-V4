// The row of league tabs across the top. One choice, shared by Scores,
// Standings and News, so moving between them stays on the same league.
// Hold a league and drag to change the order, as in V3.
import { html } from "./util.js";
import { LEAGUES } from "./leagues.js";
import { prefs, save, activeLeagues } from "./store.js";

export const sel = { pick: prefs.follows.length ? "yours" : "all", live: 0, dragging: false };
const FIXED = [["yours", "My teams"], ["live", "Live"], ["all", "All"]];
const isLeague = (k) => activeLeagues().some((l) => l.key === k);
export const hasTeams = () => prefs.follows.some((f) => f.kind !== "player");

export const current = () => (FIXED.some(([k]) => k === sel.pick) || isLeague(sel.pick) ? sel.pick : (sel.pick = "all"));
// "Live" and "All" only mean something for scores. Elsewhere, fall back
// without forgetting the choice.
export const elsewhere = () => { const k = current(); return k !== "all" && k !== "live" ? k : hasTeams() ? "yours" : activeLeagues()[0]?.key || "nfl"; };

const tab = (k, text, on, extra = "") => html`<button type="button" class="lg" data-key="lg-${k}" data-act="league" data-v="${k}" aria-pressed="${k === on ? "true" : "false"}">${extra}${text}</button>`;
export const leagueBar = (on) => html`<nav class="leagues" aria-label="Leagues" data-key="leagues" data-on="${on}">
  ${FIXED.map(([k, t]) => tab(k, t, on, k === "live" && sel.live ? html`<i class="pulse" aria-hidden="true"></i>` : ""))}<span class="lg-gap" data-key="gap" aria-hidden="true"></span>${activeLeagues().map((l) => tab(l.key, l.label, on))}</nav>`;

/* ---- order ---- */
export function reorder(leagues, keys) {
  const at = (l) => { const i = keys.indexOf(l.key); return i < 0 ? keys.length : i; };
  return leagues.map((l, i) => [l, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map(([l]) => l);
}
export const resetOrder = () => save({ leagues: reorder(prefs.leagues, LEAGUES.map((l) => l.key)) });

let hold = 0, held = null, x0 = 0, y0 = 0, droppedAt = 0;
export const justDropped = () => Date.now() - droppedAt < 350;
const stop = () => { clearTimeout(hold); hold = 0; };

function drag(x) {
  const bar = held.parentElement, box = bar.getBoundingClientRect();
  if (x < box.left + 40) bar.scrollLeft -= 9; else if (x > box.right - 40) bar.scrollLeft += 9;
  const all = [...bar.querySelectorAll(".lg")].slice(FIXED.length), from = all.indexOf(held);
  const to = all.findIndex((b, i) => { if (b === held) return false; const r = b.getBoundingClientRect(), mid = r.left + r.width / 2; return i < from ? x < mid : x > mid && (!all[i + 1] || all[i + 1] === held || x <= all[i + 1].getBoundingClientRect().left + all[i + 1].offsetWidth / 2); });
  if (to >= 0) bar.insertBefore(held, to < from ? all[to] : all[to].nextSibling);
}
export function setupLeagueBar(done) {
  const drop = () => {
    stop(); if (!held) return;
    const keys = [...held.parentElement.querySelectorAll(".lg")].slice(FIXED.length).map((b) => b.dataset.v);
    held.classList.remove("held"); held = null; sel.dragging = false; droppedAt = Date.now();
    save({ leagues: reorder(prefs.leagues, keys) }); done();
  };
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest?.(".leagues .lg"); if (!b || e.button || FIXED.some(([k]) => k === b.dataset.v)) return;
    x0 = e.clientX; y0 = e.clientY; stop();
    hold = setTimeout(() => { hold = 0; held = b; sel.dragging = true; b.classList.add("held"); navigator.vibrate?.(15); }, 320);
  });
  document.addEventListener("pointermove", (e) => { if (held) drag(e.clientX); else if (hold && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) stop(); });
  // Without this the phone scrolls the row instead of moving the tab.
  document.addEventListener("touchmove", (e) => { if (held && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener("contextmenu", (e) => { if (e.target.closest?.(".leagues")) e.preventDefault(); });
  for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, drop);
}
