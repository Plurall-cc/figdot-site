// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// The same figure on a dark ground, or without colour. Dark: the charter's own dark colours (style.dark) when it has them; else its colours turned over in
// lightness, their hue kept, each one readable on the new ground, and the result says that it was worked out. Grey: what only a colour told apart is told apart
// by lightness, then by lines; what cannot be is said.
import { BLACK, WHITE, contrast, fromOklab, lab, mix, readableOn, toOklab } from "../color.mjs";
import { HATCH_TURN } from "../svg.mjs";
import { mergeTheme } from "../theme-core.mjs";

const isHex = v => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v), isDark = c => toOklab(c)[0] < 0.5;
const mapHex = (o, f) => (isHex(o) ? f(o) : Array.isArray(o) ? o.map(x => mapHex(x, f)) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, mapHex(v, f)])) : o);
// Two ramps joined at a neutral middle: on a dark ground the middle is the darkest and each end stands out; every step keeps its hue
export function nightDiverging(V, paper) {
  const half = (V.length - 1) / 2, low = toOklab(paper)[0] + 0.13;
  return V.map((c, i) => {
    const t = Math.abs(i - half) / half, [, a, b] = toOklab(c), own = Math.hypot(a, b), far = toOklab(V[i < half ? 0 : V.length - 1]).slice(1), dir = own > 0.01 ? [a, b] : far, z = Math.hypot(...dir) || 1, chroma = t === 0 ? own * 0.3 : 0.03 + 0.1 * t;
    return fromOklab([low + (0.84 - low) * t, ...dir.map(x => (x / z) * chroma)]);
  });
}
export function darkOf(T) {
  if (isDark(T.color.paper)) return { theme: T, how: "already" };
  if (T.dark) return { theme: { ...T, color: mergeTheme(T.color, T.dark.color ?? {}), data: mergeTheme(T.data, { ...(T.dark.color?.paper && T.data.diverging?.length > 2 ? { diverging: nightDiverging(T.data.diverging, T.dark.color.paper) } : {}), ...T.dark.data }), ...(T.dark.title ? { title: mergeTheme(T.title ?? {}, T.dark.title) } : {}) }, how: "charter" };
  const [il, ia, ib] = toOklab(T.color.ink), hue = Math.hypot(ia, ib) > 0.02 ? [ia, ib] : toOklab(T.color.accent).slice(1), z = Math.hypot(...hue) || 1, paper = fromOklab([Math.min(0.2, Math.max(0.17, il)), hue[0] / z * 0.018, hue[1] / z * 0.018]), pl = toOklab(paper)[0];
  // the lightness turned over, between the new ground and white
  const turn = c => { const [l, a, b] = toOklab(c); return c.toUpperCase() === T.color.paper.toUpperCase() ? paper : fromOklab([pl + (1 - l) * (0.98 - pl) / (1 - Math.min(il, 0.2)) * 0.98, a * 0.95, b * 0.95]); };
  const text = c => readableOn(turn(c), paper, 4.5), mark = c => readableOn(turn(c), paper, 3), C = T.color, D = T.data;
  const color = { ...mapHex(C, text), paper, line: mix(paper, WHITE, 0.24), line_soft: mix(paper, WHITE, 0.14), rule_bar: mark(C.rule_bar), ...(C.ink_4 ? { ink_4: readableOn(mix(paper, WHITE, 0.5), paper, 3.1) } : {}) };
  // a ramp goes from near the ground to far from it: on a dark ground, from dark to light
  const n = D.sequential.length, last = toOklab(mark(D.sequential[Math.floor(n * 0.6)])), ramp = D.sequential.map((c, i) => fromOklab([pl + 0.14 + (Math.max(last[0], 0.82) - pl - 0.14) * i / Math.max(1, n - 1), ...toOklab(c).slice(1).map((v, k) => (v * 0.6 + last[k + 1] * 0.4) * (0.75 + 0.25 * i / n))]));
  const swap = v => (v ? mapHex(v, c => (c.toUpperCase() === C.paper.toUpperCase() ? paper : mark(c))) : v);
  const data = { ...mapHex(D, mark), sequential: ramp, ...(D.diverging?.length > 2 ? { diverging: nightDiverging(D.diverging, paper) } : {}), muted: fromOklab([0.5, ...toOklab(D.muted).slice(1)]), highlight: mark(D.highlight), not_measured: swap(D.not_measured), not_classified: swap(D.not_classified), roles: D.roles ? { ...mapHex(D.roles, mark), hollow: swap(D.roles.hollow), main_pale: D.roles.main_pale ? mix(paper, mark(D.roles.main), 0.22) : undefined, main_light: mix(paper, mark(D.roles.main), 0.4), muted: fromOklab([0.5, ...toOklab(D.roles.muted).slice(1)]) } : undefined };
  if (D.accent_underline) data.accent_underline = { ...D.accent_underline, color: mix(paper, mark(D.accent ?? D.highlight), 0.45) };
  const title = T.title ? { ...T.title, ...(T.title.mark?.color ? { mark: { ...T.title.mark, color: T.title.mark.position === "under" ? mark(T.title.mark.color) : mix(paper, mark(D.accent ?? T.title.mark.color), 0.45) } } : {}), ...(T.title.eyebrow?.color ? { eyebrow: { ...T.title.eyebrow, color: text(T.title.eyebrow.color) } } : {}) } : T.title;
  return { theme: { ...T, color, data: JSON.parse(JSON.stringify(data)), title }, how: "worked out" };
}

// ---------- without colour ----------
const greyAt = L => { const y = L > 8 ? ((L + 16) / 116) ** 3 : L / 903.3, v = y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055, h = Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0"); return `#${h}${h}${h}`.toUpperCase(); };
export const greyOf = c => greyAt(lab(c)[0]);
const APART = 14, LINES = ["/", "\\", "-", "|"];
// legend: the entries of the figure, in order; paper; areas: the colours that fill a surface (a bar, a region), which can carry lines
export function greyPlan({ legend, paper, areas }) {
  const map = new Map(), notes = [], boxes = legend.filter(e => e.shape !== "line"), colours = [...new Set((boxes.length ? boxes : legend).map(e => (e.shape === "line" ? e.stroke : e.fill)).filter(c => c && c.toUpperCase() !== paper.toUpperCase()).map(c => c.toUpperCase()))];
  const L = colours.map(c => lab(c)[0]), close = colours.some((_, i) => colours.some((_, j) => j > i && Math.abs(L[i] - L[j]) < APART)), bg = lab(paper)[0], light = bg > 50;
  if (close && colours.length > 1) {
    const order = colours.map((c, i) => [c, L[i]]).sort((a, b) => a[1] - b[1]).map(([c]) => c), lo = light ? 22 : 45, hi = light ? 84 : 96, n = colours.length, wide = (hi - lo) / Math.max(1, n - 1) >= APART;
    if (wide) order.forEach((c, i) => map.set(c, { grey: greyAt(lo + (hi - lo) * i / (n - 1)) }));
    else if (order.every(c => areas.has(c))) { const flat = Math.ceil(n / 2); order.forEach((c, i) => map.set(c, i < flat ? { grey: greyAt(lo + (hi - lo) * i / Math.max(1, flat - 1)) } : { grey: greyAt(hi), lines: LINES[(i - flat) % LINES.length], step: 5 + 2.5 * Math.floor((i - flat) / LINES.length) })); notes.push("classes"); }
    else { order.forEach((c, i) => map.set(c, { grey: greyAt(lo + (hi - lo) * i / (n - 1)) })); notes.push("lost"); }
  }
  return { of: c => map.get(c.toUpperCase()) ?? { grey: greyOf(c) }, notes, changed: map.size > 0 };
}
// the image itself: every colour to its grey, every class that needs lines to its pattern
export function greySvg(svg, plan) {
  const defs = new Map(); let k = 0;
  const out = svg.replace(/ (fill|stroke)="(#[0-9a-fA-F]{6})"/g, (m, a, c) => { const g = plan.of(c); if (a === "fill" && g.lines) { const id = defs.get(c.toUpperCase())?.id ?? `lines-${++k}`; defs.set(c.toUpperCase(), { id, ...g }); return ` fill="url(#${id})"`; } return ` ${a}="${g.grey}"`; });
  if (!defs.size) return out;
  const tile = ({ id, grey, lines, step }) => { const s = step * Math.SQRT2, ink = contrast(mix(BLACK, WHITE, 0.24), grey) > 3 ? mix(BLACK, WHITE, 0.29) : mix(WHITE, BLACK, 0.04), w = 1.1; return `<pattern id="${id}" data-lines="${lines}" data-step="${step}" data-width="${w}" data-color="${ink}" data-ground="${grey}" patternUnits="userSpaceOnUse" width="${step}" height="${step}" patternTransform="rotate(${HATCH_TURN[lines]})"><rect x="0" y="0" width="${step}" height="${step}" fill="${grey}"/><line x1="0" y1="${step / 2}" x2="${step}" y2="${step / 2}" stroke="${ink}" stroke-width="${w}"/></pattern>`; };
  return out.replace(/(<desc>[^<]*<\/desc>)/, (m, d) => `${d}<defs>${[...defs.values()].map(tile).join("")}</defs>`);
}
