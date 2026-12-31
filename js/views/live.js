// The live field: one view per sport, all with the same controls. Drag the
// slider, or press play, to run the game back on the field it was played on.
import { html } from "../util.js";
import { ordered, washOf, ink, tabs, icon } from "../parts.js";
import { gridiron, driveChart, hardwood, rink, pitch, lineups, ballpark, strikeZone, lamps, oval, course, track, circuit } from "../draw.js";
import { isFollowed } from "../store.js";

const paint = (g) => { const [a, b] = ordered(g), [wa, wb] = washOf(g); return [{ ...a, wash: wa, ink: ink(a, "night"), left: true }, { ...b, wash: wb, ink: ink(b, "night"), left: false }]; };
const ordinal = (n) => `${n}${["", "st", "nd", "rd"][n] || "th"}`;
const last = (l) => l[l.length - 1];
const clock = (p) => p?.clock?.displayValue || "";

/* ---- each sport returns { frames, draw(i|null) -> { art, title, text, when, score } } ----
   i is the moment being replayed; null means now, or the whole game once it's over. */
const SPORT = {
  football({ g, d }, L, R) {
    const drives = [...(d.drives?.previous || [])];
    const cur = d.drives?.current; if (cur && !drives.some((x) => x.id === cur.id)) drives.push(cur);
    const frames = [];
    for (const dr of drives) (dr.plays || []).forEach((p, k) => { if (p.start?.yardLine != null && p.end?.yardLine != null && !/timeout|end period|end of|two-minute/i.test(p.type?.text || "")) frames.push({ p, dr, k }); });
    if (!frames.length) return null;
    const side = (id) => (String(id) === g.home.id ? (L.id === g.home.id ? L : R) : L.id === g.home.id ? R : L);
    const kick = (p) => /kick|punt/i.test(p.type?.text || ""), air = (p) => kick(p) || /pass|intercept/i.test(p.type?.text || "");
    return {
      frames: frames.length, ids: frames.map((f) => String(f.p.id)), from: (i) => frames.findIndex((f, k) => f.dr === frames[i].dr && (k === i || !kick(f.p))),
      draw(i) {
        if (i === null && g.state === "post") {
          const list = drives.filter((x) => x.start?.yardLine != null && x.end?.yardLine != null && x.plays?.length);
          return { art: driveChart({ away: L, home: R, drives: list.map((x) => ({ from: x.start.yardLine, to: x.end.yardLine, score: x.isScore, ink: side(x.team?.id).ink })) }), title: "Every drive", text: `${list.filter((x) => x.isScore).length} of ${list.length} drives ended in points, marked with a white dot. The first drive is at the top.` };
        }
        const { p, dr } = frames[i ?? frames.length - 1];
        const same = frames.filter((f) => f.dr === dr); const upto = same.slice(0, same.findIndex((f) => f.p === p) + 1).filter((f) => !kick(f.p) || f.p === p);
        const has = String(p.end.team?.id || dr.team?.id) === g.home.id, off = side(dr.team?.id), ball = p.end.yardLine;
        const need = p.end.down > 0 ? ball + (has ? 1 : -1) * (p.end.distance || 0) : null;
        return { art: gridiron({ away: L, home: R, ball, homeHas: has, ink: off.ink, toGain: need > 0 && need < 100 ? need : null, plays: upto.map((f) => ({ from: f.p.start.yardLine, to: f.p.end.yardLine, air: air(f.p), kick: kick(f.p) })) }),
          title: p.scoringPlay ? p.type?.text || "Score" : p.end.downDistanceText || p.type?.text || "", side: `${off.name} drive${dr.description && i === null ? `: ${dr.description}` : ""}`, text: p.text, when: `${ordinal(p.period?.number || 1).replace("5th", "OT")} ${clock(p)}`, score: p };
      },
    };
  },

  basketball({ g, plays }, L) {
    const shots = plays.filter((p) => p.shootingPlay && p.coordinate && Math.abs(p.coordinate.x) < 60 && Math.abs(p.coordinate.y) < 100)
      .map((p) => ({ p, x: p.coordinate.x, y: Math.max(0, p.coordinate.y), made: !!p.scoringPlay, left: String(p.team?.id) === L.id }));
    if (!shots.length) return null;
    const college = /^w?cbb$/.test(g.lg);
    return { frames: shots.length, ids: shots.map((e) => String(e.p.id)), periods: shots.map((e) => e.p.period?.number || 1), draw(i, L, R) {
      const upto = i === null ? shots : shots.slice(0, i + 1), now = i === null && g.state === "post" ? null : last(upto), made = (l) => { const s = upto.filter((x) => x.left === l); return `${(l ? L : R).name} ${s.filter((x) => x.made).length} of ${s.length}`; };
      return { art: hardwood({ shots: now ? upto.slice(0, -1) : upto, now, college, left: L, right: R }), title: now ? (now.made ? `${now.p.scoreValue === 3 ? "Three" : "Basket"} for ${(now.left ? L : R).name}` : `${(now.left ? L : R).name} miss`) : "Every shot", side: now ? "" : `${made(true)}, ${made(false)}`, text: now ? now.p.text : "Colored dots went in. Hollow ones missed.", when: now ? `${ordinal(now.p.period?.number || 1)} ${clock(now.p)}` : "", score: now?.p };
    } };
  },

  hockey({ g, plays }, L) {
    const all = plays.filter((p) => p.coordinate && Math.abs(p.coordinate.x) <= 100 && Math.abs(p.coordinate.y) <= 43 && p.team?.id).map((p) => ({ p, x: p.coordinate.x, y: p.coordinate.y, goal: !!p.scoringPlay, shot: /^(goal|shot|missed)/i.test(p.type?.text || ""), left: String(p.team.id) === L.id, per: p.period?.number || 1 }));
    if (!all.some((e) => e.shot)) return null;
    // Teams change ends each period; turn each one so the left team always attacks right.
    for (const per of new Set(all.map((e) => e.per))) {
      const s = all.filter((e) => e.per === per && e.shot), way = s.reduce((n, e) => n + (e.left ? 1 : -1) * Math.sign(e.x), 0);
      if (way < 0) for (const e of all) if (e.per === per) { e.x = -e.x; e.y = -e.y; }
    }
    const shots = all.filter((e) => e.shot);
    return { frames: shots.length, ids: shots.map((e) => String(e.p.id)), periods: shots.map((e) => e.p.period?.number || 1), draw(i, L, R) {
      const upto = i === null ? shots : shots.slice(0, i + 1), now = i !== null ? last(upto) : g.state === "post" ? null : last(all), n = (l) => { const s = upto.filter((e) => e.left === l && !/missed/i.test(e.p.type.text)); return `${(l ? L : R).name} ${s.length} shots`; };
      return { art: rink({ shots: upto.filter((e) => e !== now), now, left: L, right: R }), title: now ? (now.goal ? `${(now.left ? L : R).name} goal` : `${{ Missed: "Shot wide", Shot: "Shot saved", "Face Off": "Faceoff won", Blocked: "Shot blocked" }[now.p.type.text] || now.p.type.text}, ${(now.left ? L : R).name}`) : "Every shot", side: now ? "" : `${n(true)}, ${n(false)}`, text: now ? now.p.text : "Solid dots are goals.", when: now ? `${ordinal(now.per)} ${clock(now.p)}` : "", score: now?.p };
    } };
  },

  soccer({ g, d }, L) {
    const events = (d.commentary || []).filter((c) => c.play?.fieldPositionX != null).sort((a, b) => a.sequence - b.sequence).map((c) => { const p = c.play, t = p.type?.text || "", name = p.team?.displayName || "";
      return { id: p.id, x: p.fieldPositionX, y: p.fieldPositionY, x2: /goal|shot|penalty/i.test(t) ? p.fieldPosition2X ?? null : null, y2: p.fieldPosition2Y, goal: /^goal|scored/i.test(t), shot: /goal|shot|penalty/i.test(t), left: p.team?.id ? String(p.team.id) === L.id : name === L.full, type: t, when: p.clock?.displayValue || "", text: c.text, per: p.period?.number || 1 }; }).filter((e, i, l) => !i || e.id !== l[i - 1].id);
    if (!events.length) return null;
    let sl = 0, sr = 0; for (const e of events) { if (e.goal) e.left !== /own/i.test(e.type) ? sl++ : sr++; e.tally = [sl, sr]; }
    return { frames: events.length, ids: events.map((e) => String(e.id)), goals: events.map((e, i) => (e.goal ? i : -1)).filter((i) => i >= 0), draw(i, L, R) {
      const upto = i === null ? events : events.slice(0, i + 1), now = i === null && g.state === "post" ? null : last(upto), n = (l) => `${(l ? L : R).name} ${upto.filter((e) => e.left === l && e.shot).length}`;
      return { art: pitch({ events: upto.filter((e) => e !== now), now, left: L, right: R }), title: now ? `${now.goal ? "Goal" : now.type.replace(/ Awarded$/, "").replace(/^Shot O(n|ff) Target$/, (_, x) => (x === "n" ? "Shot saved" : "Shot wide")).replace(/(?!^) [A-Z]/g, (s) => s.toLowerCase())}, ${(now.left ? L : R).name}` : "Every shot", side: now ? "" : `Shots: ${n(true)}, ${n(false)}`, text: now ? now.text : "Solid dots are goals, with a line to where the ball crossed.", when: now?.when || "", tally: now?.tally };
    } };
  },

  baseball({ g, d, plays }, L, R) {
    const bats = new Map();
    for (const p of plays) { if (!p.atBatId) continue; if (!bats.has(p.atBatId)) bats.set(p.atBatId, []); bats.get(p.atBatId).push(p); }
    const names = new Map((d.boxscore?.players || []).flatMap((t) => (t.statistics || []).flatMap((s) => (s.athletes || []).map((a) => [String(a.athlete?.id), a.athlete?.shortName || a.athlete?.displayName]))));
    const list = [...bats.values()].map((ps) => {
      const duel = ps.find((p) => /pitches to/.test(p.text || ""))?.text.match(/^(.+) pitches to (.+)$/), res = ps.find((p) => p.type?.type === "play-result" && p.text), end = last(ps), hit = ps.find((p) => p.hitCoordinate), who = (k) => names.get(String(end.participants?.find((x) => x.type === k)?.athlete?.id)) || "";
      const pitches = ps.filter((p) => p.pitchCoordinate && p.atBatPitchNumber && !/play-result|end-batter/.test(p.type?.type || "")).map((p) => ({ x: p.pitchCoordinate.x, y: p.pitchCoordinate.y, v: p.pitchVelocity, kindText: p.pitchType?.text, kind: /ball in play/i.test(p.text) ? "inplay" : /^ball|hit-by|intent/i.test(p.type?.type || "") ? "ball" : "strike" }));
      const o = res || end, cnt = last(ps.filter((p) => p.resultCount))?.resultCount || {};
      return { pitcher: duel?.[1] || who("pitcher"), batter: duel?.[2] || who("batter"), res, pitches, hit: hit?.hitCoordinate, single: /singled|doubled|tripled|homered|home run/i.test(res?.text || ""), left: String((res || hit || end).team?.id) === L.id, bases: [!!o.onFirst, !!o.onSecond, !!o.onThird], outs: o.outs ?? 0, balls: cnt.balls, strikes: cnt.strikes, per: end.period, p: o };
    });
    const done = list.filter((b) => b.res);
    if (!done.length && g.state !== "in") return null;
    return { frames: done.length, ids: done.map((b) => String(b.res.id)), draw(i, L, R) {
      const live = g.state === "in" && i === null, s = d.situation || {};
      if (i === null && !live) {
        const hits = done.filter((b) => b.hit).map((b) => ({ ...b.hit, hit: b.single, ink: (b.left ? L : R).ink })), n = (l) => `${(l ? L : R).name} ${done.filter((b) => b.left === l && b.single).length} hits`;
        return hits.length ? { art: html`<div class="solo">${ballpark({ hits, ink: "#fff" })}</div>`, title: "Every ball in play", side: `${n(true)}, ${n(false)}`, text: "Colored dots are hits. Hollow ones were outs." } : null;
      }
      const b = live ? last(list) || { pitches: [], bases: [] } : done[i], t = b.left ? L : R;
      const on = live && d.situation ? [!!s.onFirst, !!s.onSecond, !!s.onThird] : b.bases;
      const count = live && d.situation ? s : b, pit = last(b.pitches);
      return { art: html`<div class="duo"><div>${ballpark({ hits: [], now: b.hit ? { ...b.hit } : null, on, ink: t.ink })}</div><div class="duo-r">${b.pitches.length ? strikeZone(b.pitches) : ""}${lamps([["Balls", count.balls, 3], ["Strikes", count.strikes, 2], ["Outs", count.outs, 3]])}</div></div>`,
        title: b.batter ? `${b.batter} batting` : "", side: b.pitcher ? `${b.pitcher} pitching${pit?.v ? `. Last pitch: ${pit.v} mph ${String(pit.kindText || "").toLowerCase().replace("fb", "fastball")}` : ""}` : "", text: b.res?.text || (live ? s.lastPlay?.text || last(plays)?.text || "" : ""), when: b.per ? `${b.per.type || ""} ${ordinal(b.per.number)}`.trim() : "", score: b.p };
    } };
  },

  cricket({ g, d }, L, R) {
    const inn = [];
    for (const r of d.rosters || []) for (const p of r.roster || []) for (const l of p.linescores || []) for (const x of l.linescores || []) {
      const b = x.statistics?.batting; if (!b?.wagonZone) continue;
      const k = l.period; inn[k] ||= { id: String(r.team?.id), zones: Array(8).fill(0) };
      b.wagonZone.forEach((z, i) => { inn[k].zones[i] += z.runs || 0; });
    }
    const played = inn.map((x, k) => (x ? { ...x, k } : null)).filter((x) => x && x.zones.some(Boolean));
    const balls = [...(d.balls || [])].sort((a, b) => a.sequence - b.sequence), b = last(balls);
    if (!played.length && !b) return null;
    return { frames: 0, options: played.map((x) => [String(x.k), `${(x.id === L.id ? L : R).abbr} batting`]), draw(_, L, R, mem) {
      const live = g.state === "in", x = played.find((y) => String(y.k) === mem.inn) || last(played), t = x?.id === R.id ? R : L, cur = live && (!mem.inn || x === last(played));
      const over = b ? balls.filter((y) => y.over?.number === b.over?.number) : [], card = last((d.matchcards || []).filter((c) => c.headline === "Batting").sort((p, q) => p.inningsNumber - q.inningsNumber)), out = (card?.playerDetails || []).filter((p) => /^(not out|batting)/i.test(p.dismissal)).map((p) => ({ athlete: { displayName: p.playerName }, totalRuns: p.runs, faced: p.ballsFaced })), bat = (m, on) => (m?.athlete?.displayName ? html`<div class="${on ? "on" : ""}"><b>${m.athlete.displayName}</b><span class="num">${m.totalRuns}</span><span class="soft">${m.faced} balls</span></div>` : "");
      const word = (y) => (y.dismissal?.dismissal ? "W" : /wide/i.test(y.playType?.description) ? "wd" : /no ball/i.test(y.playType?.description) ? "nb" : String(y.scoreValue ?? 0));
      return { art: html`<div class="solo">${oval({ zones: x?.zones || Array(8).fill(0), ink: t.ink, balls: cur })}</div>${cur && (b || out.length) ? html`<div class="bats">${b ? html`${bat(b.batsman, true)}${bat(b.otherBatsman)}` : out.map((p) => bat(p, true))}</div>` : ""}${cur && b ? html`<ol class="over" aria-label="This over">${over.map((y) => { const w = word(y); return html`<li class="${w === "W" ? "w" : w === "4" || w === "6" ? "big" : ""}">${w}</li>`; })}</ol>` : ""}`,
        title: cur && b?.bowler?.athlete ? `${b.bowler.athlete.displayName} bowling` : `Where ${t.name} scored`, side: cur && b?.innings?.target ? `Need ${b.innings.remainingRuns} from ${b.innings.remainingBalls} balls` : "", text: cur && b ? b.shortText : `Runs by area of the field, seen from behind the bowler.${b && x === last(played) ? ` Last ball: ${b.shortText}.` : ""}` };
    } };
  },
};

const formation = ({ g, d }, sides) => {
  const RANK = [[/^G/, 0], [/^(D|CD|LB|RB|SW|CB|LWB|RWB|WB)/, 1], [/^DM/, 2], [/^(M|CM|LM|RM)/, 3], [/^AM/, 4], [/^(F|CF|LF|RF|S|LW|RW)/, 5]];
  const rank = (a) => (RANK.find(([re]) => re.test(a)) || [0, 3])[1], across = (a) => (/^L/.test(a) ? -2 : /^R/.test(a) ? 2 : /-L$/.test(a) ? -1 : /-R$/.test(a) ? 1 : 0);
  const out = sides.map((t) => {
    const r = (d.rosters || []).find((x) => String(x.team?.id) === t.id), xi = (r?.roster || []).filter((p) => p.starter);
    const shape = [1, ...String(r?.formation || "").split("-").map(Number)];
    if (xi.length !== 11 || shape.reduce((a, b) => a + b, 0) !== 11) return null;
    const st = (p, n) => Number(p.stats?.find((s) => s.name === n)?.displayValue || 0);
    const men = xi.map((p) => ({ no: p.jersey || "", pos: p.position?.abbreviation || "", name: p.athlete.lastName || p.athlete.displayName.split(" ").pop(), href: `#~player/${g.lg}/${p.athlete.id}`, goals: st(p, "totalGoals"), card: st(p, "redCards") ? "redc" : st(p, "yellowCards") ? "yellow" : "" })).sort((a, b) => rank(a.pos) - rank(b.pos));
    let i = 0; return { ...t, shape: r.formation, lines: shape.map((n) => men.slice(i, (i += n)).sort((a, b) => across(a.pos) - across(b.pos))) };
  });
  return out.every(Boolean) ? out : null;
};

// The same drawings, for the recap: one moment at a time.
export function fieldFor(m) {
  const make = SPORT[m.g.sport]; if (!make) return null;
  const [L, R] = paint(m.g), view = make(m, L, R);
  return view && { ...view, L, R, at: (i, mem = {}) => view.draw(i, L, R, mem) };
}

export function liveField(m, mem) {
  const { g } = m, make = SPORT[g.sport]; if (!make) return "";
  const [L, R] = paint(g), xi = g.sport === "soccer" ? formation(m, [L, R]) : null;
  const view = g.state === "pre" ? null : make(m, L, R);
  if (!view && !xi) return "";
  const showXi = xi && (!view || mem.map === "xi");
  mem.frames = view?.frames || 0;
  const live = g.state === "in", max = mem.frames - 1, at = mem.at == null || mem.at > max ? null : mem.at;
  const f = showXi ? { art: lineups(xi), title: "Starting lineups", side: `${L.name} ${xi[0].shape}, ${R.name} ${xi[1].shape}`, text: "" } : view.draw(at, L, R, mem);
  if (!f) return "";
  const tally = f.tally ? `${L.abbr} ${f.tally[0]}, ${R.abbr} ${f.tally[1]}` : f.score?.awayScore != null ? `${g.away.abbr} ${f.score.awayScore}, ${g.home.abbr} ${f.score.homeScore}` : "";
  const flat = g.sport !== "cricket" && !showXi;
  return html`<section class="panel fieldbox" data-key="field">
    ${xi && view ? tabs([["", live ? "Live" : "Shots"], ["xi", "Lineups"]], mem.map || "", "map", "Field view") : view?.options?.length > 1 ? tabs(view.options, mem.inn || last(view.options)[0], "inn", "Innings") : ""}
    <div class="stage" data-key="art-${showXi ? "xi" : "f"}">${f.art}</div>
    ${flat && g.sport !== "baseball" && g.sport !== "football" ? html`<div class="ends"><span><i style="background:${L.ink}"></i>${L.name} attack right</span><span>${R.name} attack left<i style="background:${R.ink}"></i></span></div>` : ""}
    <div class="cap" data-key="cap"><p class="cap-t"><b>${f.title}</b>${f.when ? html`<span class="soft">${f.when}</span>` : ""}</p>${f.side ? html`<p class="soft">${f.side}</p>` : ""}${f.text ? html`<p class="cap-x">${f.text}</p>` : ""}</div>
    ${!showXi && max > 2 ? html`<div class="replay" data-key="replay"><button type="button" class="round" data-act="field-play" aria-label="${mem.playing ? "Pause the replay" : "Replay the game"}">${mem.playing ? icon.pause : icon.play}</button>
      <input type="range" data-scrub min="0" max="${max}" step="1" value="${at ?? max}" aria-label="Replay the game" aria-valuetext="${f.when || "Now"}" style="--f:${((at ?? max) / max) * 100}%">
      ${at === null ? html`<span class="rp-l">${live ? html`<span class="pulse"></span>Live` : "Replay"}</span>` : html`<button type="button" class="rp-l now" data-act="field-now">${live ? "Go live" : "Done"}</button>`}</div>${at !== null && tally ? html`<p class="tally num" data-key="tally">${tally}</p>` : ""}` : ""}
  </section>`;
}

/* ---- golf: the course, with the leaders where they are now ---- */
export function golfField(ev, s, open) {
  const cur = (r) => last(r.rounds.filter((x) => x.holes.length));
  const withCards = s.rows.filter((r) => cur(r)); if (!withCards.length) return "";
  const live = s.state === "in", round = Math.max(...withCards.map((r) => cur(r).n));
  const rel = (h) => (h.d === "E" ? 0 : Number(h.d));
  const chosen = s.rows.find((r) => open && (r.id === open.replace(/^p/, "") || r.name === open)) || (live ? null : s.rows[0]);
  const holes = Array.from({ length: 18 }, (_, i) => { const n = i + 1, v = withCards.flatMap((r) => cur(r).n === round ? cur(r).holes.filter((h) => h.n === n) : []).map(rel).filter((x) => !Number.isNaN(x));
    const mine = chosen && cur(chosen)?.holes.find((h) => h.n === n); return { n, avg: v.length > 4 ? v.reduce((a, b) => a + b, 0) / v.length : null, mark: mine ? rel(mine) || 0 : 0 }; });
  const on = {}, players = [];
  if (live) for (const r of [...withCards.slice(0, 8), ...withCards.slice(8).filter((x) => isFollowed(ev.lg, x.id))]) {
    const c = cur(r); if (c.holes.length >= 18) continue;
    const set = new Set(c.holes.map((h) => h.n)); let n = set.has(1) || !set.has(10) ? 1 : 10; while (set.has(n)) n = (n % 18) + 1;
    on[n] = on[n] || 0; if (on[n] < 6) players.push({ hole: n, k: on[n]++, pos: r.pos.replace("T", ""), mine: isFollowed(ev.lg, r.id) });
  }
  const ranked = holes.filter((h) => h.avg != null).sort((a, b) => b.avg - a.avg), sign = (v) => `${v > 0 ? "+" : ""}${v.toFixed(2)}`;
  return html`<section class="panel fieldbox" data-key="field"><div class="stage">${course({ holes, players })}</div>
    <div class="cap"><p class="cap-t"><b>${players.length ? "Leaders on the course" : chosen ? `${chosen.name}, round ${cur(chosen).n}` : `Round ${round}`}</b><span class="soft">Round ${round}</span></p>
    ${ranked.length > 1 ? html`<p class="cap-x">Hole ${ranked[0].n} is playing hardest (${sign(ranked[0].avg)}). Hole ${last(ranked).n} is easiest (${sign(last(ranked).avg)}).</p>` : ""}
    <p class="soft">Green holes are playing easy, red ones hard. ${players.length ? "Numbers are places on the leaderboard. " : ""}${chosen ? "Tap another player to see their round." : "Tap a player to see their round."}</p></div></section>`;
}

/* ---- Formula 1: the real circuit, cars in running order ---- */
export function raceField(ev, s) {
  const pts = circuit(ev.venue, ev.city); if (!pts) return "";
  const live = s.state === "in", cars = s.state === "pre" ? [] : s.rows.slice(0, 22).map((r, i) => ({ i, id: r.id, pos: r.pos, mine: isFollowed(ev.lg, r.id) }));
  return html`<section class="panel fieldbox" data-key="field"><div class="stage">${track(pts, cars, live)}</div>
    <div class="cap"><p class="cap-t"><b>${ev.venue}</b><span class="soft">${s.name}</span></p>
    ${cars.length ? html`<p class="cap-x">${s.rows.slice(0, 3).map((r) => r.name).join(", ")}</p><p class="soft">${live ? "Cars are in running order. Gaps are not to scale." : "Finishing order, from the line back."}</p>` : ""}</div></section>`;
}
