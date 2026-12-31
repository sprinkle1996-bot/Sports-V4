// Drawings: win probability, football field, bases, shot chart, rink.
import { html, raw } from "./util.js";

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
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Win probability through the game, ending at ${Math.round(last * 100)} percent for ${home.name}">
        <defs><clipPath id="wp-h"><rect width="${W}" height="${H / 2}"/></clipPath><clipPath id="wp-a"><rect y="${H / 2}" width="${W}" height="${H / 2}"/></clipPath></defs>
        <path d="${line}L${W} ${H / 2}L0 ${H / 2}Z" fill="${homeInk}" opacity=".28" clip-path="url(#wp-h)"/>
        <path d="${line}L${W} ${H / 2}L0 ${H / 2}Z" fill="${awayInk}" opacity=".28" clip-path="url(#wp-a)"/>
        ${marks.map(([m]) => html`<path class="wp-q" d="M${m.toFixed(1)} 0V${H}"/>`)}
        <path class="wp-mid" d="M0 ${H / 2}H${W}"/>
        <path d="${line}" fill="none" stroke="${homeInk}" stroke-width="2.5" vector-effect="non-scaling-stroke" clip-path="url(#wp-h)"/>
        <path d="${line}" fill="none" stroke="${awayInk}" stroke-width="2.5" vector-effect="non-scaling-stroke" clip-path="url(#wp-a)"/>
        <path class="wp-cur" data-wp-cur d="M-9 0V${H}" vector-effect="non-scaling-stroke"/>
      </svg>
      <div class="wp-names"><span>${home.abbr} winning</span><span>${away.abbr} winning</span></div>
      <p class="wp-play" data-wp-play>Drag across the chart to replay the game.</p>
    </div>`;
}

/* ---- football field ---- yardLine runs 0 (home goal) to 100 (away goal) */
export function gridiron({ ball, start, toGain, home, away, homeInk, awayInk, homeHas }) {
  const X = (y) => 40 + (y / 100) * 520;
  const lines = [];
  for (let y = 10; y < 100; y += 10) lines.push(y);
  const dir = homeHas ? 1 : -1;
  return html`
    <svg class="field-svg" viewBox="0 0 600 150" role="img" aria-label="Ball position on the field">
      <rect class="turf" width="600" height="150"/>
      <rect width="40" height="150" fill="${homeInk}"/><rect x="560" width="40" height="150" fill="${awayInk}"/>
      <text class="ez" transform="translate(26 75) rotate(-90)">${home.abbr}</text><text class="ez" transform="translate(574 75) rotate(90)">${away.abbr}</text>
      ${lines.map((y) => html`<path class="yd" d="M${X(y)} 0V150"/><text class="yn" x="${X(y)}" y="138">${y > 50 ? 100 - y : y}</text>`)}
      ${start != null && start !== ball ? html`<path d="M${X(start)} 75H${X(ball)}" stroke="#fff" stroke-width="7" opacity=".55"/>` : ""}
      ${toGain != null ? html`<path d="M${X(toGain)} 0V150" stroke="#ffd447" stroke-width="3"/>` : ""}
      <path d="M${X(ball) + dir * 18} 75l${-dir * 9} -7v14z" fill="#fff"/>
      <ellipse cx="${X(ball)}" cy="75" rx="10" ry="6.5" fill="#8a4a22" stroke="#fff" stroke-width="2"/>
    </svg>`;
}

/* ---- bases and count ---- */
export function diamond(s) {
  const base = (x, y, on) => `<rect x="${x - 13}" y="${y - 13}" width="26" height="26" transform="rotate(45 ${x} ${y})" class="base${on ? " on" : ""}"/>`;
  const lamps = (label, n, max, cls) => html`<div class="lamps"><span>${label}</span>${Array.from({ length: max }, (_, i) => html`<i class="${i < (n || 0) ? cls : ""}"></i>`)}</div>`;
  return html`<div class="bases"><svg viewBox="0 0 140 96" role="img" aria-label="Runners on base">${raw(base(110, 62, s.on[0]) + base(70, 24, s.on[1]) + base(30, 62, s.on[2]))}</svg>
    <div>${lamps("Balls", s.balls, 3, "green")}${lamps("Strikes", s.strikes, 2, "red")}${lamps("Outs", s.outs, 2, "red")}</div></div>`;
}

/* ---- half-court shot chart ---- ESPN gives feet: x 0-50 across, y from the rim */
export function shotChart(shots, color) {
  return html`
    <svg class="court" viewBox="0 0 500 400" role="img" aria-label="${shots.filter((s) => s.made).length} of ${shots.length} shots made">
      <path class="ct" d="M1 1H499V399H1zM170 1V190H330V1M190 190a60 60 0 0 0 120 0M30 1V140A237 237 0 0 0 470 140V1M220 40H280"/><circle class="ct" cx="250" cy="52" r="8"/>
      ${shots.map((s) => { const x = s.x * 10, y = Math.min(392, 52 + s.y * 10); return s.made ? html`<circle cx="${x}" cy="${y}" r="7.5" fill="${color}"/>` : html`<path d="M${x - 5.5} ${y - 5.5}l11 11m0 -11l-11 11" stroke="${color}" stroke-width="2.4" opacity=".6"/>`; })}
    </svg>`;
}

/* ---- rink ---- ESPN gives feet from centre ice: x -100..100, y -42..42 */
export function rink(shots, homeInk, awayInk) {
  return html`
    <svg class="rink" viewBox="-101 -43.5 202 87" role="img" aria-label="Shots and goals on the ice">
      <rect class="ice" x="-100" y="-42.5" width="200" height="85" rx="28"/>
      <path class="ln-r" d="M0 -42.5V42.5M-89 -39V39M89 -39V39"/><path class="ln-b" d="M-25 -42.5V42.5M25 -42.5V42.5"/><circle class="ln-b" r="15"/>
      <g class="ln-r"><circle cx="-69" cy="-22" r="15"/><circle cx="-69" cy="22" r="15"/><circle cx="69" cy="-22" r="15"/><circle cx="69" cy="22" r="15"/></g>
      ${shots.filter((s) => !s.goal).map((s) => html`<circle cx="${s.x}" cy="${-s.y}" r="1.5" fill="none" stroke="${s.home ? homeInk : awayInk}" stroke-width=".9"/>`)}
      ${shots.filter((s) => s.goal).map((s) => html`<circle cx="${s.x}" cy="${-s.y}" r="3" fill="${s.home ? homeInk : awayInk}" stroke="#fff" stroke-width=".8"/>`)}
    </svg>`;
}
