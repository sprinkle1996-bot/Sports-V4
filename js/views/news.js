// Headlines, and the reader. Only stories that can be read right here
// are listed, so a tap never lands on a page full of ads.
import { html, raw, ago } from "../util.js";
import { news, espnNews, mergeNews, story, small, stories } from "../api.js";
import { byKey } from "../leagues.js";
import { prefs } from "../store.js";
import { leagueBar, elsewhere, hasTeams } from "../leaguebar.js";
import { cleanStory, plainText } from "../clean.js";
import { empty, loading, failed, topBar, noTeams } from "../parts.js";

const got = new Map();
const now = elsewhere;

export const storyRow = (s, lead = false) => html`
  <a class="story-row ${lead ? "lead" : ""}" data-key="${s.key}" href="#~story/${s.key}">
    ${s.image ? html`<img src="${small(s.image, lead ? 800 : 240)}" alt="" loading="lazy" decoding="async">` : ""}
    <span><b>${s.title}</b>${lead && s.blurb ? html`<span class="blurb">${s.blurb}</span>` : ""}<span class="soft">${s.source.split(",")[0]}${s.at ? `, ${ago(s.at)}` : ""}</span></span></a>`;

export const newsView = {
  title: "News",
  tint: () => byKey[now()]?.tint || "",
  every: () => 300000,
  async load(force, paint) {
    const k = now(); if (k === "yours" && !hasTeams()) return true;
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
  act: () => false,
  render() {
    const k = now(), r = got.get(k), items = r?.v || [];
    return html`
      ${topBar("News")}${leagueBar(k)}
      <div class="news" data-key="nb-${k}">${k === "yours" && !hasTeams() ? noTeams("Follow a team and its stories show up here.") : !r ? loading(5) : r.err ? failed("News") : items.length ? items.slice(0, 40).map((s, i) => storyRow(s, i === 0)) : empty("No stories right now", "Try another league.")}</div>`;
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
