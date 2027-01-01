// Extras that cost a request per game (live odds, Reddit threads) are fetched
// only for scores that are on screen. A score carries data-ask="kind|nfl/123".
import { loadOdds } from "./odds.js";
import { loadThreads } from "./threads.js";

const LOAD = { odds: loadOdds, thread: loadThreads }, games = new Map();
export function ask(kind, g) { const k = `${kind}|${g.lg}/${g.id}`; games.delete(k); games.set(k, g); if (games.size > 600) games.delete(games.keys().next().value); return k; }

let timer = 0;
export function sweep(done) {
  if (timer) return;
  timer = setTimeout(() => {
    timer = 0; if (document.hidden) return;
    const on = {};
    for (const el of document.querySelectorAll("[data-ask]")) { const r = el.getBoundingClientRect(); if (r.height && r.bottom > -200 && r.top < innerHeight + 300) (on[el.dataset.ask.split("|")[0]] ||= new Set()).add(el.dataset.ask); }
    for (const kind in on) LOAD[kind]?.([...on[kind]].map((k) => games.get(k)).filter(Boolean), [...games].filter(([k]) => k.startsWith(`${kind}|`)).map(([, g]) => g), done);
  }, 200);
}
