// Standings, polls and the playoff bracket.
import { html, monthDay } from "../util.js";
import { standings, polls, playoffs } from "../api.js";
import { byKey, COLUMNS } from "../leagues.js";
import { prefs, isFollowed, isHidden } from "../store.js";
import { leagueBar, elsewhere, hasTeams } from "../leaguebar.js";
import { logo, tabs, panel, empty, loading, failed, statusOf, icon, topBar, noTeams } from "../parts.js";

const mode = {};
const got = new Map();
const modesOf = (l) => [["table", l.divisions ? "Conference" : l.polls ? "Conferences" : "Standings"], l.divisions && ["div", "Division"], l.polls && ["poll", "Top 25"], l.playoffs && ["po", "Playoffs"]].filter(Boolean);
const cur = () => byKey[elsewhere()];
// My teams: only the tables your teams are in.
const mineIn = () => [...new Set(prefs.follows.filter((f) => f.kind !== "player").map((f) => f.lg))].map((k) => byKey[k]);
async function loadMine(paint) {
  const list = mineIn(), out = new Map(), put = () => { got.set("yours", { v: list.flatMap((l) => (out.get(l.key) || []).map((g) => ({ l, g }))) }); paint(); };
  await Promise.all(list.map((l) => standings(l.key, Boolean(l.divisions)).then((v) => { out.set(l.key, v.filter((g) => g.rows.some((r) => isFollowed(l.key, r.id)))); }, () => {})));
  if (list.length && !out.size) { if (!got.get("yours")?.v) got.set("yours", { err: true }); paint(); } else put();
}
const modeOf = (l) => { const all = modesOf(l); return all.some(([k]) => k === mode[l.key]) ? mode[l.key] : l.polls ? "poll" : "table"; };

const zone = (c) => (/^#?[0-9a-f]{6}$/i.test(c || "") ? `#${c.replace("#", "")}` : "#8a93a5");

function table(group, l, m) {
  const cols = COLUMNS[l.college && l.sport !== "baseball" ? "college" : l.sport] || COLUMNS.basketball;
  const used = cols.map(([ks, h]) => [ks.find((k) => group.rows.some((r) => r.stat[k]?.text !== undefined && r.stat[k].text !== "")), h]).filter(([k, h]) => k && !(h === "T" && group.rows.every((r) => !Number(r.stat[k]?.text))));
  // With a ties column there isn't room on a phone for point difference too.
  const spare = (h) => (h === "Diff" && used.some(([, x]) => x === "T") ? "opt" : "");
  const cut = m === "table" && group.rows.length > 10 ? [l.cut, l.cut2] : [];
  const legend = new Map(group.rows.filter((r) => r.note?.text).map((r) => [r.note.text, r.note.color]));
  return html`<div class="tbl wide"><table class="stand"><thead><tr><th></th>${used.map(([, h]) => html`<th scope="col" class="${spare(h)}">${h}</th>`)}</tr></thead><tbody>
    ${group.rows.map((r, i) => html`<tr class="${isFollowed(l.key, r.id) ? "is-mine" : ""} ${cut.includes(i + 1) ? "cut" : ""}"><th scope="row" style="${r.note?.text ? `--zone:${zone(r.note.color)}` : ""}"><a href="${r.person ? `#~player/${l.key}/${r.id}` : l.sport === "racing" ? "#" : `#~team/${l.key}/${r.id}`}" ${l.sport === "racing" ? "data-dead" : ""}><span class="num pos">${i + 1}</span>${l.sport === "racing" && !r.person ? "" : r.person ? (r.logo ? html`<img class="flag" src="${r.logo}" alt="" loading="lazy">` : "") : logo(r, { w: 24 })}<span class="nm">${r.name}</span>${r.stat.clincher?.text && r.stat.clincher.text.length === 1 ? html`<span class="soft clinch">${r.stat.clincher.text === "e" ? "Out" : "In"}</span>` : ""}</a></th>${used.map(([k, h], j) => html`<td class="${j === used.length - 1 && /Pts/.test(h) ? "lead" : spare(h)}">${r.stat[k]?.text ?? ""}</td>`)}</tr>`)}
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
    return html`<span class="t ${!won && next.state === "post" && !hid ? "lost" : ""}">${Number(t.id) > 0 ? logo(t) : html`<span class="logo none" style="--w:28px"></span>`}<span class="t-name">${t.rank ? html`<span class="rank">${t.rank}</span>` : ""}${/^TBD$/i.test(t.name) ? "To be decided" : t.name}</span>${(many ? list.some((g) => g.state !== "pre") : last.state !== "pre") ? html`<b class="mx-n num" data-flip>${hid ? "–" : v}</b>` : ""}</span>`; };
  return html`<a class="mx" data-key="mx-${next.id}" href="#~game/${next.lg}/${next.id}">${line(a)}${line(b)}<span class="mx-st">${next.state === "in" ? html`<span class="pulse"></span>` : ""}${next.state === "pre" ? `${monthDay(next.date)}, ${st.main}${next.tv[0] ? `, ${next.tv[0]}` : ""}` : `${[st.main, st.sub].filter(Boolean).join(" ")}${next.state === "post" ? `, ${monthDay(next.date)}` : ""}`}${/ at the /.test(next.note) ? html`<span>${next.note.split(" at the ")[1]}</span>` : ""}</span></a>`;
}

export const tablesView = {
  title: "Standings",
  tint: () => cur()?.tint || "",
  every: () => (cur() && modeOf(cur()) === "po" ? 30000 : 300000),
  async load(force, paint) {
    if (!cur()) { await loadMine(paint); return true; }
    const l = cur(), m = modeOf(l), k = `${l.key}|${m}`;
    try { got.set(k, { v: m === "poll" ? await polls(l.key) : m === "po" ? await playoffs(l.key) : await standings(l.key, m === "div") }); }
    catch { if (!got.get(k)?.v) got.set(k, { err: true }); }
    paint(); return true;
  },
  act(name, v) { if (name === "tm") mode[cur().key] = v; else return false; return true; },
  render() {
    if (!cur()) {
      const r = got.get("yours"), v = (r?.v || []).filter(({ l, g }) => g.rows.some((x) => isFollowed(l.key, x.id)));
      return html`${topBar("Standings")}${leagueBar("yours")}<div class="board" data-key="b-yours">${!hasTeams() ? noTeams("Follow a team and its table shows up here.") : !r ? loading(8) : r.err ? failed("Standings") : v.length ? v.map(({ l, g }) => panel(g.name === l.name || /^(overall|standings)$/i.test(g.name) ? l.name : `${l.label} ${g.name}`, table(g, l, "div"), { key: `${l.key}-${g.name}`, act: l.key })) : empty("No tables right now", "They return when your teams' seasons start.")}</div>`;
    }
    const l = cur(), m = modeOf(l), r = got.get(`${l.key}|${m}`), modes = modesOf(l);
    let body;
    if (!r) body = loading(8);
    else if (r.err) body = failed("This table");
    else if (!r.v.length) body = m === "po" ? empty("The bracket isn't set yet", `It fills in here when the ${l.name} playoffs begin.`) : empty(`No ${l.name} table right now`, "It returns when the season starts.");
    else if (m === "po") body = html`<div class="bracket">${r.v.map((x) => html`<section class="rnd" data-key="r-${x.name}"><h2 class="sec">${x.name}</h2><div class="mxs">${x.series.map(series)}</div></section>`)}</div>`;
    else if (m === "poll") body = html`<div class="board">${r.v.slice(0, 4).map((p) => panel(p.name, html`<ol class="poll">${p.rows.map((t) => html`<li class="${isFollowed(l.key, t.id) ? "is-mine" : ""}"><a href="#~team/${l.key}/${t.id}"><span class="num pos">${t.rank}</span>${logo(t, { w: 24 })}<span class="nm">${t.name}</span><span class="soft">${t.record}</span><span class="mv ${t.prev > t.rank ? "up" : t.prev && t.prev < t.rank ? "dn" : ""}">${!t.prev ? "New" : t.prev > t.rank ? html`${icon.up}${t.prev - t.rank}` : t.prev < t.rank ? html`${icon.down}${t.rank - t.prev}` : ""}</span></a></li>`)}</ol>`))}</div>`;
    else { const v = [...r.v].sort((a, b) => Number(b.rows.some((x) => isFollowed(l.key, x.id))) - Number(a.rows.some((x) => isFollowed(l.key, x.id)))); body = html`<div class="board">${v.map((g) => panel(v.length === 1 ? l.name : g.name, table(g, l, m), { key: g.name }))}</div>`; }
    return html`
      ${topBar("Standings")}${leagueBar(l.key)}
      ${modes.length > 1 ? tabs(modes, m, "tm", "Table type") : ""}
      <div data-key="b-${l.key}-${m}">${body}</div>`;
  },
};
