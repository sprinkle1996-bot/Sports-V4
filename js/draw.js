// Drawings. Every playing surface shares one style: white lines on the two
// teams' colours, with the left-hand team always attacking to the right.
import { html, raw } from "./util.js";
import { TRACKS } from "./tracks.js";

const f1 = (n) => Number(n).toFixed(1);
const svg = (cls, w, h, label, body) => html`<svg class="fv ${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
// The ring that marks where things are happening.
const beacon = (x, y, r = 5, cls = "") => html`<g class="beacon ${cls}"><circle class="ring" cx="${f1(x)}" cy="${f1(y)}" r="${r}"/><circle class="core" cx="${f1(x)}" cy="${f1(y)}" r="${r}"/></g>`;

/* ---- win probability ---- */
export function winProb(points, home, away, homeInk, awayInk, over) {
  if (points.length < 8) return "";
  const W = 600, H = 150, n = points.length - 1;
  const x = (i) => (i / n) * W, y = (p) => H - p * H;
  const step = Math.max(1, Math.floor(points.length / 300));
  const pts = points.map((p, i) => [x(i), y(p.p)]).filter((_, i) => i % step === 0 || i === n);
  const line = pts.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`).join("");
  const marks = [];
  points.forEach((p, i) => { if (i && p.period && p.period !== points[i - 1].period) marks.push([x(i), p.period]); });
  const last = points[n].p, homeUp = last >= 0.5;
  return html`
    <div class="wp" data-wp data-key="wp">
      <div class="wp-top"><strong class="wp-pct" data-wp-pct>${homeUp ? home.name : away.name} ${Math.round((homeUp ? last : 1 - last) * 100)}%</strong><span class="wp-when" data-wp-when>${over ? "At the end" : "Right now"}</span></div>
      <div class="wp-box"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Win probability through the game, ending at ${Math.round(last * 100)} percent for ${home.name}">
        <defs><clipPath id="wp-h"><rect width="${W}" height="${H / 2}"/></clipPath><clipPath id="wp-a"><rect y="${H / 2}" width="${W}" height="${H / 2}"/></clipPath></defs>
        <path d="${line}L${W} ${H / 2}L0 ${H / 2}Z" fill="${homeInk}" opacity=".35" clip-path="url(#wp-h)"/>
        <path d="${line}L${W} ${H / 2}L0 ${H / 2}Z" fill="${awayInk}" opacity=".35" clip-path="url(#wp-a)"/>
        ${marks.map(([m]) => html`<path class="wp-q" d="M${m.toFixed(1)} 0V${H}"/>`)}
        <path class="wp-mid" d="M0 ${H / 2}H${W}"/>
        <path d="${line}" fill="none" stroke="${homeInk}" stroke-width="2.5" vector-effect="non-scaling-stroke" clip-path="url(#wp-h)"/>
        <path d="${line}" fill="none" stroke="${awayInk}" stroke-width="2.5" vector-effect="non-scaling-stroke" clip-path="url(#wp-a)"/>
        <path class="wp-cur" data-wp-cur d="M-9 0V${H}" vector-effect="non-scaling-stroke"/>
      </svg><div class="wp-names"><span>${home.abbr} winning</span><span>${away.abbr} winning</span></div></div>
      <p class="wp-play" data-wp-play>Drag across the chart to replay the game.</p>
    </div>`;
}

/* ---- football ---- yard runs 0 (home goal) to 100 (away goal); the away end zone is on the left */
const FX = (yard) => 27 + ((100 - yard) / 100) * 306;
const turf = (h, away, home) => {
  const lines = Array.from({ length: 9 }, (_, i) => (i + 1) * 10);
  return html`
    ${[0, 2, 4, 6, 8].map((i) => html`<rect class="mow" x="${f1(FX(100 - i * 10))}" width="30.6" height="${h}"/>`)}
    <rect width="27" height="${h}" fill="${away.wash}"/><rect x="333" width="27" height="${h}" fill="${home.wash}"/>
    <text class="ez" transform="translate(14 ${h / 2}) rotate(-90)">${away.abbr}</text><text class="ez" transform="translate(346 ${h / 2}) rotate(90)">${home.abbr}</text>
    <path class="fl strong" d="M27 0V${h}M333 0V${h}"/><path class="fl" d="${lines.map((y) => `M${f1(FX(y))} 0V${h}`).join("")}"/>
    ${lines.map((y) => html`<text class="yn" x="${f1(FX(y))}" y="${h - 7}">${y > 50 ? 100 - y : y}</text>`)}`;
};
export function gridiron({ away, home, plays, ball, toGain, homeHas, ink }) {
  const H = 150, mid = 68, dir = homeHas ? -1 : 1;
  const hash = Array.from({ length: 49 }, (_, i) => FX((i + 1) * 2)).map((x) => `M${f1(x)} 50v4M${f1(x)} 82v4`).join("");
  const seg = (p, i) => {
    const a = FX(p.from), b = FX(p.to), last = i === plays.length - 1, up = p.air ? Math.min(46, 12 + Math.abs(b - a) * 0.4) : 0;
    return html`<path class="dr ${last ? "last" : ""} ${p.kick ? "kick" : ""}" d="M${f1(a)} ${mid}Q${f1((a + b) / 2)} ${f1(mid - up * 2)} ${f1(b)} ${mid}" stroke="${last ? "#fff" : ink}"/>${last ? "" : html`<circle cx="${f1(b)}" cy="${mid}" r="2.6" fill="${ink}"/>`}`;
  };
  return svg("grass", 360, H, "Where the ball is on the field", html`${turf(H, away, home)}<path class="fl" d="${hash}"/>
    ${plays.length ? html`<path class="los" d="M${f1(FX(plays[0].from))} 24V112"/>` : ""}
    ${toGain != null ? html`<path class="gain" d="M${f1(FX(toGain))} 0V${H}"/>` : ""}
    ${plays.map(seg)}
    <path class="arrow" d="M${f1(FX(ball) + dir * 13)} ${mid - 5}l${dir * 6} 5l${-dir * 6} 5"/>${beacon(FX(ball), mid, 6, "ball")}`);
}
// Every drive of the game, one bar each, on the same field.
export function driveChart({ away, home, drives }) {
  const row = Math.min(11, Math.max(6.5, 190 / drives.length)), H = Math.round(drives.length * row + 34);
  return svg("grass", 360, H, `${drives.length} drives on the field`, html`${turf(H, away, home)}
    ${drives.map((d, i) => { const y = 10 + i * row, a = FX(d.from), b = FX(d.to); return html`<path d="M${f1(a)} ${f1(y)}H${f1(b)}" stroke="${d.ink}" stroke-width="${f1(row * 0.5)}" stroke-linecap="round" opacity="${d.score ? 1 : 0.55}"/>${d.score ? html`<circle cx="${f1(b)}" cy="${f1(y)}" r="${f1(row * 0.42)}" fill="#fff" stroke="${d.ink}" stroke-width="1.5"/>` : ""}`; })}`);
}

/* ---- basketball ---- ESPN gives feet: x 0 to 50 across, y out from the rim */
export function hardwood({ shots, now, college, left, right }) {
  const s = 3.72, ox = 5, oy = 5, X = (ft) => f1(ox + ft * s), Y = (ft) => f1(oy + ft * s);
  const r3 = college ? 22.15 : 23.75, c3 = college ? 21.65 : 22, dx = Math.sqrt(r3 * r3 - c3 * c3), lane = college ? 6 : 8;
  const end = (m) => { // m = 0 left basket, 1 right basket
    const e = (ft) => X(m ? 94 - ft : ft), sw = m ? 0 : 1;
    return `M${e(0)} ${Y(25 - c3)}H${e(5.25 + dx)}A${f1(r3 * s)} ${f1(r3 * s)} 0 0 ${sw} ${e(5.25 + dx)} ${Y(25 + c3)}H${e(0)}M${e(0)} ${Y(25 - lane)}H${e(19)}V${Y(25 + lane)}H${e(0)}M${e(19)} ${Y(19)}A${f1(6 * s)} ${f1(6 * s)} 0 0 ${sw} ${e(19)} ${Y(31)}M${e(4)} ${Y(22)}V${Y(28)}`;
  };
  // The left team shoots at the right-hand basket.
  const at = (p) => (p.left ? [94 - 5.25 - p.y, 50 - p.x] : [5.25 + p.y, p.x]);
  const pt = (p) => { const [a, b] = at(p); return [ox + Math.min(93, Math.max(1, a)) * s, oy + Math.min(49, Math.max(1, b)) * s]; };
  const cur = now && pt(now), rim = now && [ox + (now.left ? 88.75 : 5.25) * s, oy + 25 * s];
  return svg("court", 360, 196, `${shots.filter((p) => p.made).length} of ${shots.length} shots made`, html`
    <rect class="lane" x="${X(0)}" y="${Y(25 - lane)}" width="${f1(19 * s)}" height="${f1(lane * 2 * s)}" fill="${left.wash}"/><rect class="lane" x="${X(75)}" y="${Y(25 - lane)}" width="${f1(19 * s)}" height="${f1(lane * 2 * s)}" fill="${right.wash}"/>
    <rect class="fl strong" x="${X(0)}" y="${Y(0)}" width="${f1(94 * s)}" height="${f1(50 * s)}" rx="2"/><path class="fl" d="M${X(47)} ${Y(0)}V${Y(50)}${end(0)}${end(1)}"/><circle class="fl" cx="${X(47)}" cy="${Y(25)}" r="${f1(6 * s)}"/>
    <circle class="hoop" cx="${X(5.25)}" cy="${Y(25)}" r="3"/><circle class="hoop" cx="${X(88.75)}" cy="${Y(25)}" r="3"/>
    ${shots.filter((p) => !p.made).map((p) => { const [a, b] = pt(p); return html`<circle class="miss" cx="${f1(a)}" cy="${f1(b)}" r="2.6"/>`; })}
    ${shots.filter((p) => p.made).map((p) => { const [a, b] = pt(p); return html`<circle class="hit" cx="${f1(a)}" cy="${f1(b)}" r="3.6" fill="${p.left ? left.ink : right.ink}"/>`; })}
    ${cur ? html`<path class="flight ${now.made ? "" : "off"}" d="M${f1(cur[0])} ${f1(cur[1])}Q${f1((cur[0] + rim[0]) / 2)} ${f1(Math.min(cur[1], rim[1]) - 26)} ${f1(rim[0])} ${f1(rim[1])}"/>${beacon(cur[0], cur[1], 5)}` : ""}`);
}
// One team's shots on a half court, for the Stats tab.
export function shotChart(shots, color) {
  return html`
    <svg class="fv court half" viewBox="0 0 500 400" role="img" aria-label="${shots.filter((s) => s.made).length} of ${shots.length} shots made">
      <path class="fl" d="M1 1H499V399H1zM170 1V190H330V1M190 190a60 60 0 0 0 120 0M30 1V140A237 237 0 0 0 470 140V1M220 40H280"/><circle class="hoop" cx="250" cy="52" r="8"/>
      ${shots.map((s) => { const x = s.x * 10, y = Math.min(392, 52 + s.y * 10); return s.made ? html`<circle cx="${x}" cy="${y}" r="7.5" fill="${color}"/>` : html`<path class="cross" d="M${x - 5.5} ${y - 5.5}l11 11m0 -11l-11 11"/>`; })}
    </svg>`;
}

/* ---- hockey ---- feet from centre ice, already turned so the left team attacks right */
export function rink({ shots, now, left, right }) {
  const s = 1.76, X = (x) => f1(180 + x * s), Y = (y) => f1(79 - y * s);
  const spots = [[-69, 22], [-69, -22], [69, 22], [69, -22]];
  return svg("ice", 360, 158, "Shots and goals on the ice", html`
    <rect class="fl strong" x="4" y="4.2" width="352" height="149.6" rx="49"/>
    <rect x="${X(-89)}" y="48" width="112.6" height="62" fill="${left.wash}" class="zone"/><rect x="${X(25)}" y="48" width="112.6" height="62" fill="${right.wash}" class="zone"/>
    <path class="ln-red" d="M180 4V154"/><path class="ln-red thin" d="M${X(-89)} 12V146M${X(89)} 12V146"/><path class="ln-blue" d="M${X(-25)} 4V154M${X(25)} 4V154"/>
    <circle class="fl" cx="180" cy="79" r="${15 * s}"/>${spots.map(([x, y]) => html`<circle class="fl" cx="${X(x)}" cy="${Y(y)}" r="${15 * s}"/><circle class="dot" cx="${X(x)}" cy="${Y(y)}" r="2"/>`)}
    <path class="fl" d="M${X(-89)} 72a8 8 0 0 1 0 14M${X(89)} 72a8 8 0 0 0 0 14"/>
    ${shots.filter((p) => !p.goal).map((p) => html`<circle class="try" cx="${X(p.x)}" cy="${Y(p.y)}" r="2.8" stroke="${p.left ? left.ink : right.ink}"/>`)}
    ${shots.filter((p) => p.goal).map((p) => html`<circle class="goal" cx="${X(p.x)}" cy="${Y(p.y)}" r="5.2" fill="${p.left ? left.ink : right.ink}"/>`)}
    ${now ? html`${now.shot ? html`<path class="flight ${now.goal ? "" : "off"}" d="M${X(now.x)} ${Y(now.y)}L${X(now.left ? 89 : -89)} 79"/>` : ""}${beacon(+X(now.x), +Y(now.y), 5)}` : ""}`);
}

/* ---- soccer ---- per cent of the pitch, seen from the attacking team */
const PX = (e) => 4 + (e.left ? e.x : 100 - e.x) * 3.52, PY = (e) => 4 + (e.left ? 100 - e.y : e.y) * 2.28;
const box = (l) => { const x = (m) => f1(l ? 4 + m * 3.352 : 356 - m * 3.352), sw = l ? 1 : 0; return `M${x(0)} 50.4H${x(16.5)}V185.6H${x(0)}M${x(0)} 87.3H${x(5.5)}V148.7H${x(0)}M${x(16.5)} 93.5A30.7 30.7 0 0 ${sw} ${x(16.5)} 142.5M${x(0)} 105.7h${l ? -3 : 3}v24.6H${x(0)}`; };
export function pitch({ events, now, left, right }) {
  const end = (e) => (e.x2 != null ? [PX({ ...e, x: e.x2 }), PY({ ...e, y: e.y2 })] : null);
  const mark = (e) => { const c = e.left ? left.ink : right.ink; return e.goal ? html`<circle class="goal" cx="${f1(PX(e))}" cy="${f1(PY(e))}" r="5.4" fill="${c}"/>` : html`<circle class="try" cx="${f1(PX(e))}" cy="${f1(PY(e))}" r="3.1" stroke="${c}"/>`; };
  const to = now && end(now);
  return svg("grass", 360, 236, "Shots and goals on the pitch", html`
    ${[0, 2, 4, 6, 8].map((i) => html`<rect class="mow" x="${f1(4 + i * 35.2)}" y="4" width="35.2" height="228"/>`)}
    <rect class="fl strong" x="4" y="4" width="352" height="228" rx="2"/><path class="fl" d="M180 4V232${box(1)}${box(0)}"/><circle class="fl" cx="180" cy="118" r="30.7"/><circle class="dot" cx="180" cy="118" r="2"/>
    ${events.filter((e) => e.goal).map((e) => { const t = end(e); return t ? html`<path class="trace" d="M${f1(PX(e))} ${f1(PY(e))}L${f1(t[0])} ${f1(t[1])}" stroke="${e.left ? left.ink : right.ink}"/>` : ""; })}
    ${events.filter((e) => e.shot && !e.goal).map(mark)}${events.filter((e) => e.goal).map(mark)}
    ${now ? html`${to ? html`<path class="flight ${now.goal ? "" : "off"}" d="M${f1(PX(now))} ${f1(PY(now))}L${f1(to[0])} ${f1(to[1])}"/>` : ""}${beacon(PX(now), PY(now), 5)}` : ""}`);
}
// Both starting elevens in formation: the first team fills the top half.
export function lineups(sides) {
  const H = 560, half = H / 2;
  const man = (p, x, y, t) => html`<a href="${p.href}" class="man"><circle cx="${f1(x)}" cy="${f1(y)}" r="14" fill="${t.wash}" stroke="${t.ink}"/><text class="no" x="${f1(x)}" y="${f1(y + 4.6)}">${p.no}</text><text class="who" x="${f1(x)}" y="${f1(y + 27)}">${p.name.length > 13 ? `${p.name.slice(0, 12)}…` : p.name}</text>${p.goals ? html`<circle class="pin" cx="${f1(x + 12)}" cy="${f1(y - 11)}" r="7.5"/><text class="pin-t" x="${f1(x + 12)}" y="${f1(y - 7.6)}">${p.goals}</text>` : ""}${p.card ? html`<rect class="${p.card}" x="${f1(x - 18)}" y="${f1(y - 17)}" width="7" height="10" rx="1.5"/>` : ""}</a>`;
  return svg("grass tall", 360, H, "Starting lineups", html`
    ${[0, 2, 4, 6, 8].map((i) => html`<rect class="mow" x="4" y="${f1(4 + i * 55.2)}" width="352" height="55.2"/>`)}
    <rect class="fl strong" x="4" y="4" width="352" height="${H - 8}" rx="2"/><path class="fl" d="M4 ${half}H356M78 4V78H282V4M134 4V29H226V4M78 ${H - 4}V${H - 78}H282V${H - 4}M134 ${H - 4}V${H - 29}H226V${H - 4}"/><circle class="fl" cx="180" cy="${half}" r="42"/>
    ${sides.map((t, k) => t.lines.map((line, i) => line.map((p, j) => { const n = t.lines.length, d = 24 + (i / (n - 1)) * (half - 78); // depth from the team's own goal
      const x = 180 + (j - (line.length - 1) / 2) * Math.min(100, 340 / line.length) * (k ? 1 : -1); return man(p, x, k ? H - d - 20 : d, t); })))}`);
}

/* ---- baseball ---- ESPN's hit points use a 250-unit map with home plate near (125, 199), 2.5 feet a unit */
const HX = (h) => 120 + (h.x - 125) * 1.02, HY = (h) => 186 + (h.y - 199) * 1.02;
export function ballpark({ hits, now, on, ink }) {
  const bag = (x, y, full) => html`<rect class="bag ${full ? "on" : ""}" x="${x - 5.5}" y="${y - 5.5}" width="11" height="11" rx="1.5" transform="rotate(45 ${x} ${y})"/>`;
  return svg("grass park", 240, 200, on ? `Runners: ${["first", "second", "third"].filter((_, i) => on[i]).join(", ") || "none"}` : "Where the ball was hit", html`
    <path class="yard" d="M120 186L21 87Q120 -36 219 87Z"/><path class="track-w" d="M24 90Q120 -28 216 90"/>
    <path class="dirt" d="M120 190L80 150Q120 104 160 150Z"/><path class="diam" d="M120 186L148 158L120 130L92 158Z"/>
    <path class="fl strong" d="M120 186L21 87M120 186L219 87"/><path class="fl" d="M21 87Q120 -36 219 87"/><circle class="dot" cx="120" cy="160" r="2.6"/>
    ${hits.filter((h) => !h.hit).map((h) => html`<circle class="miss" cx="${f1(HX(h))}" cy="${f1(HY(h))}" r="2.6"/>`)}
    ${hits.filter((h) => h.hit).map((h) => html`<circle class="hit" cx="${f1(HX(h))}" cy="${f1(HY(h))}" r="4" fill="${h.ink}"/>`)}
    ${on ? html`${bag(148, 158, on[0])}${bag(120, 130, on[1])}${bag(92, 158, on[2])}` : html`${bag(148, 158)}${bag(120, 130)}${bag(92, 158)}`}
    <path class="plate-h" d="M116 184h8v4l-4 4l-4-4z"/>
    ${now ? html`<path class="flight" style="--c:${ink}" d="M120 186Q${f1((120 + HX(now)) / 2 + (HX(now) < 120 ? -14 : 14))} ${f1((186 + HY(now)) / 2 - 22)} ${f1(HX(now))} ${f1(HY(now))}"/>${beacon(HX(now), HY(now), 5)}` : ""}`);
}
// The current at-bat from the catcher's side of the plate.
export function strikeZone(pitches) {
  const X = (p) => Math.min(104, Math.max(8, 56 - ((p.x - 117) / 38.1) * 36)), Y = (p) => Math.min(140, Math.max(10, 142 - ((239 - p.y) / 27) * 29));
  return svg("zone-v", 112, 156, `${pitches.length} pitches this at-bat`, html`
    <rect class="fl strong" x="29" y="42" width="54" height="56" rx="1"/><path class="fl" d="M47 42V98M65 42V98M29 60.7H83M29 79.3H83"/><path class="fl" d="M38 148h36l-4 5H42z"/>
    ${pitches.map((p, i) => html`<g class="pt ${p.kind} ${i === pitches.length - 1 ? "last" : ""}"><circle cx="${f1(X(p))}" cy="${f1(Y(p))}" r="7.5"/><text x="${f1(X(p))}" y="${f1(Y(p) + 3.6)}">${i + 1}</text></g>`)}`);
}
export const lamps = (rows) => html`<div class="lamps">${rows.map(([label, n, max]) => html`<div aria-label="${n || 0} ${label}"><span>${label}</span>${Array.from({ length: max }, (_, i) => html`<i class="${i < (n || 0) ? "on" : ""}"></i>`)}</div>`)}</div>`;

/* ---- cricket ---- eight scoring zones, clockwise from fine leg, seen from behind the bowler */
export function oval({ zones, ink, balls }) {
  const max = Math.max(1, ...zones), C = [130, 122], R = 112;
  const pt = (deg, r = R) => { const a = (deg * Math.PI) / 180; return [C[0] + Math.sin(a) * r * 1.06, C[1] - Math.cos(a) * r]; };
  return svg("grass", 260, 244, `Runs by area: ${zones.join(", ")}`, html`
    <ellipse class="yard" cx="${C[0]}" cy="${C[1]}" rx="${f1(R * 1.06)}" ry="${R}"/>
    ${zones.map((z, i) => { const r = R * (0.34 + 0.62 * (z / max)), [x1, y1] = pt(i * 45, r), [x2, y2] = pt(i * 45 + 45, r), [tx, ty] = pt(i * 45 + 22.5, Math.max(R * 0.55, r - 16)); return z ? html`<path d="M${C[0]} ${C[1]}L${f1(x1)} ${f1(y1)}A${f1(r * 1.06)} ${f1(r)} 0 0 1 ${f1(x2)} ${f1(y2)}Z" fill="${ink}" opacity="${f1(0.25 + 0.6 * (z / max))}"/><text class="zn" x="${f1(tx)}" y="${f1(ty + 4)}">${z}</text>` : ""; })}
    <path class="fl" d="${Array.from({ length: 8 }, (_, i) => { const [x, y] = pt(i * 45); return `M${C[0]} ${C[1]}L${f1(x)} ${f1(y)}`; }).join("")}"/><ellipse class="fl strong" cx="${C[0]}" cy="${C[1]}" rx="${f1(R * 1.06)}" ry="${R}"/>
    <rect class="strip-c" x="${C[0] - 6}" y="${C[1] - 25}" width="12" height="50" rx="1.5"/><path class="stumps" d="M${C[0] - 4} ${C[1] - 20}h8M${C[0] - 4} ${C[1] + 20}h8"/>
    ${balls ? beacon(C[0], C[1] - 14, 4) : ""}`);
}

/* ---- golf ---- the 18 holes, how the field is playing them, and who is where */
export function course({ holes, players }) {
  const W = 38.6, spot = (n) => [7 + ((n - 1) % 9) * W + W / 2 - 1, n > 9 ? 128 : 0];
  const bend = (n) => ((n * 37) % 17) - 8;
  return svg("links", 360, 252, "The course, hole by hole", html`${holes.map((h) => { const [x, y] = spot(h.n), b = bend(h.n), tone = h.avg == null ? "" : h.avg > 0.12 ? "hard" : h.avg < -0.12 ? "easy" : "";
    return html`<g class="hole ${tone}"><path class="fair" d="M${f1(x)} ${y + 96}C${f1(x + b)} ${y + 74} ${f1(x - b)} ${y + 52} ${f1(x + b / 2)} ${y + 30}"/><circle class="green" cx="${f1(x + b / 2)}" cy="${y + 26}" r="9"/><path class="pin" d="M${f1(x + b / 2)} ${y + 27}V${y + 13}l7 3l-7 3"/><text class="hn" x="${f1(x)}" y="${y + 116}">${h.n}</text>${h.mark ? html`<text class="hm ${h.mark < 0 ? "under" : h.mark > 0 ? "over" : ""}" x="${f1(x + 12)}" y="${y + 92}">${h.mark > 0 ? `+${h.mark}` : h.mark}</text>` : ""}</g>`; })}
    ${players.map((p) => { const [x, y] = spot(p.hole); return html`<g class="at ${p.mine ? "mine" : ""}"><circle cx="${f1(x - 6 + (p.k % 2) * 13)}" cy="${y + 78 - Math.floor(p.k / 2) * 17}" r="8.4"/><text x="${f1(x - 6 + (p.k % 2) * 13)}" y="${y + 81.6 - Math.floor(p.k / 2) * 17}">${p.pos}</text></g>`; })}`);
}

/* ---- Formula 1 ---- */
const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function circuit(name, city) {
  const words = `${plain(name)} ${plain(city)}`;
  const hit = TRACKS.find(([w]) => w.split("|").some((x) => words.includes(x)));
  return hit ? hit[1].split(" ").map((p) => p.split(",").map(Number)) : null;
}
// Cars are spread evenly in running order; the feed has no GPS, so gaps are not real.
export function track(points, cars, live) {
  const cum = [0]; for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = cum[cum.length - 1];
  const at = (f) => { const d = (((f % 1) + 1) % 1) * total; let i = cum.findIndex((c) => c >= d); if (i < 1) i = 1; const k = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return [0, 1].map((j) => points[i - 1][j] + (points[i][j] - points[i - 1][j]) * k); };
  const d = `M${points.map((p) => p.join(" ")).join("L")}`, [sx, sy] = points[0], [nx, ny] = points[1], a = (Math.atan2(ny - sy, nx - sx) * 180) / Math.PI;
  const LAP = 80, go = live && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lead = live ? 0.985 : 0.97, gap = Math.min(0.046, 0.9 / Math.max(1, cars.length));
  return svg("track", 600, 360, "The circuit with cars in running order", html`
    <path class="tr-edge" d="${d}"/><path class="tr" d="${d}"/><path class="tr-line" d="${d}"/>
    <g transform="translate(${sx} ${sy}) rotate(${f1(a)})"><path class="grid-line" d="M0 -15V15"/><path class="tr-dir" d="M12 -26h18l-6 -5m6 5l-6 5"/></g>
    ${[...cars].reverse().map((c) => { const f = lead - c.i * gap, [x, y] = at(f), big = c.i < 3 || c.mine; return html`<g class="car ${c.i < 3 ? "top" : ""} ${c.mine ? "mine" : ""}" data-key="car-${c.id}" ${go ? "" : raw(`transform="translate(${f1(x)} ${f1(y)})"`)}><circle r="${big ? 15 : 9}"/>${big ? html`<text y="6">${c.pos}</text>` : ""}${go ? html`<animateMotion path="${d}" dur="${LAP}s" begin="${f1(-f * LAP)}s" repeatCount="indefinite"/>` : ""}</g>`; })}`);
}
