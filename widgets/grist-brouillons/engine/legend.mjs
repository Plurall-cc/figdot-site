// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// The common legend: what a colour or a size of the figure says. A title and its unit, then a body that depends on what is explained, then the areas
// without a value, then the lines of the author. A figure asks for it with drawing.legend, an object; without it, the legend of the frame stays as
// it was. Written once, in a flow { x, y, inner, bits }: the same marks in the page, in the image, in print.
//
// Bodies (Dykes, Wood and Slingsby 2010, https://doi.org/10.1109/tvcg.2010.191, sections 3.1 to 3.4):
// - ordered classes: colours that touch, their bounds between them; around a middle when the measure goes both ways; low at the left, or below;
// - names: boxes apart, in the order of the drawing;
// - sizes: three circles at most, one inside the other;
// - two measures at once: a square of their colours, one to the right, the other upwards, their bounds on its sides.
// Only what the figure draws has a line: a class at either end, or a name, that no mark carries is left out.
import { textWidth, wrapText } from "./text.mjs";
import { esc, n1, rect, line } from "./svg.mjs";

export const RULER = 300, LINES_MAX = 4;
export const SIGNS = ["circle", "box", "outline", "dot", "line", "arrow"];

// The bounds of classes whose names say only numbers (« under 10% », « 10 to 20% », « 20% or more »): one more bound than classes, null where a
// class is open; null for any other name, which is then written whole. `comma`: a comma starts the decimals. How the names are read is checked on the
// table (card.holds): each value lies between the bounds of its class, or the names are written whole
const PLAIN = /\b(under|below|less|than|to|and|over|or|more|moins|de|à|et|ou|plus)\b/gi;
export function boundsOf(labels, comma = false) {
  const read = l => {
    const t = String(l).replace(/(\d)\s*[\u2013-]\s*(?=\d)/g, "$1 to ").replace(/\u2212/g, "-"), nums = (t.match(/-?\d[\d\s\u00a0\u202f.,]*/g) ?? []).map(x => Number(x.replace(/[\s\u00a0\u202f]/g, "").replace(/[.,]$/, "").replace(comma ? /\./g : /,/g, "").replace(",", ".")));
    return nums.every(Number.isFinite) && !/\p{L}/u.test(t.replace(/(^|[\s\u00a0\u202f])à(?=\s)/g, " ").replace(PLAIN, "")) ? nums : [];
  };
  if (labels.length < 2) return null; const r = labels.map(read), n = r.length, out = [];
  for (let i = 0; i < n; i++) { const [a, b] = r[i].length === 2 ? r[i] : r[i].length === 1 && i === 0 ? [null, r[i][0]] : r[i].length === 1 && i === n - 1 ? [r[i][0], null] : [NaN, NaN]; if (Number.isNaN(b) || (i && a !== out[i])) return null; if (!i) out.push(a); out.push(b); }
  return out;
}

// `keyed(i, words, room, draw)`: what a reader can point at, in a page (frame.mjs); elsewhere it only draws
export function commonLegend(F, { T, card, entries, drawn, sizes, pair, ends, locale, swatchAt, keyed, ink, muted }) {
  const Z = T.type.size, W = T.type.weight, S = T.space, sw = S.swatch, fs = Z.label, lead = Math.round(fs * T.type.line_height.text), typo = locale.typo, top = F.y, gap = S.inline / 2;
  const wide = (t, b) => textWidth(T, t, fs, b ? W.bold : W.regular);
  const say = (x, y, t, o = {}) => F.bits.push(`<text x="${n1(x)}" y="${n1(y)}" font-size="${o.size ?? fs}" fill="${o.fill ?? ink}"${o.bold ? ` font-weight="${W.bold}"` : ""}${o.italic ? ' font-style="italic"' : ""}${o.anchor ? ` text-anchor="${o.anchor}"` : ""}${o.end ? ' data-scale-end="1"' : ""}>${esc(t)}</text>`);
  // the title in bold, its unit after it: on one line, or wrapped
  if (card.title || card.unit) {
    const t = typo(card.title ?? card.unit), u = card.title && card.unit ? typo(card.unit) : null, whole = u ? `${t}, ${u}` : t;
    if (u && wide(t, true) + wide(`, ${u}`) <= F.inner) F.bits.push(`<text x="${n1(F.x)}" y="${n1(F.y + fs)}" font-size="${fs}" fill="${ink}"><tspan font-weight="${W.bold}">${esc(t)}</tspan><tspan>${esc(`, ${u}`)}</tspan></text>`), F.y += lead;
    else for (const l of wrapText(T, whole, F.inner, fs, W.bold)) { say(F.x, F.y + fs, l, { bold: true }); F.y += lead; }
    F.y += gap / 2;
  }
  const seen = e => drawn(e), isClass = new Map((card.classes ?? []).map((c, i) => [typo(c), i]));
  let classes = entries.map((e, i) => ({ e, i })).filter(({ e }) => isClass.has(e.label) && !e.kind), rest = entries.map((e, i) => ({ e, i })).filter(({ e }) => !isClass.has(e.label) && !e.kind);
  // a class at either end that no mark carries has no line; one in the middle stays, or the bounds would lie
  let bounds = card.bounds ? [...card.bounds] : [locale.lang === "fr", locale.lang !== "fr"].map(comma => boundsOf(card.classes ?? [], comma)).find(b => b && (card.holds?.(b) ?? true)) ?? null, off = 0;
  while (classes.length > 1 && !seen(classes[0].e)) { classes.shift(); off++; if (bounds) bounds.shift(); }
  while (classes.length > 1 && !seen(classes.at(-1).e)) { classes.pop(); if (bounds) bounds.pop(); }
  // the first class starts at the smallest value, the last ends at the largest, when their own words leave them open
  if (bounds && card.span) { bounds[0] ??= card.span[0]; bounds[bounds.length - 1] ??= card.span[1]; }
  if (sizes) nested(sizes);
  if (pair) crossed(pair);
  if (classes.length) (bounds && bounds.length === classes.length + 1 ? ruler : ladder)();
  // kinds, not steps: one line each, in the order of the table, with how many areas each one holds
  for (const { e, i } of entries.map((e, i) => ({ e, i })).filter(({ e }) => e.kind && seen(e))) row(card.counts && card.counted ? `${e.label}, ${locale.formatNumber(card.counted(e))}` : e.label, (x, y) => swatchAt(e, x, y), i);
  // what is not a class: a name, a line of the map; then what has no value, last
  const none = rest.filter(({ e }) => [].concat(card.none ?? []).some(t => typo(t) === e.label)), names = rest.filter(x => !none.includes(x) && seen(x.e));
  if (names.length) flow(names);
  for (const { e, i } of none.filter(x => seen(x.e))) row(card.no_value ? typo(card.no_value) : e.label, (x, y) => swatchAt(e, x, y), i);
  for (const l of card.lines ?? []) row(typo(l.text), (x, y) => sign(l, x, y));
  F.y += S.inline / 2;

  // colours that touch, a bound under each edge; the numbers of a narrow figure go on two lines rather than over each other
  function ruler() {
    const w = Math.min(F.inner, RULER * (fs / 13)), n = classes.length, cell = w / n, h = Math.round(fs * 1.1), at = k => F.x + k * cell, fmt = b => (typeof b === "number" ? locale.formatNumber(b) : typo(String(b)));
    const mid = card.below != null ? card.below - off : null;
    if (mid > 0 && mid < n && card.middle) { const t = typo(card.middle), tw = wide(t, true); say(Math.min(Math.max(at(mid) - tw / 2, F.x), F.x + F.inner - tw), F.y + fs, t, { bold: true }); F.y += lead; }
    if (card.counts) {
      const many = classes.map(({ e }) => card.counted?.(e) ?? 0), most = Math.max(...many, 1), room = 20;
      many.forEach((m, k) => { const bh = Math.max(1, (m / most) * room), cx = at(k) + cell / 2; say(cx, F.y + Z.small + room - bh, locale.formatNumber(m), { size: Z.small, fill: muted, anchor: "middle" }); F.bits.push(rect(cx - cell * 0.3, F.y + Z.small + 3 + room - bh, cell * 0.6, bh, { fill: muted, "fill-opacity": 0.45 })); });
      F.y += Z.small + room + 4;
    }
    classes.forEach(({ e, i }, k) => keyed(i, e.label, { x: at(k), y: F.y, w: cell, h }, () => F.bits.push(swatchAt.box(e, at(k), F.y, cell, h))));
    F.y += h;
    const words = bounds.map(b => (b == null ? "" : fmt(b))), place = k => { const tw = wide(words[k], k === mid); return [k === 0 ? at(0) : k === n ? at(n) - tw : at(k) - tw / 2, tw]; };
    const meets = words.some((t, k) => k && t && words[k - 1] && place(k - 1)[0] + place(k - 1)[1] + 4 > place(k)[0]);
    words.forEach((t, k) => { if (t) say(place(k)[0], F.y + fs + 2 + (meets && k % 2 ? lead : 0), t, { bold: k === mid && mid > 0 && mid < n }); });
    F.y += lead * (meets ? 2 : 1) + gap / 2;
    if (ends) { say(F.x, F.y + fs, typo(ends.low), { end: true, italic: true }); say(F.x + w, F.y + fs, typo(ends.high), { end: true, italic: true, anchor: "end" }); F.y += lead; }
  }
  // classes whose bounds are words: one under the other, still touching, the highest at the top
  function ladder() {
    const h = Math.max(sw, lead), l = [...classes].reverse();
    if (ends) { say(F.x, F.y + fs, typo(ends.high), { end: true, italic: true }); F.y += lead; }
    for (const { e, i } of l) {
      const ls = wrapText(T, e.label, F.inner - 2 * sw - S.inline, fs, W.regular), hh = Math.max(h, ls.length * lead), y = F.y;
      keyed(i, e.label, { x: F.x, y, w: Math.min(F.inner, 2 * sw + S.inline + Math.max(...ls.map(t => wide(t)))), h: hh }, () => { F.bits.push(swatchAt.box(e, F.x, y, 2 * sw, hh)); ls.forEach((t, k) => say(F.x + 2 * sw + S.inline, y + (h - fs) / 2 + fs * 0.88 + k * lead, t)); });
      F.y += hh;
    }
    if (ends) { say(F.x, F.y + fs + 1, typo(ends.low), { end: true, italic: true }); F.y += lead; }
    F.y += gap;
  }
  // names, side by side, each with the mark that the figure draws; the words of an ordered set at its two ends
  function flow(list) {
    let x = F.x; const h = Math.max(sw, lead), end = t => { const w = wide(typo(t)); if (x > F.x && x + w > F.x + F.inner) { x = F.x; F.y += h + gap; } say(x, F.y + (h - fs) / 2 + fs * 0.88, typo(t), { end: true, italic: true }); x += w + S.inline; }, both = ends && !classes.length;
    if (both) end(ends.low);
    for (const { e, i } of list) {
      const ew = e.swW ?? sw, room = F.inner - ew - gap, ls = wide(e.label) > room ? wrapText(T, e.label, room, fs, W.regular) : [e.label], w = ew + gap + Math.max(...ls.map(t => wide(t)));
      if (x > F.x && x + w > F.x + F.inner) { x = F.x; F.y += h + gap; }
      const x0 = x, y = F.y; keyed(i, e.label, { x: x0, y, w, h: Math.max(h, ls.length * lead) }, () => { swatchAt(e, x0, y + (h - sw) / 2); ls.forEach((t, k) => say(x0 + ew + gap, y + (h - fs) / 2 + fs * 0.88 + k * lead, t)); });
      F.y += (ls.length - 1) * lead; x += w + S.block;
    }
    if (both) end(ends.high);
    F.y += h + gap;
  }
  function row(text, draw, i = null) {
    const box = sw * (entries.some(e => e.kind) ? 1 : 1.6), h = Math.max(sw, lead), ls = wrapText(T, text, F.inner - box - gap, fs, W.regular), y = F.y;
    keyed(i, text, { x: F.x, y, w: Math.min(F.inner, box + gap + Math.max(...ls.map(t => wide(t)))), h: Math.max(h, ls.length * lead) }, () => { draw(F.x, y + (h - sw) / 2); ls.forEach((t, k) => say(F.x + box + gap, y + (h - fs) / 2 + fs * 0.88 + k * lead, t)); });
    F.y += Math.max(h, ls.length * lead) + gap / 2;
  }
  // the author's own line: the very mark they drew on the figure, in its colour
  function sign(l, x, y) {
    const c = l.ink ?? ink, w = sw * 1.6, my = y + sw / 2, k = T.stroke.strong * 1.3;
    if (l.sign === "circle") F.bits.push(`<circle cx="${n1(x + w / 2)}" cy="${n1(my)}" r="${n1(sw / 2 - k / 2)}" fill="none" stroke="${c}" stroke-width="${n1(k)}"/>`);
    else if (l.sign === "dot") F.bits.push(`<circle cx="${n1(x + w / 2)}" cy="${n1(my)}" r="${n1(sw / 3)}" fill="${c}"/>`);
    else if (l.sign === "line") F.bits.push(line(x, my, x + w, my, { stroke: c, "stroke-width": n1(k) }));
    else if (l.sign === "arrow") F.bits.push(line(x, my, x + w - 5, my, { stroke: c, "stroke-width": n1(k) }), `<path d="M${n1(x + w)} ${n1(my)}l-6 -3.5v7Z" fill="${c}"/>`);
    else F.bits.push(rect(x + k / 2, y + k / 2, w - k, sw - k, { fill: "none", stroke: c, "stroke-width": n1(l.sign === "outline" ? k * 1.2 : k) }));
  }
  // two measures: the name of the second above the square, the name of the first beside its foot, each with the way it grows
  function crossed({ square, x, y }) {
    const c = Math.round(fs * 2), ny = square.length, nx = square[0].length, num = v => locale.formatNumber(v), room = Math.ceil(Math.max(...y.cuts.map(v => textWidth(T, num(v), Z.small, W.regular)))) + gap, x0 = F.x + room;
    for (const l of wrapText(T, `\u2191 ${y.label}`, F.inner, fs, W.bold)) { say(F.x, F.y + fs, l, { bold: true }); F.y += lead; } F.y += gap;
    square.forEach((r, j) => r.forEach((fill, i) => F.bits.push(rect(x0 + i * c, F.y + (ny - 1 - j) * c, c, c, { fill, stroke: T.color.paper, "stroke-width": T.stroke.regular }))));
    y.cuts.forEach((v, j) => say(x0 - gap, F.y + (ny - 1 - j) * c + Z.small * 0.35, num(v), { size: Z.small, fill: muted, anchor: "end" })); F.y += ny * c;
    x.cuts.forEach((v, i) => say(x0 + (i + 1) * c, F.y + Z.small + 2, num(v), { size: Z.small, fill: muted, anchor: "middle" })); F.y += Z.small + gap;
    for (const l of wrapText(T, `${x.label} \u2192`, F.inner, fs, W.bold)) { say(F.x, F.y + fs, l, { bold: true }); F.y += lead; } F.y += gap;
  }
  // circles, one inside the other on the same foot, a thin line from the top of each to its value
  function nested({ values, radii: rs }) {
    const R = Math.max(...rs), foot = F.y + 2 * R + fs * 0.35, gapY = Math.ceil(fs * 1.15), tx = F.x + 2 * R + S.block; let prev = -Infinity;
    values.forEach((v, k) => {
      const r = rs[k], ty = Math.max(foot - 2 * r + fs * 0.1, prev + gapY); prev = ty;
      F.bits.push(`<circle cx="${n1(F.x + R + 1)}" cy="${n1(foot - r)}" r="${n1(r)}" fill="none" stroke="${ink}" stroke-width="${T.stroke.hairline}"/>`, `<path d="M${n1(F.x + R + 1)} ${n1(foot - 2 * r)}L${n1(tx - 4)} ${n1(ty)}" fill="none" stroke="${muted}" stroke-width="${T.stroke.hairline}"/>`);
      say(tx, ty + fs * 0.35, locale.formatNumber(v));
    });
    F.y = Math.max(foot, prev + fs * 0.6) + gap;
  }
  return F.y - top;
}
