// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// Ce qu'une figure déclare en plus de sa forme, posé sur le dessin que la forme a rendu, sans le redessiner :
// - les annotations (`annotations` : [{ anchor, text }]) : chacune ancrée à une donnée de la table, jamais à des pixels ; la forme dit où est
//   la donnée (drawing.anchorOf) ;
// - les repères (`marks` : [{ type: "line" | "band", axis: "x" | "y", at | from, to, label, style }]) : un seuil ou une plage, sur un axe
//   continu que la forme expose (drawing.axes) ;
// - les extrémités d'une échelle de couleur ordonnée (`scale_ends` : { low, high }), écrites par le cadre aux deux bouts de la légende.
// Chaque texte vient de la figure ; le moteur n'en écrit aucun. Un texte se pose à côté de ce qu'il désigne quand il y tient sans rien
// toucher (ni une étiquette, ni une marque du dessin, ni le bord) ; sinon un numéro se pose là, et le texte, précédé du même numéro, s'écrit
// sous la figure, les numéros dans l'ordre de lecture (de haut en bas, puis de gauche à droite). Jamais un texte tronqué, jamais deux textes
// l'un sur l'autre. Une figure qui ne déclare rien n'est pas touchée : son SVG reste le même, à l'octet.
import { textWidth } from "./text.mjs";
import { esc, n1, text, line, rect } from "./svg.mjs";
import { contrast, mix } from "./color.mjs";
import { roleColor } from "./emphasis.mjs";

export const ANNOTATION_MAX = 80;      // les signes d'une annotation : un texte court
export const MARK_LABEL_MAX = 60;      // ceux du libellé d'un repère
export const SCALE_END_MAX = 24;       // ceux d'une extrémité d'échelle
export const ANNOTATIONS_MAX = 8, MARKS_MAX = 6;

// ---------- readability rules ----------
// Applied when the figure is drawn, and said to the editor (drawing.readability: [{ rule, … }]); each one is in Docs › Readability.
// - notes: on a narrow drawing, fewer notes sit on the marks; the others become numbers, their text under the figure;
// - overlap: no text ever covers another text, a mark or an axis label: it moves, or it becomes a number (said);
// - wrap: a note longer than the line width breaks into lines, never cut;
// - arrow: a note that stands far from its mark gets a line with an arrow, even when none was asked;
// - contrast: the text of a note keeps 4.5 to 1 on the paper (WCAG AA), or takes the ink of the design system;
// - size: a note is never written under its minimum size (11 px on a screen, 7 pt in print);
// - accent: two series at most stand forward on a chart of lines (the eye follows two; three is a legend again).
export const NOTES_ON_DRAWING = width => (width < 400 ? 3 : width < 600 ? 5 : 8);
export const NOTE_LINE = width => Math.max(120, Math.min(260, Math.round(width * 0.42)));
export const FAR = 2.5;                   // in lines of text: farther than this from its mark, a note gets an arrow
export const MIN_TEXT = { screen: 11, print: 7 * 96 / 72 };
export const ACCENT_SERIES_MAX = 2, ACCENT_LINE_FORMS = ["timeseries", "multiples", "dual_axis", "slope", "bump"];
// the words of a note in lines no wider than `room`; a word longer than the room stays whole on its own line
export function wrapWords(T, label, size, weight, room) {
  const lines = [];
  for (const word of label.split(/\s+/).filter(Boolean)) { const last = lines.at(-1); if (last != null && textWidth(T, `${last} ${word}`, size, weight) <= room) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
  return lines.length ? lines : [label];
}

// ---------- ce que le dessin occupe déjà ----------
// Le SVG d'une forme est écrit par le moteur (svg.mjs) : des rect, line, circle, text et path, sans transformation. On en relève les boîtes
// (rect, cercle, texte) et les segments (traits, contours) ; un chemin plein est un polygone. Les filets de graduation (line au trait fin)
// ne bloquent pas : un texte peut les croiser.
const num = s => Number(s);
const attr = (tag, k) => { const m = new RegExp(`\\s${k}="([^"]*)"`).exec(tag); return m ? m[1] : null; };
// un arc d'ellipse (commande A) en points, d'après la conversion des extrémités au centre de la recommandation SVG
function arcPoints(x1, y1, rx, ry, phi, large, sweep, x2, y2, steps = 12) {
  if (!rx || !ry) return [[x2, y2]];
  const c = Math.cos(phi * Math.PI / 180), s = Math.sin(phi * Math.PI / 180), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = c * dx + s * dy, yp = -s * dx + c * dy; let l = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp) / (rx * rx * yp * yp + ry * ry * xp * xp)));
  const cxp = k * rx * yp / ry, cyp = -k * ry * xp / rx, cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry); let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI; else if (sweep && dt < 0) dt += 2 * Math.PI;
  const out = []; for (let i = 1; i <= steps; i++) { const t = t1 + dt * i / steps; out.push([cx + rx * Math.cos(t) * c - ry * Math.sin(t) * s, cy + rx * Math.cos(t) * s + ry * Math.sin(t) * c]); }
  return out;
}
// un chemin en sous-chemins de points (les courbes par leurs points de contrôle et leur bout : une enveloppe qui les contient)
export function pathPoints(d) {
  const toks = String(d).match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+)(?:e[-+]?\d+)?/g) || [], subs = []; let cur = null, x = 0, y = 0, sx = 0, sy = 0, cmd = null, i = 0;
  const take = () => num(toks[i++]);
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    if (cmd == null) { i++; continue; }   // un nombre avant toute commande : ignoré
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    if (C === "Z") { if (cur) cur.closed = true; x = sx; y = sy; if (i < toks.length && !/[a-zA-Z]/.test(toks[i])) i++; continue; }
    if (C === "M") { const a = take(), b = take(); x = rel ? x + a : a; y = rel ? y + b : b; sx = x; sy = y; cur = { pts: [[x, y]], closed: false }; subs.push(cur); cmd = rel ? "l" : "L"; continue; }
    if (!cur) { cur = { pts: [[x, y]], closed: false }; subs.push(cur); }
    if (C === "L") { const a = take(), b = take(); x = rel ? x + a : a; y = rel ? y + b : b; cur.pts.push([x, y]); }
    else if (C === "H") { const a = take(); x = rel ? x + a : a; cur.pts.push([x, y]); }
    else if (C === "V") { const b = take(); y = rel ? y + b : b; cur.pts.push([x, y]); }
    else if (C === "C" || C === "S" || C === "Q" || C === "T") { const n = { C: 3, S: 2, Q: 2, T: 1 }[C], bx = x, by = y; for (let k = 0; k < n; k++) { const a = take(), b = take(); const px = rel ? bx + a : a, py = rel ? by + b : b; cur.pts.push([px, py]); if (k === n - 1) { x = px; y = py; } } }
    else if (C === "A") { const rx = take(), ry = take(), phi = take(), large = take(), sweep = take(), a = take(), b = take(), nx = rel ? x + a : a, ny = rel ? y + b : b; cur.pts.push(...arcPoints(x, y, Math.abs(rx), Math.abs(ry), phi, large, sweep, nx, ny)); x = nx; y = ny; }
    else { i++; }
  }
  return subs;
}
// { boxes: [{x,y,w,h}], segs: [[x1,y1,x2,y2,pad]], polys: [[[x,y]…]] } du SVG d'une forme
export function occupancy(svg, theme) {
  const out = { boxes: [], segs: [], polys: [], texts: [] };
  const inner = String(svg).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  for (const m of inner.matchAll(/<(rect|line|circle|path|polyline|polygon)\b[^>]*>/g)) {
    const tag = m[0], k = m[1], sw = num(attr(tag, "stroke-width") ?? 0) || 0, stroke = attr(tag, "stroke"), fill = attr(tag, "fill");
    if (k === "rect") { const x = num(attr(tag, "x") ?? 0), y = num(attr(tag, "y") ?? 0), w = num(attr(tag, "width") ?? 0), h = num(attr(tag, "height") ?? 0); if (w > 0 || h > 0) out.boxes.push({ x: x - sw / 2, y: y - sw / 2, w: w + sw, h: h + sw }); }
    else if (k === "circle") { const cx = num(attr(tag, "cx")), cy = num(attr(tag, "cy")), r = num(attr(tag, "r")) + sw / 2; out.boxes.push({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }); }
    else if (k === "line") {
      // un filet de graduation (trait fin, sans pointillé) ne bloque pas ; un trait de données, un repère, un trait de rappel oui
      const hair = theme && sw <= (theme.stroke?.hairline ?? 0.5) + 1e-9 && !attr(tag, "stroke-dasharray") && (stroke === theme.color?.line_soft || stroke === theme.color?.line);
      if (!hair) out.segs.push([num(attr(tag, "x1")), num(attr(tag, "y1")), num(attr(tag, "x2")), num(attr(tag, "y2")), sw / 2 + 1]);
    }
    else if (k === "path") {
      const d = attr(tag, "d"); if (!d) continue;
      for (const sp of pathPoints(d)) {
        const filled = fill !== "none" && (sp.closed || fill != null);
        if (filled && sp.pts.length >= 3) out.polys.push(sp.pts);
        const pad = Math.max(sw, 1) / 2 + 1;
        for (let j = 1; j < sp.pts.length; j++) out.segs.push([...sp.pts[j - 1], ...sp.pts[j], pad]);
        if (sp.pts.length === 1 || (sp.pts.length === 2 && sp.pts[0][0] === sp.pts[1][0] && sp.pts[0][1] === sp.pts[1][1])) { const [px, py] = sp.pts[0], r = Math.max(sw, 1) / 2 + 1; out.boxes.push({ x: px - r, y: py - r, w: 2 * r, h: 2 * r }); }
      }
    }
  }
  for (const m of inner.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const tag = m[1], content = unesc(m[2].replace(/<[^>]+>/g, ""));
    const size = num(attr(tag, "font-size") ?? theme?.type?.size?.label ?? 12), weight = num(attr(tag, "font-weight") ?? 400) || 400, x = num(attr(tag, "x") ?? 0), y = num(attr(tag, "y") ?? 0);
    const w = theme ? textWidth(theme, content, size, weight) : content.length * size * 0.6, anchor = attr(tag, "text-anchor");
    const x0 = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
    out.boxes.push({ x: x0, y: y - size * 0.85, w, h: size * 1.1 }); out.texts.push(out.boxes[out.boxes.length - 1]);
  }
  return out;
}

// ---------- géométrie ----------
const EPS = 1e-6;
export const boxesTouch = (a, b) => a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;
function segHitsBox([x1, y1, x2, y2, pad], b) {
  const B = { x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad };
  const inside = (x, y) => x > B.x && x < B.x + B.w && y > B.y && y < B.y + B.h;
  if (inside(x1, y1) || inside(x2, y2)) return true;
  // Liang-Barsky : le segment coupe-t-il la boîte ?
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 - B.x], [dx, B.x + B.w - x1], [-dy, y1 - B.y], [dy, B.y + B.h - y1]]) {
    if (Math.abs(p) < EPS) { if (q < 0) return false; continue; }
    const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t0 < t1 - EPS;
}
function inPoly([x, y], pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }
function polyHitsBox(pts, b) {
  const corners = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h], [b.x + b.w / 2, b.y + b.h / 2]];
  if (corners.some(c => inPoly(c, pts))) return true;
  for (let i = 0; i < pts.length; i++) if (segHitsBox([...pts[i], ...pts[(i + 1) % pts.length], 0], b)) return true;
  return false;
}
// What a drawing holds, sorted by where it is: a map has tens of thousands of segments, and the place of a note is asked thousands of times. Only
// what stands near is looked at; the answer is the one a look at everything would give. The lists only grow: what was added since is sorted in
const CELL = 24, SORTED = new WeakMap();
const ends = m => (m.w == null ? (m[0].length ? m : [-m[4], m[4]].flatMap(e => [[m[0] + e, m[1] + e], [m[2] + e, m[3] + e]])) : [[m.x, m.y], [m.x + m.w, m.y + m.h]]);
function eachCell(pts, f) {
  const [x0, y0, x1, y1] = [Math.min, Math.max].flatMap(m => [0, 1].map(a => Math.floor(m(...pts.map(p => p[a])) / CELL)));
  if (!((x1 - x0) * (y1 - y0) < 999)) return f();
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (f(x * 65536 + y)) return true;
}
// does one of the marks of a list, near these points, pass the test?
function someNear(list, pts, test) {
  if (list.length < 99) return list.some(test);
  let G = SORTED.get(list); if (!G) SORTED.set(list, G = new Map([[, []]]));
  for (G.n ??= 0; G.n < list.length;) { const m = list[G.n++]; eachCell(ends(m), c => { if (!G.get(c)?.push(m)) G.set(c, [m]); }); }
  return G.get().some(test) || !!eachCell(pts, c => (c == null ? list : G.get(c))?.some(test));
}
// la boîte est-elle libre : dans le cadre, sans rien toucher de ce qui est occupé ni de ce qui est déjà posé
export function free(b, occ, placed, bounds) {
  if (b.x < bounds.x - EPS || b.y < bounds.y - EPS || b.x + b.w > bounds.x + bounds.w + EPS || b.y + b.h > bounds.y + bounds.h + EPS) return false;
  if (placed.some(p => boxesTouch(b, p))) return false;
  const at = ends(b); return !someNear(occ.boxes, at, o => boxesTouch(b, o)) && !someNear(occ.segs, at, s => segHitsBox(s, b)) && !someNear(occ.polys, at, p => polyHitsBox(p, b));
}

// la place d'un texte que l'auteur a placé lui-même (une note à sa position, le libellé d'un encadré) : il peut passer sur les marques, cerné du
// papier ; jamais sur un autre texte, ni hors du dessin
export function freeOfTexts(b, occ, placed, bounds) {
  if (b.x < bounds.x - EPS || b.y < bounds.y - EPS || b.x + b.w > bounds.x + bounds.w + EPS || b.y + b.h > bounds.y + bounds.h + EPS) return false;
  return !placed.some(p => boxesTouch(b, p)) && !occ.texts.some(o => boxesTouch(b, o));
}

// ---------- les textes posés ----------
// les places autour d'un point, dans l'ordre : à droite, à gauche, au-dessus, au-dessous, les diagonales ; puis plus loin, au bout d'un trait
const SHAFT = 16;   // px: the shortest arrow of a note, its head included
function candidates(ax, ay, w, h, gap) {
  const near = [[ax + gap, ay - h / 2], [ax - gap - w, ay - h / 2], [ax - w / 2, ay - gap - h], [ax - w / 2, ay + gap],
    [ax + gap, ay - gap - h], [ax - gap - w, ay - gap - h], [ax + gap, ay + gap], [ax - gap - w, ay + gap]];
  const far = [3, 5].flatMap(f => [[ax + gap * f, ay - h / 2], [ax - gap * f - w, ay - h / 2], [ax - w / 2, ay - gap * f - h], [ax - w / 2, ay + gap * f],
    [ax + gap * f, ay - gap * f - h], [ax - gap * f - w, ay - gap * f - h], [ax + gap * f, ay + gap * f], [ax - gap * f - w, ay + gap * f]]);
  return [...near.map(p => ({ p, leader: false })), ...far.map(p => ({ p, leader: true }))];
}
// une note placée par l'auteur : l'une de huit positions autour de sa donnée, à `offset` tailles de texte de plus ; seule, puis les autres
const DIR = { n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1] };
function positioned(ax, ay, w, h, gap, pos, off, size) {
  const [dx, dy] = DIR[pos], d = gap + off * size;
  const x = dx > 0 ? ax + d : dx < 0 ? ax - d - w : ax - w / 2, y = dy > 0 ? ay + d : dy < 0 ? ay - d - h : ay - h / 2;
  return { p: [x, y], leader: off > 0 };
}
// a note placed by hand: its middle at `shift` text sizes from its datum, kept inside the drawing at every width
function shifted(ax, ay, w, h, gap, [dx, dy], size, b) {
  const x = Math.max(b.x, Math.min(ax + dx * size - w / 2, b.x + b.w - w)), y = Math.max(b.y, Math.min(ay + dy * size - h / 2, b.y + b.h - h));
  const [lx, ly] = leaderEnd({ x, y, w, h }, ax, ay);
  return { p: [x, y], leader: Math.hypot(lx - ax, ly - ay) > gap * 1.5 };
}
// where a line stops under its arrowhead, so that nothing shows beyond the head
const underTip = (x, y, fx, fy, sw) => { const d = Math.hypot(x - fx, y - fy) || 1, L = Math.min(Math.max(5, sw * 6) * 0.7, d); return [x - (x - fx) / d * L, y - (y - fy) / d * L]; };
// pointe de flèche en (x, y) venue de (fx, fy), ou point
export function leaderTip(kind, x, y, fx, fy, ink, sw) {
  if (kind === "dot") return `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(Math.max(1.6, sw * 2.2))}" fill="${ink}" data-annotation="tip"/>`;
  const d = Math.hypot(x - fx, y - fy) || 1, ux = (x - fx) / d, uy = (y - fy) / d, L = Math.max(5, sw * 6), H = L * 0.45, bx = x - ux * L, by = y - uy * L;
  return `<path d="M${n1(x)} ${n1(y)}L${n1(bx - uy * H)} ${n1(by + ux * H)}L${n1(bx + uy * H)} ${n1(by - ux * H)}Z" fill="${ink}" data-annotation="tip"/>`;
}
const leaderEnd = (b, ax, ay) => [Math.min(Math.max(ax, b.x), b.x + b.w), Math.min(Math.max(ay, b.y), b.y + b.h)];

// Les annotations et les repères, posés sur le dessin rendu. `decl` : { annotations, marks, scaleEnds } tels que la figure les déclare
// (déjà validés contre sa table) ; rend le dessin complété : le SVG, les notes (essentielles), les boîtes des étiquettes, et ce que le texte
// alternatif doit dire.
export const noteSize = T => Math.max(T.type.size.small, MIN_TEXT.screen);
// A threshold beyond the largest value (a goal no one reached): the axis goes as far as it, when it is not so far that the values would be crushed; what
// each axis must reach, or null. An axis whose ends the author set, or an axis of dates, does not move: the mark is refused as before
export function reachOf(d, marks) {
  const out = {};
  for (const m of marks ?? []) { const ax = d.axes?.[m.axis]; if (!ax || ax.time || ax.read || !["line", "band"].includes(m.type)) continue; const [lo, hi] = [...ax.domain].sort((a, b) => a - b), far = 2 * (hi - lo);
    for (const v of [m.at, m.from, m.to]) if (Number.isFinite(v) && (v < lo || v > hi) && v >= lo - far && v <= hi + far) (out[m.axis] ??= []).push(v); }
  return Object.keys(out).length ? out : null;
}
export function decorate(drawing, decl, theme, { locale, name = "figure", editor = false, alone = false, rules = 0 }) {
  const anns = decl.annotations || [], marks = decl.marks || [], ends = decl.scaleEnds || null, rings = decl.circles || [];
  if (!anns.length && !marks.length && !ends && !rings.length) return drawing;
  // a colour of the design system by its role, on a mark (3 to 1 on the paper) or in a text (4.5 to 1); one that does not show here (by night,
  // under another design system) leaves the colour of the shape
  const inkOf = (role, base, need = 3) => { const c = role ? roleColor(theme, role) : null; return c && contrast(c, theme.color.paper) >= need ? c : base; };
  const curves = [];   // the colours of the curves already drawn: no two alike
  const tag = k => (editor ? { "data-an": k } : {}), tagS = k => (editor ? ` data-an="${k}"` : "");
  const T = theme, C = T.color, F = T.figure, Z = T.type.size, W = T.type.weight, S = T.space;
  const found_ = [], fsS = Math.max(Z.small, MIN_TEXT.screen), leadS = Math.ceil(fsS * T.type.line_height.text), gap = S.inline / 2;
  if (fsS !== Z.small) found_.push({ rule: "size", from: Z.small, to: fsS });
  const out = { ...drawing }, behind = [], above = [], notes = [], spoken = [], placed = [...(drawing.labelBoxes || [])], pending = [];
  // the ink of a note: the label colour when it keeps 4.5 to 1 on the paper, else the darkest ink of the design system
  const noteInk = contrast(C[F.text.label], C.paper) >= 4.5 ? C[F.text.label] : [C.ink, C[F.text.label]].sort((x, y) => contrast(y, C.paper) - contrast(x, C.paper))[0];
  if (noteInk !== C[F.text.label]) found_.push({ rule: "contrast", ratio: Math.round(contrast(C[F.text.label], C.paper) * 10) / 10 });
  if (ends) {
    if (!drawing.ramp) throw new Error(`${name}: scale_ends writes words at both ends of an ordered colour scale, and this drawing has none: it is for a map, a matrix or ordered stacked bars`);
    out.scaleEnds = drawing.ramp === "reversed" ? { ...ends, low: ends.high, high: ends.low } : ends;
  }
  // on a map of places, the land is the ground and not a mark: a note keeps off the texts, the places and the lines drawn by hand (drawing.ground)
  const seen_ = occupancy(drawing.svg, T), occ = drawing.ground ? { boxes: [...seen_.texts, ...drawing.ground], segs: [], polys: [], texts: seen_.texts } : seen_, bounds = { x: 0, y: 0, w: drawing.width, h: drawing.height };
  const sec = { "font-size": fsS, fill: C[F.text.secondary] }, halo = { stroke: C.paper, "stroke-width": T.stroke.strong * 2, "stroke-linejoin": "round", "paint-order": "stroke" };
  // ---- les repères ----
  if (marks.length) {
    const A = drawing.axes, G = drawing.geo;
    if (!A && !G) throw new Error(`${name}: marks are drawn on a continuous axis, and this shape has none to give (marks: bars, time series, scatter plot, slope, waterfall, range bars, dual axis)`);
    for (const [mi, m] of marks.entries()) {
      if (!A && m.type !== "box") throw new Error(`${name}: the mark « ${m.label} » is drawn on an axis, and a map has none: point at an area with an annotation whose line ends in an arrow, or frame a part of the map with a box`);
      const ax = A?.[m.axis];
      if (!ax && m.type !== "box" && m.type !== "curve") throw new Error(`${name}: the mark « ${m.label} » is on the ${m.axis} axis, and this shape has no continuous ${m.axis} axis${A.x ? " (use axis x)" : A.y ? " (use axis y)" : ""}`);
      const pos = v => { const r = ax.read ? ax.read(v) : v; if (r == null || !Number.isFinite(r)) throw new Error(`${name}: the mark « ${m.label} »: « ${v} » is not a ${ax.time ? "date of the axis" : "number"}`); const [lo, hi] = ax.domain; if (r < Math.min(lo, hi) - EPS || r > Math.max(lo, hi) + EPS) throw new Error(`${name}: the mark « ${m.label} » is at ${v}, outside the axis (${ax.show ? ax.show(lo) : lo} to ${ax.show ? ax.show(hi) : hi}): FigDot draws a mark inside the domain only; widen the domain, or remove the mark`); return ax.at(r); };
      const P = A?.plot, label = locale.typo(m.label), w = textWidth(T, label, fsS, W.regular), h = leadS;
      let anchorPt; const heights = h => { const l = []; for (let y = P.y0 + 2; y + h <= P.y1; y += 3) l.push(y); return l; };
      // what FigDot worked out along the dates (worked.mjs): a curve in a colour of its own, named beside it, as is the one series it goes over
      if (m.type === "curve") {
        const names = drawing.keys ?? [], own = [...names.map(k => k.color), ...curves], first = [T.data.highlight, roleColor(T, "accent"), ...(T.data.categorical ?? [])].find(c => c && !own.includes(c) && contrast(c, C.paper) >= 3), ink = inkOf(m.color, first ?? C[F.text.label]), pts = m.runs.flat(); curves.push(ink);
        for (const r of m.runs) if (r.length > 1) { above.push(`<path d="${r.map(([x, y], j) => `${j ? "L" : "M"}${n1(x)} ${n1(y)}`).join("")}" fill="none" stroke="${ink}" stroke-width="${F.trace.width}" stroke-linejoin="round" stroke-linecap="round" data-mark="curve"${tagS(`m${mi}`)}/>`); r.slice(1).forEach((p, j) => occ.segs.push([...r[j], ...p, F.trace.width])); }
        const put = (t, c) => { const bw = textWidth(T, t, fsS, W.bold), step = Math.max(1, Math.round(pts.length / 40));
          for (let i = pts.length - 1; i >= 0; i -= step) for (const [dx, dy] of [[gap, -h - gap], [-bw - gap, -h - gap], [gap, gap], [-bw - gap, gap], [-bw / 2, -h - 2 * gap], [-bw / 2, 2 * gap], [-bw - 4 * gap, -h / 2]]) { const b = { x: pts[i][0] + dx, y: pts[i][1] + dy, w: bw, h }; if (b.x < P.x0 || b.y < P.y0 - h || b.y + h > P.y1 || !free(b, occ, placed, bounds)) continue; above.push(text(n1(b.x), n1(b.y + fsS), t, { ...sec, fill: contrast(c, C.paper) >= 4.5 ? c : noteInk, "font-weight": W.bold, ...halo, "data-fit": n1(bw + 1) })); placed.push(b); return true; } return false; };
        if (put(label, ink)) spoken.push({ kind: "line", m }); else pending.push({ text: label, at: pts.at(-1), mark: m });
        if (names.length === 1 && !drawing.legend?.length && !drawing.labelBoxes?.length && marks.findIndex(x => x.type === "curve") === mi) put(names[0].label, names[0].color);
        continue;
      }
      if (m.type === "box") {
        // a frame in values of the axes: a side not given goes to the edge of the plot; on a map, the longitudes and latitudes of two corners.
        // `rows`: on a shape with one axis (bars), the rows it covers across the other
        let box;
        if (G) {
          const [nw, se] = [[m.x_from, m.y_to], [m.x_to, m.y_from]].map(p => (p.every(Number.isFinite) ? G.at(p) : null));
          if (!nw?.every(Number.isFinite) || !se?.every(Number.isFinite)) throw new Error(`${name}: the box « ${m.label} » on a map is given by its two corners (x_from, x_to: longitudes; y_from, y_to: latitudes)`);
          const [x0, x1] = [nw[0], se[0]].sort((a, b) => a - b).map(v => Math.min(Math.max(v, 0), G.w)), [y0, y1] = [nw[1], se[1]].sort((a, b) => a - b).map(v => Math.min(Math.max(v, 0), G.h));
          if (x1 - x0 < 1 || y1 - y0 < 1) throw new Error(`${name}: the box « ${m.label} » is outside the map`);
          box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        } else {
          const at = (axis, v) => { const r = A[axis]; if (!r) throw new Error(`${name}: the box « ${m.label} » is given on the ${axis} axis, and this shape has none`);
            const n = r.read ? r.read(String(v)) ?? (typeof v === "number" ? v : null) : v, [lo, hi] = r.domain;
            if (n == null || !Number.isFinite(n) || n < Math.min(lo, hi) || n > Math.max(lo, hi)) throw new Error(`${name}: the box « ${m.label} »: ${v} is outside the axis (${r.show ? r.show(lo) : lo} to ${r.show ? r.show(hi) : hi})`); return r.at(n); };
          const ex = (axis, v, edge) => (v == null ? edge : at(axis, v)), xa = ex("x", m.x_from, P.x0), xb = ex("x", m.x_to, P.x1), ya = ex("y", m.y_from, P.y1), yb = ex("y", m.y_to, P.y0);
          box = { x: Math.min(xa, xb), y: Math.min(ya, yb), w: Math.abs(xb - xa), h: Math.abs(yb - ya) };
          if (m.rows?.length) { const b = ringBoxes(drawing, locale)?.({ rows: m.rows }); if (!b) throw new Error(`${name}: the box « ${m.label} » covers rows the figure does not draw: ${m.rows.join(", ")}`); if (A.y) { box.x = b.x - 2; box.w = b.w + 4; } else { box.y = b.y - 2; box.h = b.h + 4; } }
        }
        const line_ = inkOf(m.color, C[F.text.label]), look = { stroke: line_, "stroke-width": m.color || m.label_place === "above" ? T.stroke.strong : T.stroke.regular, ...(m.stroke === "solid" ? {} : { "stroke-dasharray": F.mark.dash }), "data-mark": "box", ...tag(`m${mi}`) };
        const shapeOf = o => (m.shape === "ellipse" ? `<ellipse ${Object.entries({ cx: n1(box.x + box.w / 2), cy: n1(box.y + box.h / 2), rx: n1(box.w / 2), ry: n1(box.h / 2), ...o }).map(([k, v]) => `${k}="${esc(v)}"`).join(" ")}/>` : rect(n1(box.x), n1(box.y), n1(box.w), n1(box.h), o));
        // its fill: a share of a colour of the design system; behind the marks of a chart (so that they stay readable), over the areas of a map
        const fill = m.fill ? inkOf(m.fill, null, 0) : null, share = (m.fill_opacity ?? 20) / 100;
        if (fill && G) above.push(shapeOf({ fill, "fill-opacity": share, "data-mark": "fill" })); else if (fill) behind.push(shapeOf({ fill: mix(C.paper, fill, share), "data-mark": "fill" }));
        above.push(shapeOf({ fill: "none", ...look }));
        // its label over its top left corner, in bold, in its colour; under it, or inside, where the drawing leaves no room above
        if (m.label_place === "above") {
          const bw = textWidth(T, label, fsS, W.bold), x = Math.max(0, Math.min(box.x, bounds.w - bw));
          const spot = [{ x, y: box.y - gap / 2 - h }, { x, y: box.y + box.h + gap / 2 }, { x: Math.min(box.x + gap, bounds.w - bw), y: box.y + gap / 2 }].map(p => ({ ...p, w: bw, h })).find(b => freeOfTexts(b, occ, placed, bounds));
          if (spot) { above.push(text(n1(spot.x), n1(spot.y + fsS), label, { ...sec, fill: inkOf(m.color, C[F.text.label], 4.5), "font-weight": W.bold, ...halo, ...tag(`m${mi}`), "data-fit": n1(bw + 1) })); placed.push(spot); spoken.push({ kind: "box", m }); continue; }
          pending.push({ text: label, at: [box.x + gap, box.y + gap], mark: m }); continue;
        }
        anchorPt = [box.x + gap, box.y + gap];
        // le libellé en haut à gauche de l'encadré, sur trois lignes au plus quand l'encadré est étroit
        const room = box.w - 2 * gap, lines = [];
        for (const word of label.split(/\s+/)) { const last = lines.at(-1); if (last != null && textWidth(T, `${last} ${word}`, fsS, W.regular) <= room) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
        const lw = Math.max(...lines.map(l => textWidth(T, l, fsS, W.regular))), inside = { x: box.x + gap, y: box.y + gap / 2, w: lw, h: h * lines.length };
        if (m.label_place !== "legend" && lines.length <= 3 && lw <= room && inside.h + gap <= box.h && freeOfTexts(inside, occ, placed, bounds)) {
          lines.forEach((l, i) => above.push(text(n1(inside.x), n1(inside.y + fsS + i * h), l, { ...sec, fill: C[F.text.label], ...halo, "data-fit": n1(textWidth(T, l, fsS, W.regular) + 1) })));
          placed.push(inside); spoken.push({ kind: "box", m }); continue;
        }
        pending.push({ text: label, at: anchorPt, mark: m }); continue;
      }
      // a bracket (type « bracket », axis x): a period named over the plot, a fine line with two ticks and its label above it
      if (m.type === "bracket") {
        if (m.axis !== "x") throw new Error(`${name}: the bracket « ${m.label} » names a period: it is on axis x`);
        const a0 = pos(m.from), b0 = pos(m.to), lv = (pending.filter(x => x.bracket).length + behind.filter(x => x.includes("data-mark=\"bracket\"")).length) % 2, y = P.y0 + h + 4 + lv * (h + 6), x0 = Math.min(a0, b0), x1 = Math.max(a0, b0), tick = 5;
        const ink = C[F.text.secondary];
        above.push(`<path d="M${n1(x0)} ${n1(y + tick)}V${n1(y)}H${n1(x1)}V${n1(y + tick)}" fill="none" stroke="${ink}" stroke-width="${n1(T.stroke.regular)}" data-mark="bracket"/>`);
        const lb = { x: (x0 + x1) / 2 - w / 2, y: y - h - 1, w, h };
        if (w <= x1 - x0 + 40 && freeOfTexts(lb, occ, placed, bounds)) { above.push(text(n1(lb.x), n1(lb.y + fsS), label, { ...sec, ...halo, "data-fit": n1(w + 1) })); placed.push(lb); spoken.push({ kind: "band", m }); continue; }
        pending.push({ text: label, at: [(x0 + x1) / 2, y], mark: m }); continue;
      }
      // an arrow (type « arrow »): from one point to another in values of the axes, a direction said in a word (a trend, a shift)
      if (m.type === "arrow") {
        const X = A.x, Y = A.y; if (!X || !Y) throw new Error(`${name}: the arrow « ${m.label} » goes between points of two axes, and this shape has only one`);
        const pt = v => { const xv = X.read ? X.read(v[0]) : v[0], yv = Y.read ? Y.read(v[1]) : v[1]; if (![xv, yv].every(Number.isFinite)) throw new Error(`${name}: the arrow « ${m.label} »: ${JSON.stringify(v)} is not a point of the axes`); return [X.at(xv), Y.at(yv)]; };
        const [x1a, y1a] = pt(m.from), [x2a, y2a] = pt(m.to), ink = inkOf(m.color, T.data.highlight ?? C[F.text.label]);
        above.push(line(x1a, y1a, ...underTip(x2a, y2a, x1a, y1a, T.stroke.strong), { stroke: ink, "stroke-width": T.stroke.strong, "stroke-linecap": "round", "data-mark": "arrow", ...tag(`m${mi}`) }), leaderTip("arrow", x2a, y2a, x1a, y1a, ink, T.stroke.strong));
        occ.segs.push([x1a, y1a, x2a, y2a, T.stroke.strong + 1]);
        anchorPt = [(x1a + x2a) / 2, (y1a + y2a) / 2];
        const lb = [{ x: anchorPt[0] + gap, y: anchorPt[1] - h - gap }, { x: anchorPt[0] - w - gap, y: anchorPt[1] - h - gap }, { x: anchorPt[0] + gap, y: anchorPt[1] + gap }].map(t => ({ ...t, w, h })).find(b => free(b, occ, placed, bounds));
        if (lb) { above.push(text(n1(lb.x), n1(lb.y + fsS), label, { ...sec, fill: ink, "font-weight": W.bold, ...halo, "data-fit": n1(textWidth(T, label, fsS, W.bold) + 1) })); placed.push(lb); spoken.push({ kind: "line", m }); continue; }
        pending.push({ text: label, at: anchorPt, mark: m }); continue;
      }
      if (m.type === "band") {
        const a = pos(m.from), b = pos(m.to); if (!(ax.read ? ax.read(m.from) < ax.read(m.to) : m.from < m.to)) throw new Error(`${name}: the band « ${m.label} » goes from ${m.from} to ${m.to}: from comes before to`);
        const box = m.axis === "x" ? { x: Math.min(a, b), y: P.y0, w: Math.abs(b - a), h: P.y1 - P.y0 } : { x: P.x0, y: Math.min(a, b), w: P.x1 - P.x0, h: Math.abs(b - a) };
        // une teinte pleine de la couleur des repères sur le papier, sans transparence (le PNG et le PDF ne la liraient pas) : la plus soutenue,
        // jusqu'à 12 %, sur laquelle le texte secondaire garde un contraste de 4,5
        let tint = C.paper;
        for (let t = 0.12; t > 0.02; t -= 0.01) { const c = mix(C.paper, C[F.mark.color], t); if (contrast(C[F.text.secondary], c) >= 4.5) { tint = c; break; } }
        // a colour the author gave: its light tone, as long as the texts read on it
        const given = m.color ? roleColor(T, m.color) : null; if (given) for (let t = 0.24; t > 0.04; t -= 0.02) { const c = mix(C.paper, given, t); if (contrast(C[F.text.secondary], c) >= 4.5) { tint = c; break; } }
        behind.push(rect(n1(box.x), n1(box.y), n1(box.w), n1(box.h), { fill: tint, "data-mark": "band", ...tag(`m${mi}`) }));
        // le numéro d'une plage dont le libellé n'a pas tenu se pose dans la plage, loin des graduations du bord
        anchorPt = [box.x + box.w / 2, box.y + box.h / 2];
        // dans la bande, en haut à gauche, quand il y tient ; sinon à côté
        const first = m.axis === "x" ? { x: box.x + gap, y: P.y0 + gap / 2, w, h } : { x: P.x0 + gap, y: box.y + gap / 2, w, h };
        // at the top of the band, else at the first height, between two rows, where the band has room for it
        const fits = m.axis === "x" ? w + 2 * gap <= box.w : h + gap <= box.h, up = m.axis === "x" ? [P.y0 + gap / 2, ...heights(h)] : [], inside = (fits ? [first, ...up.map(y => ({ ...first, y }))] : [])
          // a band narrower than its label: the label stands against its edge, at the first height where nothing is written
          .concat(fits || m.axis !== "x" ? [] : up.flatMap(y => [box.x + box.w + gap, box.x - gap - w].map(x => ({ x, y, w, h })))).find(b => free(b, occ, placed, bounds));
        if (inside) { above.push(text(n1(inside.x), n1(inside.y + fsS), label, { ...sec, "data-fit": n1(w + 1) })); placed.push(inside); spoken.push({ kind: "band", m }); continue; }
        // else its number, at a height of the band where it covers no value
        const y = up.find(y => freeOfTexts({ x: anchorPt[0] - fsS, y, w: 2 * fsS, h }, occ, placed, bounds)); if (y != null) anchorPt[1] = y + h / 2;
      } else {
        const p = pos(m.at), ink = inkOf(m.color, P.filled ? C.ink : C[F.mark.color]), dash = m.style === "solid" ? null : F.mark.dash;
        // le trait s'interrompt à chaque texte de la forme qu'il traverserait (un nom, « not measured ») : il passe sans le barrer
        const along = m.axis === "x" ? [P.y0, P.y1] : [P.x0, P.x1], cuts = occ.texts.filter(b => (m.axis === "x" ? p > b.x - 1 && p < b.x + b.w + 1 : p > b.y - 1 && p < b.y + b.h + 1))
          .map(b => (m.axis === "x" ? [b.y - 1, b.y + b.h + 1] : [b.x - 1, b.x + b.w + 1])).sort((u, v) => u[0] - v[0]);
        const pieces = []; let from = along[0];
        if (P.filled) above.push(line(p, P.y0, p, P.y1, { stroke: C.paper, "stroke-width": T.stroke.regular * 3 }));   // it reads on every colour it crosses
        for (const [a, b] of cuts) { if (b <= from) continue; if (a > from) pieces.push([from, Math.min(a, along[1])]); from = Math.max(from, b); if (from >= along[1]) break; }
        if (from < along[1]) pieces.push([from, along[1]]);
        for (const [a, b] of pieces.filter(([a, b]) => b - a > 1)) above.push(m.axis === "x" ? line(p, a, p, b, { stroke: ink, "stroke-width": T.stroke.regular, ...(dash ? { "stroke-dasharray": dash } : {}), "data-mark": "line", ...tag(`m${mi}`) })
          : line(a, p, b, p, { stroke: ink, "stroke-width": T.stroke.regular, ...(dash ? { "stroke-dasharray": dash } : {}), "data-mark": "line", ...tag(`m${mi}`) }));
        occ.segs.push(m.axis === "x" ? [p, P.y0, p, P.y1, T.stroke.regular / 2 + 1] : [P.x0, p, P.x1, p, T.stroke.regular / 2 + 1]);
        anchorPt = m.axis === "x" ? [p, P.y0] : [P.x1, p];
        // le libellé au bout du trait : à droite du trait en haut (axe x), au-dessus du trait à droite (axe y), sinon de l'autre côté
        const tries = m.axis === "x" ? [{ x: p + gap, y: P.y0 }, { x: p - gap - w, y: P.y0 }, { x: p + gap, y: P.y1 - h }, { x: p - gap - w, y: P.y1 - h }]
          : [{ x: P.x1 - w, y: p - gap / 2 - h }, { x: P.x1 - w, y: p + gap / 2 }, { x: P.x0 + gap, y: p - gap / 2 - h }, { x: P.x0 + gap, y: p + gap / 2 }];
        if (m.axis === "x") for (const y of heights(h)) tries.push({ x: p + gap, y }, { x: p - gap - w, y });   // else beside the line, between two rows
        if (rules >= 1 && !P.filled && m.axis === "x") tries.push(...[0.5, 0, 1].map(k => ({ x: p - k * w, y: P.y0 - h - 1, out: true })));   // above the plot, where a line starts
        if (P.filled) tries.unshift(...[P.y0 - h - 1, P.y1 + 1].flatMap(y => [0.5, 0.15, 0.85, 0, 1].map(k => ({ x: p - k * w, y, out: true }))));   // where the bars fill the plot: at an end of the line, outside it
        const ok = tries.map(t => ({ ...t, w, h })).find(b => (b.out ? freeOfTexts : free)(b, occ, placed, bounds));
        if (ok) { above.push(text(n1(ok.x), n1(ok.y + fsS), label, { ...sec, ...(m.color ? { fill: inkOf(m.color, sec.fill, 4.5) } : {}), "data-fit": n1(w + 1) })); placed.push(ok); spoken.push({ kind: "line", m }); continue; }
        // too long for one line beside the mark: two lines, before it becomes a number (on every new figure)
        const words = alone && m.axis === "x" ? label.split(" ") : [], halves = words.slice(1).map((_, k) => [words.slice(0, k + 1).join(" "), words.slice(k + 1).join(" ")]).map(l => ({ l, w: Math.max(...l.map(x => textWidth(T, x, fsS, W.regular))) })).sort((a, b) => a.w - b.w)[0];
        const more = rules >= 1 ? onLines(T, label, fsS).map(l => ({ l, w: Math.max(...l.map(x => textWidth(T, x, fsS, W.regular))), h: l.length * h })) : [];
        const held = more.flatMap(b => (m.axis === "x" ? [P.y0, ...heights(b.h)].flatMap(y => [{ x: p + gap, y }, { x: p - gap - b.w, y, end: true }]) : [P.x1 - b.w, P.x0 + gap].flatMap(x => [{ x, y: p - gap / 2 - b.h, end: x > P.x0 + gap }, { x, y: p + gap / 2, end: x > P.x0 + gap }])).map(t => ({ ...b, ...t }))).find(b => free(b, occ, placed, bounds));
        if (held) { held.l.forEach((x, k) => above.push(text(n1(held.end ? held.x + held.w : held.x), n1(held.y + fsS + k * h), x, { ...sec, ...(m.color ? { fill: inkOf(m.color, sec.fill, 4.5) } : {}), ...(held.end ? { "text-anchor": "end" } : {}), "data-fit": n1(held.w + 1) }))); placed.push({ x: held.x, y: held.y, w: held.w, h: held.h }); spoken.push({ kind: "line", m }); continue; }
        const two = !more.length && halves && [P.y0, ...heights(2 * h)].flatMap(y => [{ x: p + gap, y }, { x: p - gap - halves.w, y, end: true }]).map(b => ({ ...b, w: halves.w, h: 2 * h })).find(b => free(b, occ, placed, bounds));
        if (two) { halves.l.forEach((x, k) => above.push(text(n1(two.end ? p - gap : two.x), n1(two.y + fsS + k * h), x, { ...sec, ...(m.color ? { fill: inkOf(m.color, sec.fill, 4.5) } : {}), ...(two.end ? { "text-anchor": "end" } : {}), "data-fit": n1(halves.w + 1) }))); placed.push(two); spoken.push({ kind: "line", m }); continue; }
      }
      pending.push({ text: label, at: anchorPt, mark: m });
    }
  }
  // ---- the circles: a ring around the mark of a row, in the highlight of the design system, said in the alternative text ----
  if (rings.length) {
    const boxOf = ringBoxes(drawing, locale);
    for (const [ci, c] of rings.entries()) {
      const b = (c.anchor.rows ? null : drawing.areaBox?.(c.anchor)) ?? boxOf?.(c.anchor); if (!b) throw new Error(`${name}: the circle around ${JSON.stringify(c.anchor)} has no mark of that row to ring`);
      const ink = inkOf(c.color, T.data.highlight), pad = Math.max(3, T.stroke.strong * 2), rx = b.w / 2 + pad, ry = Math.max(b.h / 2 + pad, rx > 40 ? b.h / 2 + pad : rx);
      // a box: the same mark framed by a rectangle, a little away from it, its corners slightly rounded
      if (c.shape === "box") above.push(`<rect x="${n1(b.x - pad)}" y="${n1(b.y - pad)}" width="${n1(b.w + 2 * pad)}" height="${n1(b.h + 2 * pad)}" rx="2" fill="none" stroke="${ink}" stroke-width="${T.stroke.strong}" data-annotation="box"${tagS(`c${ci}`)}/>`);
      else above.push(`<ellipse cx="${n1(b.x + b.w / 2)}" cy="${n1(b.y + b.h / 2)}" rx="${n1(rx)}" ry="${n1(ry)}" fill="none" stroke="${ink}" stroke-width="${T.stroke.strong}" data-annotation="circle"${tagS(`c${ci}`)}/>`);
      spoken.push({ kind: "circle", c });
      // its label beside it, in its colour: at its right, a little above, then around it; a number when nothing holds
      if (c.label) {
        const label = locale.typo(c.label), w = textWidth(T, label, fsS, W.bold), h = leadS, out_ = c.shape === "box" ? [b.w / 2 + pad, b.h / 2 + pad] : [rx, ry], [mx, my] = [b.x + b.w / 2, b.y + b.h / 2];
        const spot = [[mx + out_[0] + gap, my - out_[1] - h / 2], [mx + out_[0] + gap, my - h / 2], [mx - w / 2, my - out_[1] - gap / 2 - h], [mx - w / 2, my + out_[1] + gap / 2], [mx - out_[0] - gap - w, my - h / 2]].map(([x, y]) => ({ x, y, w, h })).find(q => freeOfTexts(q, occ, placed, bounds));
        if (spot) { above.push(text(n1(spot.x), n1(spot.y + fsS), label, { ...sec, fill: inkOf(c.color, contrast(ink, C.paper) >= 4.5 ? ink : noteInk, 4.5), "font-weight": W.bold, ...halo, ...tag(`c${ci}`), "data-fit": n1(w + 1) })); placed.push(spot); }
        else pending.push({ text: label, at: [mx, my - out_[1]], ring: c });
      }
    }
  }
  // ---- les annotations ----
  // an area that carries a circle: the circle is what a note speaks of, from its edge
  const plainAnchor = anns.length ? drawing.anchorOf ?? anchorFromHovers(drawing, locale) : null, circled = a => (drawing.circleOf && a?.row != null ? drawing.circleOf[String(a.row).toLowerCase()] ?? null : null);
  const anchorOf = plainAnchor && (a => { const c = circled(a); return c ? [c.x, c.y] : plainAnchor(a); });
  const cap = NOTES_ON_DRAWING(drawing.width), room = NOTE_LINE(drawing.width);
  let onDrawing = 0;
  // a note with no room beside its mark waits for the others: the free ground further away is what they leave
  const late = new Set(), queue = [...anns.entries()];
  for (let [ni, a] of queue) {
    if (!anchorOf) throw new Error(`${name}: annotations are anchored to a mark, and this drawing has none to anchor them to`);
    // placed by hand (`shift`, in text sizes from its datum to the middle of the note): on a map, its datum is the middle of the area
    const at = (a.shift || a.anchor.lon != null ? drawing.centreOf?.(a.anchor) : null) ?? anchorOf(a.anchor);
    if (!at) throw new Error(`${name}: the annotation « ${a.text} » is anchored to ${JSON.stringify(a.anchor)}, which is not drawn in the figure`);
    // a note may carry a title (in bold) above its text (one or two lines of detail): a block, as a press chart writes it
    const weight = a.strong ? W.bold : W.regular, label = locale.typo(a.text), body = textWidth(T, label, fsS, weight) > room ? wrapWords(T, label, fsS, weight, room) : [label];
    const head = a.title ? (t => (textWidth(T, t, fsS, W.bold) > room ? wrapWords(T, t, fsS, W.bold, room) : [t]))(locale.typo(a.title)) : [];
    let lines = [...head, ...body]; const wOf = (l, k) => textWidth(T, l, fsS, k < head.length ? W.bold : weight);
    const w = Math.max(...lines.map(wOf)), h = leadS * lines.length;
    if (lines.length > 1 && !late.has(ni)) found_.push({ rule: "wrap", note: ni + 1, lines: lines.length });
    // more notes than the width holds: this one becomes a number, its text under the figure
    // numbered (numbered: true): a circled number at the mark, the note under the figure, as a long text reads best there
    if (a.numbered) { pending.push({ text: a.title ? `${locale.typo(a.title)} ${label}` : label, at, annotation: a, circled: true }); continue; }
    if (onDrawing >= cap) { found_.push({ rule: "notes", note: ni + 1, max: cap }); pending.push({ text: label, at: anchorOf(a.anchor) ?? [0, 0], annotation: a }); continue; }
    // an arrow or a dot asked for is a line to the mark: the note stands far enough from it for the line to be seen
    const tipped = a.connector !== "none" && (a.connector_end === "arrow" || a.connector_end === "dot"), off = Math.max(a.offset ?? 0, tipped ? 1.5 : 0);
    // beside the circle of an area, and its line to the edge of the circle, on the side of the note
    const disc = a.shift ? null : circled(a.anchor), away = gap + (disc?.r ?? 0), rim = b => { if (!disc) return at; const x = Math.min(Math.max(disc.x, b.x), b.x + b.w) - disc.x, y = Math.min(Math.max(disc.y, b.y), b.y + b.h) - disc.y, d = Math.hypot(x, y) || 1; return [disc.x + (x * disc.r) / d, disc.y + (y * disc.r) / d]; };
    let [ax, ay] = at; const tries = a.position ? [positioned(ax, ay, w, h, away, a.position, off, fsS), ...candidates(ax, ay, w, h, away)] : candidates(ax, ay, w, h, away);
    const own = a.shift ? shifted(ax, ay, w, h, gap, a.shift, fsS, bounds) : a.position ? positioned(ax, ay, w, h, away, a.position, off, fsS) : null, ownBox = own && { x: own.p[0], y: own.p[1], w, h };
    // une note que l'auteur a placée tient à sa place dès qu'elle ne touche aucun autre texte (cernée du papier sur les marques)
    // on a new figure an arrow shows its line: a head alone against the letters points at nothing
    const seen = b => { const [u, v] = rim(b), [x, y] = leaderEnd(b, u, v); return Math.hypot(x - u, y - v) >= SHAFT; }, mine = own && freeOfTexts(ownBox, occ, placed, bounds) ? { ...own, leader: a.connector === "none" ? false : own.leader || (!a.shift && (a.connector != null || tipped)), box: ownBox, halo: true } : null,
      near = strict => tries.map(c => ({ ...c, leader: a.connector === "none" ? false : c.leader || (a.connector != null && a.connector !== "none") || tipped, box: { x: c.p[0], y: c.p[1], w, h }, ...(drawing.ground ? { halo: true } : {}) })).find(c => (!strict || !c.leader || seen(c.box)) && free(c.box, occ, placed, bounds) && (!c.leader || !leaderBlocked(c.box, ...rim(c.box), occ, drawing.ground ? placed.filter(p => !(ax >= p.x && ax <= p.x + p.w && ay >= p.y && ay <= p.y + p.h && drawing.ground.some(g => Math.abs(g.x + g.w / 2 - p.x - p.w / 2) < 2 && Math.abs(g.y + g.h / 2 - p.y - p.h / 2) < 2))) : placed)));   // (its line may leave the pictogram it starts from)
    const pointed = alone && a.connector_end === "arrow"; let found = mine && !(pointed && mine.leader && !seen(mine.box)) ? mine : near(pointed);
    // no room beside its mark: the nearest free ground of the drawing, on more and shorter lines if need be, tied to its mark; a number only when nothing holds
    if (!found && !drawing.ground && a.connector !== "none" && a.small_screens !== "hide") {
      if (!late.has(ni)) { late.add(ni); queue.push([ni, a]); continue; }
      const g = roomFurther({ T, label, head, size: fsS, weight, room, lead: leadS, widthOf: wOf, ax, ay, gap: pointed ? Math.max(gap, SHAFT) : gap, occ, placed, bounds });
      if (g) { found = g; if (g.lines.length !== lines.length) found_.push({ rule: "wrap", note: ni + 1, lines: g.lines.length }); lines = g.lines; }
    }
    if (!found && pointed) found = mine ?? near(false);
    if (found) {
      if (disc) [ax, ay] = rim(found.box);
      const b = found.box, look = { stroke: a.shift || disc ? inkOf(a.color, noteInk) : inkOf(a.color, C[F.text.secondary]), "stroke-width": a.shift || disc ? T.stroke.regular : T.stroke.hairline, "data-annotation": "leader" };
      // far from its mark: a line, and an arrow at its end, so the eye finds the mark
      const far = Math.hypot(...((([lx0, ly0]) => [lx0 - ax, ly0 - ay])(leaderEnd(b, ax, ay)))) > FAR * leadS;
      if (far && !(a.shift && a.connector === "none") && (!found.leader || (a.connector_end !== "arrow" && a.connector_end !== "dot"))) { found.leader = true; a = { ...a, connector: a.connector === "none" ? "straight" : a.connector, connector_end: "arrow" }; found_.push({ rule: "arrow", note: ni + 1 }); }
      if (found.leader) {
        // on a map of places, the line leaves the pictogram by the side that faces the note
        const sign = drawing.ground?.find(g => Math.abs(g.x + g.w / 2 - at[0]) < 1.5 && at[1] >= g.y - 1.5 && at[1] <= g.y + g.h / 2 + 1.5), [ax, ay] = !sign ? (disc ? rim(b) : at) : (([cx, cy, r]) => { const [u, v] = leaderEnd(b, cx, cy), d = Math.hypot(u - cx, v - cy) || 1; return [cx + ((u - cx) * r) / d, cy + ((v - cy) * r) / d]; })([sign.x + sign.w / 2, sign.y + sign.h / 2, Math.max(sign.w, sign.h) / 2 + 2]);
        const [lx, ly] = leaderEnd(b, ax, ay);
        // en équerre : d'abord à la verticale de la donnée, puis à l'horizontale jusqu'à la note
        const elbow = a.connector === "elbow" && Math.abs(lx - ax) > 1 && Math.abs(ly - ay) > 1;
        // courbe : un trait de rappel qui part à la verticale de la donnée et s'infléchit vers la note
        const curve = a.connector === "curve" && Math.abs(lx - ax) > 1 && Math.abs(ly - ay) > 1;
        const [sx, sy] = a.connector_end === "arrow" ? underTip(ax, ay, elbow || curve ? ax : lx, ly, a.shift ? T.stroke.strong : T.stroke.hairline) : [ax, ay];
        if (elbow) above.push(`<path d="M${n1(sx)} ${n1(sy)}V${n1(ly)}H${n1(lx)}" fill="none" stroke="${look.stroke}" stroke-width="${look["stroke-width"]}" data-annotation="leader"/>`);
        else if (curve) above.push(`<path d="M${n1(sx)} ${n1(sy)}Q${n1(ax)} ${n1(ly)} ${n1(lx)} ${n1(ly)}" fill="none" stroke="${look.stroke}" stroke-width="${look["stroke-width"]}" data-annotation="leader"/>`);
        else above.push(line(sx, sy, lx, ly, look));
        // le bout du trait, sur la donnée
        if (a.connector_end === "arrow" || a.connector_end === "dot") above.push(leaderTip(a.connector_end, ax, ay, elbow || curve ? ax : lx, ly, look.stroke, a.shift ? T.stroke.strong : T.stroke.hairline));
      }
      // the point the note is about, marked (marker): a dot of the highlight, ringed with paper
      if (a.marker) above.push(`<circle cx="${n1(ax)}" cy="${n1(ay)}" r="${n1(Math.max(3, T.stroke.strong * 1.8))}" fill="${T.data.highlight ?? noteInk}" stroke="${C.paper}" stroke-width="${n1(T.stroke.regular)}" data-annotation="marker"/>`);
      lines.forEach((l, k) => above.push(text(n1(b.x), n1(b.y + fsS + k * leadS), l, { ...sec, "font-size": fsS, fill: inkOf(a.color, noteInk, 4.5), ...(a.strong || k < head.length ? { "font-weight": W.bold } : {}), ...(found.halo ? halo : {}), "data-annotation": "text", ...(editor ? { "data-note": ni, "data-at": `${n1(ax)} ${n1(ay)}` } : {}), "data-fit": n1(wOf(l, k) + 1) })));
      placed.push(b); spoken.push({ kind: "annotation", a }); onDrawing++;
    } else if (a.small_screens === "hide") spoken.push({ kind: "annotation", a });
    else { pending.push({ text: label, at, annotation: a, ...(disc ? { circled: true, disc } : {}) }); found_.push({ rule: "overlap", note: ni + 1 }); }
  }
  // ---- ce qui n'a pas tenu : un numéro sur le dessin, le texte sous la figure, dans l'ordre de lecture ----
  const row = Math.max(leadS, 1);
  pending.sort((p, q) => Math.round(p.at[1] / row) - Math.round(q.at[1] / row) || p.at[0] - q.at[0]);
  // the numbers of the notes go on after those of the places, never the same twice (new figures)
  const from = alone || drawing.alone ? drawing.last_mark ?? 0 : 0;
  pending.forEach((p, i) => {
    const n = locale.formatNumber(i + 1 + from), num = textWidth(T, n, fsS, W.bold), disc = rules >= 1 || p.circled, r = Math.max(fsS * 0.72, num / 2 + 3), w = rules >= 1 && !p.disc ? 2 * r + 2 : num, h = rules >= 1 && !p.disc ? 2 * r + 2 : leadS, [ax, ay] = p.at;
    // la place libre la plus proche : autour de la donnée, puis en s'éloignant, pas à pas, jusqu'à huit lignes
    // the number of a new figure stands clear of the point it names, whose dot is drawn on the datum
    const off = alone && !p.disc ? Math.max(gap / 2, T.trace?.point ?? 0, F.trace?.point ?? 0) + fsS * 0.25 : gap / 2;
    const around = [...candidates(ax, ay, w, h, off).map(c => c.p), ...Array.from({ length: 8 }, (_, r) => (r + 1) * leadS).flatMap(d => [[ax - w / 2, ay - d - h], [ax - w / 2, ay + d], [ax + d, ay - h / 2], [ax - d - w, ay - h / 2], [ax + d, ay - d - h], [ax - d - w, ay - d - h], [ax + d, ay + d], [ax - d - w, ay + d]])];
    const spot = (p.disc && !placed.some(q => q.disc && boxesTouch(q, { x: ax - w / 2, y: ay - h / 2, w, h })) ? { x: ax - w / 2, y: ay - h / 2, w, h, disc: true } : null) ?? around.map(([x, y]) => ({ x, y, w, h })).find(b => free(b, occ, placed, bounds))
      ?? candidates(ax, ay, w, h, off).slice(0, 8).map(c => ({ x: c.p[0], y: c.p[1], w, h })).find(b => b.x >= 0 && b.y >= 0 && b.x + b.w <= bounds.w && b.y + b.h <= bounds.h && !placed.some(q => boxesTouch(b, q)))
      ?? { x: Math.min(Math.max(ax - w / 2, 0), bounds.w - w), y: Math.min(Math.max(ay - h / 2, 0), bounds.h - h), w, h };
    // a number of a note stands in a disc: never read as a value of the drawing (new figures)
    if (disc) { const cx = spot.x + w / 2, cy = spot.y + h / 2; above.push(`<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r)}" fill="${C[F.text.label]}" stroke="${C.paper}" stroke-width="${n1(T.stroke.regular)}" data-annotation="number-disc"/>`, text(n1(cx), n1(cy + fsS * 0.35), n, { "font-size": n1(fsS * 0.85), "font-weight": W.bold, fill: C.paper, "text-anchor": "middle", "data-annotation": "number" })); if (Math.hypot(cx - ax, cy - ay) > r + 2) above.push(line(ax, ay, cx - (cx - ax) * r / Math.hypot(cx - ax, cy - ay), cy - (cy - ay) * r / Math.hypot(cx - ax, cy - ay), { stroke: C[F.text.secondary], "stroke-width": T.stroke.hairline, "data-annotation": "leader" })); }
    else above.push(text(n1(spot.x), n1(spot.y + fsS), n, { "font-size": fsS, "font-weight": W.bold, fill: C[F.text.label], "data-annotation": "number" }));
    placed.push(spot);
    notes.push(locale.typo(locale.labels.annotation_note.replace("{n}", () => n).replace("{text}", () => p.text)));
  });
  for (const p of pending) if (!p.ring) spoken.push(p.annotation ? { kind: "annotation", a: p.annotation } : { kind: p.mark.type === "curve" ? "line" : p.mark.type, m: p.mark });
  // les bandes derrière tout, juste après l'ouverture du SVG ; les traits et les textes par-dessus
  out.svg = drawing.svg.replace(/^(<svg[^>]*>)/, `$1${behind.join("")}`).replace(/<\/svg>$/, `${above.join("")}</svg>`);
  out.labelBoxes = placed;
  if (found_.length) out.readability = [...(drawing.readability || []), ...found_];
  out.notes = [...(drawing.notes || []), ...notes];
  out.essential = [...(drawing.essential || []), ...notes];
  out.spoken = [...(drawing.spoken || []), ...spoken.map(s => (s.kind === "circle" ? locale.typo(locale.labels.circle_said.replace("{row}", () => (Array.isArray(s.c.anchor.rows) ? s.c.anchor.rows.join(", ") : s.c.anchor.to != null ? `${s.c.anchor.row}, ${s.c.anchor.date}–${s.c.anchor.to}` : s.c.anchor.date != null ? `${s.c.anchor.row}, ${s.c.anchor.date}` : s.c.anchor.row))) : s.kind === "annotation" ? locale.typo(locale.labels.annotation_said.replace("{anchor}", () => anchorWords(s.a.anchor)).replace("{text}", () => String(s.a.text).replace(/[.\s]+$/, "")))
    : locale.typo(locale.labels[s.kind === "band" ? "band_said" : s.kind === "box" ? "box_said" : "mark_said"].replace("{label}", () => s.m.label).replace("{at}", () => (s.m.worked ? "" : String(s.m.at ?? ""))).replace("{from}", () => String(s.m.from ?? "")).replace("{to}", () => String(s.m.to ?? "")))))];
  return out;
}
// Une forme qui ne place pas ses notes : la marque qu'elle dit être la ligne (la boîte de son survol, donnée par la forme ou lue sur ses
// marques titrées), dont le texte commence par le libellé ; avec une date, celle qui la porte ; sinon la plus à droite (la fin d'une série).
// La note se pose au milieu du haut de la boîte.
// les marques titrées d'un dessin (<rect>, <circle> ou <path> qui portent un <title>) : leur boîte et leur texte, comme le survol les lit
const attrOf = (a, k) => { const m = new RegExp(`\\s${k}="([^"]*)"`).exec(a); return m ? m[1] : null; };
const unesc = t => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
function titledMarks(svg) {
  const out = [];
  for (const [, tag, a, t] of String(svg).matchAll(/<(rect|circle|path)\b([^>]*)><title>([^<]*)<\/title><\/\1>/g)) {
    const num = k => Number(attrOf(a, k) ?? 0); let b;
    if (tag === "rect") b = { x: num("x"), y: num("y"), w: num("width"), h: num("height") };
    else if (tag === "circle") { const r = num("r"); b = { x: num("cx") - r, y: num("cy") - r, w: 2 * r, h: 2 * r }; }
    else { const pts = pathPoints(attrOf(a, "d") ?? "").flatMap(sp => sp.pts); if (!pts.length) continue; const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; }
    out.push({ ...b, text: unesc(t) });
  }
  return out;
}
const marksIn = d => (d.anchors?.length ? d.anchors : d.hovers?.length ? d.hovers : titledMarks(d.svg));
// the box of the mark of a row, for a circle: the hover box the shape gives for that row (the widest when several)
function ringBoxes(drawing, locale) {
  const hs = marksIn(drawing);
  if (!hs.length && !drawing.anchorOf) return null;
  const one = a => {
    // a point of a line, by its date (and its series): the shape says where it is
    if (a?.date != null && drawing.anchorOf) { const p = drawing.anchorOf(a); return p ? { x: p[0] - 3, y: p[1] - 3, w: 6, h: 6 } : null; }
    const l = locale.typo(String(a?.row ?? "")), low = l.toLowerCase(); if (!l) return null;
    const own = hs.filter(h => (typeof h.row === "string" ? h.row.toLowerCase() === low : h.date != null && String(h.date).toLowerCase() === low ? true : typeof h.text === "string" && (h.text === l || h.text.startsWith(`${l}:`) || h.text.startsWith(`${l},`) || h.text.startsWith(`${l}${locale.colon}`))) && Number.isFinite(h.w));
    return own.reduce((m, x) => (!m || x.w * x.h > m.w * m.h ? x : m), null); };
  // a group of points: several rows ({ rows }), or the points of a line between two dates ({ row, date, to }); one ring round them all
  const union = bs => (bs.length && bs.every(Boolean) ? bs.reduce((m, b) => { const x0 = Math.min(m.x, b.x), y0 = Math.min(m.y, b.y); return { x: x0, y: y0, w: Math.max(m.x + m.w, b.x + b.w) - x0, h: Math.max(m.y + m.h, b.y + b.h) - y0 }; }) : null);
  return a => {
    if (Array.isArray(a?.rows)) return union(a.rows.map(r => one({ row: r })));
    if (a?.to != null && a.date != null) { const ds = hs.map(h => h.point).filter(p => p && p.column === (a.column ?? a.row) && String(p.date) >= String(a.date) && String(p.date) <= String(a.to)).map(p => p.date); return union((ds.length ? ds : [a.date, a.to]).map(d => one({ row: a.row, column: a.column ?? a.row, date: d }))); }
    return one(a);
  };
}
// where a datum is on a drawing: what the shape says, else the box of its mark
export const anchorIn = (drawing, anchor, locale) => (drawing.anchorOf ?? anchorFromHovers(drawing, locale))?.(anchor) ?? null;
function anchorFromHovers(drawing, locale) {
  const hs = marksIn(drawing);
  if (!hs.length) return null;
  return a => {
    const key = a?.row ?? a?.column, date = a?.date != null ? String(a.date) : null;
    if (key == null && date == null) return null;
    const l = key == null ? null : locale.typo(String(key)), low = l?.toLowerCase();
    // un libellé donné par la forme (row, une chaîne) fait foi ; sinon le début du texte, la meilleure suite d'abord : « Korea: 2 » avant
    // « Korea, Rep.: 4 », avant « Korea (North): 1 » ; un rang entier est celui d'une vue combinée, jamais un libellé
    const rank = t => { if (typeof t !== "string" || !t.startsWith(l)) return 9; const r = t.slice(l.length); return /^(?:$|\s*[:›→])/.test(r) ? 0 : /^\s*,/.test(r) ? 1 : /^\s*\(/.test(r) ? 2 : 9; };
    const byRow = l == null ? [] : hs.filter(h => typeof h.row === "string" && h.row.toLowerCase() === low), best = l == null ? 9 : Math.min(...hs.map(h => rank(h.text)));
    const own = l == null ? hs : byRow.length ? byRow : best < 9 ? hs.filter(h => typeof h.row !== "string" && rank(h.text) === best) : [];
    const dated = date != null ? own.filter(h => h.date === date || String(h.text).includes(locale.typo(date))) : own;
    if (date != null && !dated.length && l == null) return null;
    const h = (dated.length ? dated : own).reduce((m, x) => (!m || x.x + x.w > m.x + m.w ? x : m), null);
    return h ? [h.x + h.w / 2, h.y] : null;
  };
}
const anchorWords = a => (a.lon != null ? `${a.lat}, ${a.lon}` : "") + [a.row, a.date, a.column].filter(x => x != null).join(", ");
// The free ground nearest to a mark for a note that finds no room beside it: the whole drawing is looked over, line by line, for the note as it is, then
// narrower, five lines at most. Its line crosses no text, and neither crosses nor runs along another mark.
const crosses = (p, q) => { const side = (a, b, c, d, x, y) => Math.sign((c - a) * (y - b) - (d - b) * (x - a)); return side(p[0], p[1], p[2], p[3], q[0], q[1]) * side(p[0], p[1], p[2], p[3], q[2], q[3]) < 0 && side(q[0], q[1], q[2], q[3], p[0], p[1]) * side(q[0], q[1], q[2], q[3], p[2], p[3]) < 0; };
const fromSeg = ([x, y], [a, b, c, d]) => { const l = (c - a) ** 2 + (d - b) ** 2, t = l ? Math.min(1, Math.max(0, ((x - a) * (c - a) + (y - b) * (d - b)) / l)) : 0; return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)); };
function roomFurther({ T, label, head, size, weight, room, lead, widthOf, ax, ay, gap, occ, placed, bounds }) {
  for (const part of [1, 0.75, 0.55]) {
    const lines = [...head, ...wrapWords(T, label, size, weight, room * part)]; if (lines.length > 5) break;
    const w = Math.max(...lines.map(widthOf)), h = lead * lines.length, spots = [];
    for (let y = bounds.y; y + h <= bounds.y + bounds.h; y += lead / 2) for (let x = bounds.x; x + w <= bounds.x + bounds.w; x += lead) {
      const b = { x, y, w, h }, [lx, ly] = leaderEnd(b, ax, ay), d = Math.hypot(lx - ax, ly - ay); if (d >= gap) spots.push({ b, d, lx, ly });
    }
    spots.sort((p, q) => p.d - q.d || p.b.y - q.b.y || p.b.x - q.b.x);
    for (const { b, d, lx, ly } of spots) {
      if (!free({ x: b.x - gap / 2, y: b.y - gap / 4, w: b.w + gap, h: b.h + gap / 2 }, occ, placed, bounds) || leaderBlocked(b, ax, ay, occ, placed)) continue;
      const from = Math.min(2, d / 2) / d, seg = [ax + (lx - ax) * from, ay + (ly - ay) * from, lx, ly], along = Array.from({ length: Math.max(0, Math.floor((d - 12) / 6) + 1) }, (_, k) => (12 + 6 * k) / d).map(t => [ax + (lx - ax) * t, ay + (ly - ay) * t]);
      // the leader is followed piece by piece, so that only what stands along it is looked at
      const n = Math.ceil(d / CELL), at = k => [ax + ((lx - ax) * k) / n, ay + ((ly - ay) * k) / n];
      if (!Array.from({ length: n }, (_, k) => [at(k), at(k + 1)]).some(p => someNear(occ.segs, p, s => crosses(seg, s))) && !along.some(p => someNear(occ.segs, ends([...p, ...p, 5]), s => fromSeg(p, s) < 5))) return { lines, box: b, leader: true };
    }
  }
  return null;
}
// the label of a line on two, then three lines, each time the narrowest: words stay beside their line before they become a number
function onLines(T, label, size) {
  const words = label.split(" "), wide = l => Math.max(...l.map(x => textWidth(T, x, size, T.type.weight.regular))), cut = n => { let best = null; const go = (from, l) => { if (l.length === n - 1) { const all = [...l, words.slice(from).join(" ")]; if (!best || wide(all) < wide(best)) best = all; return; } for (let k = from + 1; k <= words.length - (n - 1 - l.length); k++) go(k, [...l, words.slice(from, k).join(" ")]); }; if (words.length >= n) go(0, []); return best; };
  return words.length > 14 ? [] : [cut(2), cut(3)].filter(Boolean);
}
function leaderBlocked(b, ax, ay, occ, placed) {
  const [lx, ly] = leaderEnd(b, ax, ay), seg = [ax, ay, lx, ly, 0];
  // un trait de rappel ne traverse aucune étiquette posée (il part de sa donnée, qu'il peut toucher)
  return placed.some(p => segHitsBox(seg, { x: p.x + 1, y: p.y + 1, w: Math.max(0, p.w - 2), h: Math.max(0, p.h - 2) }));
}

// ---------- les mots du titre liés à une série ----------
// Comment une charte porte des mots du titre liés à une série : en couleur de texte soulignée (une couleur foncée assez contrastée sur le
// papier), ou au surligneur (une couleur claire, sur laquelle l'encre des titres se lit). Rien d'autre que la couleur de la série : la charte
// ne choisit que le rendu. null : aucune des deux ne se lit, la légende garde la série.
export function keyLook(T, color) {
  if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color) || color.toUpperCase() === String(T.color.paper).toUpperCase()) return null;
  const onPaper = contrast(color, T.color.paper), titleOn = contrast(T.color.title, color);
  const behind = T.title?.mark?.position === "behind";
  // un surligneur se voit sur le papier (1,5 : la bande d'un trait clair, distincte du fond) et l'encre des titres se lit dessus (4,5)
  const highlighter = onPaper >= 1.5 && titleOn >= 4.5;
  if (behind && highlighter) return { mode: "mark", color };
  if (onPaper >= 3) return { mode: "text", color };
  if (highlighter) return { mode: "mark", color };
  return null;
}
