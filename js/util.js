// Small helpers shared by every view. No dependencies.

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }

export const esc = (v) => String(v ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const out = (v) => {
  if (v === null || v === undefined || v === false || v === true) return "";
  if (Array.isArray(v)) return v.map(out).join("");
  return v instanceof Raw ? v.s : esc(v);
};

// Tagged template that escapes every interpolated value unless it is
// itself html`` or raw(). Feed text can never become markup by accident.
export const html = (parts, ...vals) =>
  new Raw(parts.reduce((acc, p, i) => acc + p + (i < vals.length ? out(vals[i]) : ""), ""));
export const raw = (s) => new Raw(String(s ?? ""));

// Only web addresses are allowed into src/href.
export const safeUrl = (u) => {
  if (typeof u !== "string" || !u) return "";
  const s = u.trim().replace(/^http:\/\//i, "https://").replace(/^\/\//, "https://");
  return /^https:\/\//i.test(s) ? s : "";
};

/* ---- dates ---- */
const pad = (n) => String(n).padStart(2, "0");
export const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
export const fromYmd = (s) => new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), 12);
export const addDays = (s, n) => { const d = fromYmd(s); d.setDate(d.getDate() + n); return ymd(d); };

// A sports day ends at 4 a.m., not midnight, so a West Coast game that
// is still going at 12:30 stays on the board.
export const sportsToday = (now = new Date()) => ymd(new Date(now.getTime() - 4 * 3600e3));

const fmt = (o) => { const f = new Intl.DateTimeFormat("en-US", o); return (d) => f.format(new Date(d)); };
export const clockTime = fmt({ hour: "numeric", minute: "2-digit" });
export const dayLong = fmt({ weekday: "long", month: "long", day: "numeric" });
export const dayShort = fmt({ weekday: "short", month: "short", day: "numeric" });
export const weekday = fmt({ weekday: "short" });
export const monthDay = fmt({ month: "short", day: "numeric" });

export const relDay = (s, today = sportsToday()) => {
  if (s === today) return "Today";
  if (s === addDays(today, -1)) return "Yesterday";
  if (s === addDays(today, 1)) return "Tomorrow";
  return weekday(fromYmd(s));
};

export const ago = (iso, now = Date.now()) => {
  const t = Date.parse(iso); if (!t) return "";
  const m = Math.max(0, Math.round((now - t) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  return d < 7 ? `${d} day${d === 1 ? "" : "s"} ago` : monthDay(t);
};

/* ---- colour ---- */
const toRgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [lum(toRgb(a)), lum(toRgb(b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
// A team colour that can actually be seen on the given surface.
export const teamInk = (color, alt, surface) => {
  const ok = [color, alt].map((c) => String(c || "").replace("#", "")).filter((c) => /^[0-9a-f]{6}$/i.test(c));
  for (const c of ok) if (contrast(c, surface) >= 3) return `#${c}`;
  const toward = lum(toRgb(surface)) > 0.4 ? 0 : 255;
  let rgb = toRgb(ok[0] || "777777");
  for (let i = 0; i < 12; i++) {
    rgb = rgb.map((v) => Math.round(v + (toward - v) * 0.18));
    const hex = rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
    if (contrast(hex, surface) >= 3) return `#${hex}`;
  }
  return toward ? "#ffffff" : "#000000";
};

// A team colour turned into a background: same hue, deep enough for white text.
const toHsl = ([r, g, b]) => {
  r /= 255; g /= 255; b /= 255;
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
  if (!d) return [0, 0, l];
  const h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
};
const fromHsl = (h, s, l) => {
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, "0")).join("");
};
const clean = (c) => { const x = String(c || "").replace("#", ""); return /^[0-9a-f]{6}$/i.test(x) ? x : ""; };
const vivid = (c) => { const [, s, l] = toHsl(toRgb(c)); return s > 0.22 && l > 0.07 && l < 0.93; };
const GREY = "3a404c";
export function deep(color) {
  const c = clean(color); if (!c || !vivid(c)) return `#${GREY}`;
  let [h, s, l] = toHsl(toRgb(c));
  s = Math.min(s, 0.86); l = Math.min(0.42, Math.max(0.2, l));
  let hex = fromHsl(h, s, l);
  while (contrast(hex, "ffffff") < 7.2 && l > 0.08) { l -= 0.01; hex = fromHsl(h, s, l); }
  return `#${hex}`;
}
const hueGap = (a, b) => { const x = Math.abs(toHsl(toRgb(a))[0] - toHsl(toRgb(b))[0]); return Math.min(x, 360 - x); };
// Two backgrounds that can be told apart, even when both teams wear red.
export function washes(a, b) {
  const choose = (t) => [t?.color, t?.alt].map(clean).filter((c) => c && vivid(c));
  const [A, B] = [choose(a), choose(b)];
  const first = A[0] || "";
  const second = B.find((c) => !first || hueGap(c, first) > 22) || "";
  if (second || !B[0]) return [deep(first), deep(second)];
  const other = A.find((c) => hueGap(c, B[0]) > 22);
  return other ? [deep(other), deep(B[0])] : [deep(first), `#${GREY}`];
}

/* ---- DOM patching ----
   Live updates patch the page in place, so scroll positions, an open
   drive, or a playing clip survive every refresh. */
const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute("data-key") : null);

function patchNode(from, to) {
  if (from.nodeType === 3) { if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue; return; }
  if (from.nodeType !== 1) return;
  if (from.isEqualNode(to)) return;
  if (from.tagName === "VIDEO") return;
  const flips = from.hasAttribute("data-flip") && from.textContent !== to.textContent && from.textContent.trim() !== "";
  const keepOpen = from.tagName === "DETAILS";
  for (const a of [...from.attributes]) {
    if (keepOpen && a.name === "open") continue;
    if (!to.hasAttribute(a.name)) from.removeAttribute(a.name);
  }
  for (const a of to.attributes) {
    if (keepOpen && a.name === "open") continue;
    if (from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value);
  }
  if (from.tagName === "INPUT") { if (from.type === "range") from.value = to.getAttribute("value"); return; }
  patchChildren(from, to);
  if (from.tagName === "SELECT") { const on = from.querySelector("option[selected]"); if (on) from.value = on.value; }
  if (flips) { from.classList.remove("flip"); void from.offsetWidth; from.classList.add("flip"); }
}

function patchChildren(from, to) {
  const keyed = new Map();
  for (const c of from.childNodes) { const k = keyOf(c); if (k) keyed.set(k, c); }
  let cur = from.firstChild;
  for (const next of [...to.childNodes]) {
    const k = keyOf(next);
    let match = null;
    if (k) match = keyed.get(k) || null;
    else {
      let probe = cur;
      while (probe && keyOf(probe)) probe = probe.nextSibling;
      if (probe && probe.nodeType === next.nodeType && probe.nodeName === next.nodeName) match = probe;
    }
    if (match) {
      if (k) keyed.delete(k);
      if (match !== cur) from.insertBefore(match, cur); else cur = cur.nextSibling;
      patchNode(match, next);
    } else {
      from.insertBefore(next, cur);
    }
  }
  while (cur) { const n = cur.nextSibling; cur.remove(); cur = n; }
}

export function patch(el, content) {
  const t = document.createElement("template");
  t.innerHTML = String(content);
  patchChildren(el, t.content);
}
