// Standings, polls and the playoff bracket.
import { html, monthDay } from "../util.js";
import { standings, polls, playoffs } from "../api.js";
import { byKey, COLUMNS } from "../leagues.js";
import { activeLeagues, isFollowed, isHidden } from "../store.js";
import { logo, tabs, panel, empty, loading, failed, statusOf, icon } from "../parts.js";

let lg = "", mode = {};
const got = new Map();
const modesOf = (l) => [["table", l.divisions ? "Conference" : l.polls ? "Conferences" : "Standings"], l.divisions && ["div", "Division"], l.polls && ["poll", "Top 25"], l.playoffs && ["po", "Playoffs"]].filter(Boolean);
export const pickLeague = (k) => { if (byKey[k]) lg = k; };
const cur = () => { const on = activeLeagues(); if (!on.some((l) => l.key === lg)) lg = on[0]?.key || "nfl"; return byKey[lg]; };
const modeOf = (l) => { const all = modesOf(l); return all.some(([k]) => k === mode[l.key]) ? mode[l.key] : l.polls ? "poll" : "table"; };

const zone = (c) => (/^#?[0-9a-f]{6}$/i.test(c || "") ? `#${c.replace("#", "")}` : "#7fa8d9");

function table(group, l, m) {
  const cols = COLUMNS[l.college && l.sport !== "baseball" ? "college" : l.sport] || COLUMNS.basketball;
  const used = cols.map(([ks, h]) => [ks.find((k) => group.rows.some((r) => r.stat[k]?.text !== undefined && r.stat[k].text !== "")), h]).filter(([k, h]) => k && !(h === "T" && group.rows.every((r) => !Number(r.stat[k]?.text))));
  const cut = m === "table" && group.rows.length > 10 ? [l.cut, l.cut2] : [];
  const legend = new Map(group.rows.filter((r) => r.note?.text).map((r) => [r.note.text, r.note.color]));
  return html`<div class="tbl wide"><table class="stand"><thead><tr><th></th>${used.map(([, h]) => html`<th scope="col">${h}</th>`)}</tr></thead><tbody>
    ${group.rows.map((r, i) => html`<tr class="${isFollowed(l.key, r.id) ? "is-mine" : ""} ${cut.includes(i + 1) ? "cut" : ""}"><th scope="row" style="${r.note?.text ? `--zone:${zone(r.note.color)}` : ""}"><a href="${r.person ? `#~player/${l.key}/${r.id}` : l.sport === "racing" ? "#" : `#~team/${l.key}/${r.id}`}" ${l.sport === "racing" ? "data-dead" : ""}><span class="num pos">${i + 1}</span>${l.sport === "racing" && !r.person ? "" : r.person ? (r.logo ? html`<img class="flag" src="${r.logo}" alt="" loading="lazy">` : "") : logo(r, { w: 24 })}<span class="nm">${r.name}</span>${r.stat.clincher?.text && r.stat.clincher.text.length === 1 ? html`<span class="soft clinch">${r.stat.clincher.text === "e" ? "Out" : "In"}</span>` : ""}</a></th>${used.map(([k, h], j) => html`<td class="${j === used.length - 1 && /Pts/.test(h) ? "lead" : ""}">${r.stat[k]?.text ?? ""}</td>`)}</tr>`)}
  </tbody></table></div>${legend.size ? html`<ul class="legend">${[...legend].map(([t, c]) => html`<li><i style="background:${zone(c)}"></i>${t}</li>`)}</ul>` : ""}${cut[0] ? html`<p class="soft pad">${cut[1] ? `Top ${cut[0]} are in the playoffs, ${cut[0] + 1} to ${cut[1]} are in the play-in.` : "The line marks the last playoff spot today. In and Out are already decided."}</p>` : ""}`;
}

function series(list) {
  const last = list[list.length - 1], many = list.length > 1;
  const a = list[0].away, b = list[0].home;
  const wins = (id) => list.filter((g) => g.state === "post" && ((g.home.id === id && g.home.win) || (g.away.id === id && g.away.win))).length;
  const need = Math.max(wins(a.id), wins(b.id));
  const next = list.find((g) => g.state !== "post") || last;
  const hid = list.some(isHidden), st = statusOf(next);
  const line = (t0) => { const t = [last.home, last.away].find((x) => x.id === t0.id) || t0; const v = many ? wins(t.id) : t.score; const won = !hid && (many ? next.state === "post" && wins(t.id) === need : t.win);
    return html`<span class="t ${!won && next.state === "post" && !hid ? "lost" : ""}">${Number(t.id) > 0 ? logo(t) : html`<span class="logo none" style="--w:28px"></span>`}<span class="t-name">${t.rank ? html`<span class="rank">${t.rank}</span>` : ""}${/^TBD$/i.test(t.name) ? "To be decided" : t.name}</span>${(many ? list.some((g) => g.state !== "pre") : last.state !== "pre") ? html`<span class="plate ${next.state === "in" ? "on" : won ? "win" : ""}" data-flip>${hid ? "" : v}</span>` : ""}</span>`; };
  return html`<a class="mx" data-key="mx-${next.id}" href="#~game/${next.lg}/${next.id}">${line(a)}${line(b)}<span class="mx-st">${next.state === "in" ? html`<span class="lamp"></span>` : ""}${next.state === "pre" ? `${monthDay(next.date)}, ${st.main}${next.tv[0] ? `, ${next.tv[0]}` : ""}` : `${[st.main, st.sub].filter(Boolean).join(" ")}${next.state === "post" ? `, ${monthDay(next.date)}` : ""}`}${/ at the /.test(next.note) ? html`<span>${next.note.split(" at the ")[1]}</span>` : ""}</span></a>`;
}

export const tablesView = {
  title: "Tables",
  every: () => (modeOf(cur()) === "po" ? 30000 : 300000),
  async load(force, paint) {
    const l = cur(), m = modeOf(l), k = `${l.key}|${m}`;
    try { got.set(k, { v: m === "poll" ? await polls(l.key) : m === "po" ? await playoffs(l.key) : await standings(l.key, m === "div") }); }
    catch { if (!got.get(k)?.v) got.set(k, { err: true }); }
    paint(); return true;
  },
  act(name, v) { if (name === "tl") lg = v; else if (name === "tm") mode[cur().key] = v; else return false; return true; },
  render() {
    const l = cur(), m = modeOf(l), r = got.get(`${l.key}|${m}`), modes = modesOf(l);
    let body;
    if (!r) body = loading(8);
    else if (r.err) body = failed("This table");
    else if (!r.v.length) body = m === "po" ? empty("The bracket isn't set yet", `It fills in here when the ${l.name} playoffs begin.`) : empty(`No ${l.name} table right now`, "It returns when the season starts.");
    else if (m === "po") body = html`<div class="bracket">${r.v.map((x) => html`<section class="round" data-key="r-${x.name}"><h2 class="strip">${x.name}</h2><div class="mxs">${x.series.map(series)}</div></section>`)}</div>`;
    else if (m === "poll") body = html`<div class="board">${r.v.slice(0, 4).map((p) => panel(p.name, html`<ol class="poll">${p.rows.map((t) => html`<li class="${isFollowed(l.key, t.id) ? "is-mine" : ""}"><a href="#~team/${l.key}/${t.id}"><span class="num pos">${t.rank}</span>${logo(t, { w: 24 })}<span class="nm">${t.name}</span><span class="soft">${t.record}</span><span class="mv ${t.prev > t.rank ? "up" : t.prev && t.prev < t.rank ? "dn" : ""}">${!t.prev ? "New" : t.prev > t.rank ? html`${icon.up}${t.prev - t.rank}` : t.prev < t.rank ? html`${icon.down}${t.rank - t.prev}` : ""}</span></a></li>`)}</ol>`))}</div>`;
    else { const v = [...r.v].sort((a, b) => Number(b.rows.some((x) => isFollowed(l.key, x.id))) - Number(a.rows.some((x) => isFollowed(l.key, x.id)))); body = html`<div class="board">${v.map((g) => panel(v.length === 1 ? l.name : g.name, table(g, l, m), { key: g.name }))}</div>`; }
    return html`
      <header class="top" data-key="top"><h1>${l.name}</h1></header>
      <div class="filters" data-key="filters" role="group" aria-label="League">${activeLeagues().map((x) => html`<button type="button" data-act="tl" data-v="${x.key}" data-key="t-${x.key}" aria-pressed="${x.key === l.key ? "true" : "false"}">${x.label}</button>`)}</div>
      ${modes.length > 1 ? tabs(modes, m, "tm", "Table type") : ""}
      <div data-key="b-${l.key}-${m}">${body}</div>`;
  },
};
