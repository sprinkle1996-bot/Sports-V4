// Headlines, and the reader. Only stories that can be read right here
// are listed, so a tap never lands on a page full of ads.
import { html, raw, ago } from "../util.js";
import { news, espnNews, mergeNews, story, small, stories } from "../api.js";
import { byKey } from "../leagues.js";
import { activeLeagues, prefs } from "../store.js";
import { cleanStory, plainText } from "../clean.js";
import { empty, loading, failed } from "../parts.js";

let pick = prefs.follows.length ? "yours" : "";
const got = new Map();
const now = () => { const on = activeLeagues(); if (pick === "yours" && prefs.follows.some((f) => f.kind !== "player")) return pick; return on.some((l) => l.key === pick) ? pick : on[0]?.key || "nfl"; };

export const storyRow = (s, lead = false) => html`
  <a class="story-row ${lead ? "lead" : ""}" data-key="${s.key}" href="#~story/${s.key}">
    ${s.image ? html`<img src="${small(s.image, lead ? 800 : 240)}" alt="" loading="lazy" decoding="async">` : ""}
    <span><b>${s.title}</b>${lead && s.blurb ? html`<span class="blurb">${s.blurb}</span>` : ""}<span class="soft">${s.source.split(",")[0]}${s.at ? `, ${ago(s.at)}` : ""}</span></span></a>`;

export const newsView = {
  title: "News",
  every: () => 300000,
  async load(force, paint) {
    const k = now();
    const put = (list) => { got.set(k, { v: list }); paint(); };
    try {
      if (k === "yours") {
        const teams = prefs.follows.filter((f) => f.kind !== "player");
        let all = [], ok = 0;
        await Promise.all(teams.map((f) => espnNews(f.lg, f.id).then((l) => { ok++; all = mergeNews([...all, ...l.slice(0, 12).map((s) => ({ ...s, label: f.name }))]); put(all); }).catch(() => {})));
        if (!ok) throw new Error("none"); put(all);
      } else put(await news(k, put));
    } catch { if (!got.get(k)?.v?.length) got.set(k, { err: true }); paint(); }
    return true;
  },
  act(name, v) { if (name !== "nl") return false; pick = v; return true; },
  render() {
    const k = now(), r = got.get(k), items = r?.v || [];
    const list = [...(prefs.follows.some((f) => f.kind !== "player") ? [["yours", "Your teams"]] : []), ...activeLeagues().map((l) => [l.key, l.label])];
    return html`
      <header class="top" data-key="top"><h1>${k === "yours" ? "Your teams" : byKey[k].name}</h1></header>
      <div class="filters" data-key="filters" role="group" aria-label="League">${list.map(([v, t]) => html`<button type="button" data-act="nl" data-v="${v}" data-key="n-${v}" aria-pressed="${v === k ? "true" : "false"}">${t}</button>`)}</div>
      <div class="news" data-key="nb-${k}">${!r ? loading(5) : r.err ? failed("News") : items.length ? items.slice(0, 40).map((s, i) => storyRow(s, i === 0)) : empty("No stories right now", "Try another league.")}</div>`;
  },
};

export function reader(parts) {
  const key = parts.join("/");
  let s = stories.get(key) || null, err = false;
  return {
    title: "Story", every: () => 0,
    async load() { try { s = await story(key); err = false; } catch { err = true; } },
    render() {
      if (!s) return err ? failed("This story") : loading(6);
      const body = cleanStory(s.body), full = plainText(body).length > 200;
      return html`<article class="story reader">${s.image ? html`<img class="hero" src="${small(s.image, 1000)}" alt="">` : ""}<h1>${s.title}</h1><p class="soft">${s.source}${s.at ? `, ${ago(s.at)}` : ""}</p><div class="prose">${full ? raw(body) : html`<p>${s.blurb}</p>`}</div>${full ? "" : err ? html`<p class="stale">The full story isn't available to read here.</p>` : loading(4)}</article>`;
    },
  };
}
