// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// How a charter renders what it draws (style.render): areas in flat colour (the default), in a wash, in hatching or in dots, or in ink alone; strokes
// regular, rough or double; a grain on the paper; a frame, a cartouche around the title. A charter that says nothing draws exactly as before.
// Three rules hold whatever the charter says. A texture never carries data: the grain of the paper is the same everywhere, and a hatching is the same for
// every class, unless it is what tells classes apart, and then the legend shows it. The irregular comes from a seed, the figure and the charter: the same
// inputs give the same image, to the byte. Nothing here is an image or a noise filter: short SVG patterns and shapes, which a PDF writes too.
import { BLACK, contrast, dE, lab, mix, simulate, toOklab } from "./color.mjs";
import { mergeTheme } from "./theme-core.mjs";
import { HATCH_TURN, n1, PLAIN_HAND } from "./svg.mjs";
import { pathOf } from "./pathdata.mjs";
import { THRESHOLDS } from "./derive.mjs";
import { VISIONS } from "./cvd.mjs";
import { darkOf, greyOf, greyPlan } from "./output/tone.mjs";

export const RENDER_DEFAULTS = {
  paper: { grain: "none", ink: "ink", opacity: 0.06, step: 9 },
  fill: { kind: "flat", layers: 2, opacity: [0.8, 0.95], edge: 0, jitter: 0.6, small: 60, lines: "/", step: 5, width: 0.8, stroke_len: 13, pressure: 0.6 },
  stroke: { kind: "regular", rough: 0.5 },
  ornament: { frame: "none", cartouche: false, acacia: false, title_rule: "none" },   // title_rule: a rule under the title (single or double), in place of a cartouche
  outline: { ink: "none", width: 0.9 },   // the edge of every bar, part, area, cell and zone, in one ink: a pale colour keeps its limit
  legend: { swatch: "square" },
};
export const KINDS = { grain: ["none", "fibre", "dots"], fill: ["flat", "wash", "hatch", "dots", "ink", "grey", "pencil", "inkwash"], stroke: ["regular", "rough", "double", "pencil", "pen"], frame: ["none", "single", "double"], lines: ["/", "\\", "-", "|"], swatch: ["square", "round"] };
const OUTLINE_MANY = 60, OUTLINE_SMALL = 2 / 3;   // from that many areas in a drawing (a map of communes), the outline is thinner
const INKS = ["ink", "ink_2", "ink_3", "ink_4", "accent", "line"];
// [path, lowest, highest] of each number a charter may give
const RANGES = [["paper.opacity", 0, 0.12], ["paper.step", 4, 24], ["fill.layers", 1, 3], ["fill.edge", 0, 2], ["fill.jitter", 0, 1.5], ["fill.small", 0, 400], ["fill.step", 3, 16], ["fill.width", 0.3, 3], ["stroke.rough", 0, 2], ["fill.stroke_len", 6, 20], ["fill.pressure", 0, 1], ["outline.width", 0.3, 2]];
export const renderOf = T => mergeTheme(RENDER_DEFAULTS, T.render ?? {});
// what a drawing reads: every value of its place and kind, else the default. A charter loaded from a file may carry any JSON, and these values go
// into the attributes of an SVG: a choice is one of its list, a number a finite number in its range, nothing else ever gets through
export function safeRender(r) {
  const out = structuredClone(RENDER_DEFAULTS), put = (p, v) => { const ks = p.split("."); ks.slice(0, -1).reduce((x, k) => x[k], out)[ks.at(-1)] = v; };
  for (const [p, list] of [["paper.grain", KINDS.grain], ["fill.kind", KINDS.fill], ["stroke.kind", KINDS.stroke], ["ornament.frame", KINDS.frame], ["ornament.title_rule", KINDS.frame], ["fill.lines", KINDS.lines], ["paper.ink", INKS], ["outline.ink", ["none", ...INKS]], ["legend.swatch", KINDS.swatch]]) if (list.includes(get(r, p))) put(p, get(r, p));
  for (const [p, lo, hi] of RANGES) { const v = get(r, p); if (typeof v === "number" && v >= lo && v <= hi && (p !== "fill.layers" || Number.isInteger(v))) put(p, v); }
  const o = r?.fill?.opacity; if (Array.isArray(o) && o.length === 2 && o.every(v => typeof v === "number" && v >= 0.35 && v <= 1) && o[0] <= o[1]) put("fill.opacity", [...o]);
  if (typeof r?.ornament?.cartouche === "boolean") put("ornament.cartouche", r.ornament.cartouche);
  if (typeof r?.ornament?.acacia === "boolean") put("ornament.acacia", r.ornament.acacia);
  return out;
}
// the errors of place and kind, which a drawing would not follow
export const renderShapeProblems = T => (T.render == null ? [] : renderProblems(T).filter(([, k]) => ["render.choice", "render.range", "render.opacity", "render.cartouche", "render.acacia"].includes(k)));
export const isPlain = r => r.fill.kind === "flat" && r.stroke.kind === "regular" && r.paper.grain === "none" && r.ornament.frame === "none" && !r.ornament.cartouche && r.ornament.title_rule === "none" && r.outline.ink === "none" && r.legend.swatch === "square";

// ---------- the seed ----------
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export function seeded(s) { let a = hash(s); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- what the validator says : [level, key of the message, its values] ----------
const get = (o, p) => p.split(".").reduce((x, k) => x?.[k], o);
export function renderProblems(T) {
  if (T.render == null) return [];
  const out = [], r = renderOf(T), C = T.color, D = T.data, paper = C.paper;
  for (const [p, list] of [["paper.grain", KINDS.grain], ["fill.kind", KINDS.fill], ["stroke.kind", KINDS.stroke], ["ornament.frame", KINDS.frame], ["fill.lines", KINDS.lines], ["paper.ink", INKS], ["outline.ink", ["none", ...INKS]], ["legend.swatch", KINDS.swatch]]) if (!list.includes(get(r, p))) out.push(["error", "render.choice", { path: p, v: String(get(r, p)), list: list.join(", ") }]);
  for (const [p, lo, hi] of RANGES) { const v = get(r, p); if (typeof v !== "number" || !(v >= lo && v <= hi) || (p === "fill.layers" && !Number.isInteger(v))) out.push(["error", "render.range", { path: p, v: String(v), lo, hi }]); }
  const o = r.fill.opacity;
  if (!Array.isArray(o) || o.length !== 2 || !o.every(v => typeof v === "number" && v >= 0.35 && v <= 1) || o[0] > o[1]) out.push(["error", "render.opacity", { v: JSON.stringify(o) }]);
  if (typeof r.ornament.cartouche !== "boolean") out.push(["error", "render.cartouche", {}]);
  if (typeof r.ornament.acacia !== "boolean") out.push(["error", "render.acacia", {}]);
  if (out.length) return out;
  if (r.outline.ink !== "none" && contrast(C[r.outline.ink] ?? paper, paper) < THRESHOLDS.graphic) out.push(["error", "render.outline_faint", { color: C[r.outline.ink], ratio: contrast(C[r.outline.ink] ?? paper, paper).toFixed(2), need: THRESHOLDS.graphic }]);
  // the grain of the paper stays below what could be read as a class: faint, and of another kind than the fill of areas
  if (r.paper.grain !== "none") {
    const D2 = darkOf(T).theme.color, seen = Math.max(contrast(mix(paper, C[r.paper.ink], r.paper.opacity * 2.5), paper), contrast(mix(D2.paper, D2[r.paper.ink] ?? D2.ink, r.paper.opacity * 2.5), D2.paper));   // by day and by night
    if (seen > 1.6) out.push(["error", "render.grain_seen", { ratio: seen.toFixed(2) }]);
    if ((r.paper.grain === "dots" && ["dots", "ink"].includes(r.fill.kind)) || (r.paper.grain === "fibre" && ["hatch", "pencil"].includes(r.fill.kind))) out.push(["error", "render.grain_like", { grain: r.paper.grain, fill: r.fill.kind }]);
  }
  // a wash lightens every colour: what a figure puts forward still stands out, and colours told apart stay apart, by the same thresholds
  // lavis ou crayon : la couleur vue, l'aplat mêlé au papier ; la mise en avant et l'écart entre classes doivent tenir
  if (r.fill.kind === "wash" || r.fill.kind === "pencil" || r.fill.kind === "inkwash") {
    const share = r.fill.kind === "pencil" ? PENCIL_SHARE : o[0], at = c => mix(paper, c, share), hi = contrast(at(D.highlight), paper);
    if (hi < THRESHOLDS.graphic) out.push(["error", "render.faint", { color: D.highlight, ratio: hi.toFixed(2), need: THRESHOLDS.graphic }]);
    const cat = [...new Set(D.categorical.map(c => c.toUpperCase()))];
    for (let i = 0; i < cat.length; i++) for (let j = i + 1; j < cat.length; j++) {
      const was = Math.min(...VISIONS.map(k => dE(simulate(cat[i], k), simulate(cat[j], k)))), now = Math.min(...VISIONS.map(k => dE(simulate(at(cat[i]), k), simulate(at(cat[j]), k))));
      if (was >= THRESHOLDS.step_difference && now < THRESHOLDS.step_difference) out.push(["error", "render.apart", { a: cat[i], b: cat[j], gap: now.toFixed(1), need: THRESHOLDS.step_difference }]);
    }
  }
  if (r.fill.kind === "ink" && D.categorical.length > LADDER.length) out.push(["warning", "render.ink_many", { n: D.categorical.length, most: LADDER.length }]);
  return out;
}

// ---------- in ink alone: each colour of an area becomes a pattern of ink, from the farthest from the paper (solid) to the nearest (paper) ----------
const INK_LAYERS = { land: { blank: true, bare: true }, official: { blank: true, bare: true }, green: { dots: true, step: 7 }, forest: { lines: "/", step: 6 }, lake: { blank: true },
  mass: { solid: true }, building: { solid: true }, country: { lines: "/", step: 5 }, area: { blank: true } };
const INK_PAPER = 12, INK_SOLID = 25, INK_LIGHT = { lines: "/", step: 6 };   // in CIE L*: under 12 from the paper, a ground colour is the paper; from 25, solid ink
const LADDER = [{ solid: true }, { lines: "/", step: 3 }, { lines: "\\", step: 4 }, { lines: "-", step: 4 }, { dots: true, step: 4 }, { lines: "|", step: 6 }, { lines: "/", step: 7 }, { dots: true, step: 7 }, { blank: true }];

// the colours that fill a surface in a piece of SVG (a bar, a region), which a style may dress
const AREA = /<(rect|path|polygon)\b([^>]*?)(\/?)>/g;
const attrsOf = s => Object.fromEntries([...s.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
const isHex = v => /^#[0-9a-fA-F]{6}$/.test(v ?? "");
export const areaColours = svgs => [...new Set(svgs.flatMap(s => [...s.matchAll(AREA)].map(m => attrsOf(m[2]).fill).filter(isHex).map(c => c.toUpperCase())))];

export const WASH_SHARE = 0.08, ROUGH_MAX = 1500, PENCIL_SHARE = 0.62;   // a long line (all the boundaries of a map) stays regular: wavering it would double its weight
const GEO = { rect: ["x", "y", "width", "height", "rx", "ry"], path: ["d"], polygon: ["points"] }, KEEP = ["fill-rule", "clip-path", "transform"];
const write = o => Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => ` ${k}="${v}"`).join("");
const dOf = list => list.map(([c, ...p]) => `${c}${p.map(n1).join(" ")}`).join("");

// A style for one figure: `seed` names it (the figure and the charter), `colours` are all the colours of its areas, so that each keeps the same dress in
// the drawing and in the legend.
export function styler(T, { seed = "", colours = [], alone = false } = {}) {
  const r = safeRender(renderOf(T)), C = T.color, paper = C.paper.toUpperCase(), plain = isPlain(r);
  if (plain) return PLAIN_HAND;
  const rnd = seeded(`${seed}|${T.name ?? ""}`), id = `r${hash(`${seed}|${T.name ?? ""}`).toString(36)}`, defs = new Map(), F = r.fill;
  const between = (a, b) => Math.round((a + (b - a) * rnd()) * 100) / 100, shake = a => (rnd() - 0.5) * 2 * a;
  const ink = C.ink, dark = c => mix(c, BLACK, 0.35);
  // ink alone: the colours of the data ranked by their place in the charter's palettes (the darkest step of a ramp in solid ink), which a night
  // keeps step for step: at night, the same pattern for the same class as by day
  // in greys: the plan of the grey version of a figure (engine/lib/output/tone.mjs): each colour to its grey, and classes too close in grey to lines
  const greys = F.kind !== "grey" ? null : (() => { const list = typeof colours === "function" ? colours() : colours; return greyPlan({ legend: list.map(c => ({ shape: "box", fill: c })), paper: C.paper, areas: new Set(list) }); })();
  // the colours of the data (the charter's palettes) are ranked against each other, each its own pattern; any other colour of an area (the
  // ground of a map: buildings, fields, water) by its distance alone: near the paper, paper; far from it, solid ink; between, a light hatching; the
  // colours of the charter's rules (line, line_soft), a light hatching by day and by night
  const far = c => Math.abs(lab(c)[0] - lab(paper)[0]), told = F.kind !== "ink" ? [] : (typeof colours === "function" ? colours() : colours).filter(c => c !== paper);
  const order = [...new Set([T.data.highlight, T.data.accent, ...(T.data.categorical ?? []), ...[...(T.data.sequential ?? [])].reverse(), ...(T.data.diverging ?? [])].filter(Boolean).map(c => c.toUpperCase()))], ofData = new Set(order);
  const rules = new Set([C.line, C.line_soft].filter(Boolean).map(c => c.toUpperCase()));
  const data = told.filter(c => ofData.has(c.toUpperCase()) && !rules.has(c.toUpperCase())).sort((a, b) => order.indexOf(a.toUpperCase()) - order.indexOf(b.toUpperCase())), ground = c => (rules.has(c.toUpperCase()) ? INK_LIGHT : far(c) < INK_PAPER ? LADDER.at(-1) : far(c) >= INK_SOLID ? LADDER[0] : INK_LIGHT);
  const ranks = new Map([...told.filter(c => !data.includes(c)).map(c => [c, ground(c)]), ...data.map((c, i) => [c, LADDER[data.length <= 1 ? 0 : Math.round(i * Math.min(LADDER.length - 1, data.length - 1) / (data.length - 1))]])]);
  const pattern = (key, { ground, color, lines, step, width, dots }) => {
    if (!defs.has(key)) {
      const pid = `${id}-${defs.size + 1}`, rot = HATCH_TURN[lines] ?? 0, mark = dots ? `<circle cx="${n1(step / 2)}" cy="${n1(step / 2)}" r="${n1(width)}" fill="${color}"/>` : `<line x1="0" y1="${n1(step / 2)}" x2="${n1(step)}" y2="${n1(step / 2)}" stroke="${color}" stroke-width="${n1(width)}"/>`;
      defs.set(key, { pid, svg: `<pattern id="${pid}" data-${dots ? "dots" : "lines"}="${dots ? 1 : lines}" data-step="${step}" data-width="${width}" data-color="${color}" data-ground="${ground}" patternUnits="userSpaceOnUse" width="${step}" height="${step}"${rot ? ` patternTransform="rotate(${rot})"` : ""}><rect x="0" y="0" width="${step}" height="${step}" fill="${ground}"/>${mark}</pattern>` });
    }
    return `url(#${defs.get(key).pid})`;
  };
  // Le crayon de couleur : des traits effilés (chemins fermés), un grain écrit une fois par figure (jeux A, B, C) et appelé par chaque couleur ;
  // une couleur foncée prend A et B (sa valeur). `lines` : des hachures.
  // sur un petit dessin, moins de traits : le grain ne coûte jamais plus d'environ 6 % du dessin (R7 : +20 % compressé au plus)
  const PEN = 36, sets = new Map();
  let thin = 1;
  const strokesOf = (n, angle) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const ang = (angle + shake(8)) * Math.PI / 180, len = F.stroke_len * (0.7 + 0.6 * rnd()), w = 0.35 + 0.8 * F.pressure * (0.5 + 0.5 * rnd()), bend = shake(len * 0.05);
      const cx = PEN * rnd(), cy = PEN * rnd(), ux = Math.cos(ang) * len / 2, uy = Math.sin(ang) * len / 2, nx = -Math.sin(ang), ny = Math.cos(ang);
      for (const ox of [-PEN, 0, PEN]) for (const oy of [-PEN, 0, PEN]) {
        const x = cx + ox, y = cy + oy, h = len / 2;
        if (x + h < 0 || x - h > PEN || y + h < 0 || y - h > PEN) continue;
        // départ, contrôle et arrivée relatifs : un trait tient en une trentaine de caractères
        out.push(`M${n1(x - ux)} ${n1(y - uy)}q${n1(ux + nx * (w + bend))} ${n1(uy + ny * (w + bend))} ${n1(2 * ux)} ${n1(2 * uy)}q${n1(-ux - nx * (w - bend))} ${n1(-uy - ny * (w - bend))} ${n1(-2 * ux)} ${n1(-2 * uy)}z`);
      }
    }
    return out.join("");
  };
  const set = (name, n, angle) => {
    if (!sets.has(name)) { const sid = `${id}-p${name}`; sets.set(name, sid); defs.set(`set-${name}`, { pid: sid, svg: `<path id="${sid}" d="${strokesOf(Math.max(2, Math.round(n * thin)), angle)}"/>` }); }
    return sets.get(name);
  };
  // L'encre et le lavis : un lavis (la teinte de la couleur) et, par-dessus, des coups de pinceau sec, des faisceaux de trois à six soies effilées
  // d'une encre plus sombre, écrits une fois par figure et appelés par chaque couleur ; la couleur foncée en reçoit deux jeux
  const INK = 112, brushOf = (n, angle) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const cx = INK * rnd(), cy = INK * rnd(), ang = (angle + shake(25)) * Math.PI / 180, len = 10 + 18 * rnd(), wd = 3 + 4 * rnd(), ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux;
      for (let j = 0, m = 3 + Math.floor(4 * rnd()); j < m; j++) {
        const off = shake(wd / 2), t0 = 0.25 * rnd(), t1 = 0.6 + 0.4 * rnd(), w = 0.3 + 0.5 * rnd(), bend = shake(1);
        const ax = cx + ux * len * t0 + nx * off, ay = cy + uy * len * t0 + ny * off, bx = cx + ux * len * t1 + nx * off, by = cy + uy * len * t1 + ny * off, mx = (ax + bx) / 2, my = (ay + by) / 2;
        
        out.push(`M${n1(ax)} ${n1(ay)}Q${n1(mx + nx * (w + bend))} ${n1(my + ny * (w + bend))} ${n1(bx)} ${n1(by)}Q${n1(mx - nx * (w - bend))} ${n1(my - ny * (w - bend))} ${n1(ax)} ${n1(ay)}Z`);
      }
    }
    return out.join("");
  };
  const brushSet = (name, n, angle) => {
    if (!sets.has(name)) { const sid = `${id}-p${name}`; sets.set(name, sid); defs.set(`set-${name}`, { pid: sid, svg: `<path id="${sid}" d="${brushOf(Math.max(4, Math.round(n * thin)), angle)}"/>` }); }
    return sets.get(name);
  };
  const inkTile = fill => {
    const key = `ink-${fill}`;
    if (!defs.has(key)) {
      const L = Math.min(1, Math.max(0, toOklab(fill)[0])), brush = mix(fill, C.ink, 0.7);
      const uses = [`<use href="#${brushSet("i", 6, -35)}" fill="${brush}" fill-opacity="0.85"/>`];
      const pid = `${id}-${defs.size + 1}`;
      defs.set(key, { pid, svg: `<pattern id="${pid}" data-pencil="1" data-step="${INK}" data-color="${fill}" data-ground="${fill}" patternUnits="userSpaceOnUse" width="${INK}" height="${INK}"><rect x="0" y="0" width="${INK}" height="${INK}" fill="${fill}"/>${uses.join("")}</pattern>` });
    }
    return `url(#${defs.get(key).pid})`;
  };
  const pencil = (fill, lines = null) => {
    const key = `pen-${fill}-${lines ?? ""}`;
    if (!defs.has(key)) {
      const L = Math.min(1, Math.max(0, toOklab(fill)[0])), base = lines ? HATCH_TURN[lines] ?? HATCH_TURN["/"] : -58, tag = lines ? `h${"/\\-|".indexOf(lines)}` : "";
      const uses = [`<use href="#${set(`a${tag}`, 32, base)}" fill="${fill}"/>`];
      if (L < 0.72) uses.push(`<use href="#${set(`b${tag}`, 22, base)}" fill="${fill}"/>`);
      if (!lines && F.layers > 1) uses.push(`<use href="#${set("c", 6 * (F.layers - 1), base + 90)}" fill="${mix(paper, fill, 0.6)}"/>`);
      const pid = `${id}-${defs.size + 1}`, ground = lines ? mix(paper, fill, 0.1) : mix(paper, fill, 0.45 + 0.15 * (1 - L));
      defs.set(key, { pid, svg: `<pattern id="${pid}" data-pencil="1" data-step="${PEN}" data-color="${fill}" data-ground="${ground}" patternUnits="userSpaceOnUse" width="${PEN}" height="${PEN}"><rect x="0" y="0" width="${PEN}" height="${PEN}" fill="${ground}"/>${uses.join("")}</pattern>` });
    }
    return `url(#${defs.get(key).pid})`;
  };
  // the geometry of a shape moved: every point by up to `a`, or all of it by (dx, dy); a rectangle only shrinks, so that a bar never grows
  const moved = (tag, a, { amp = 0, dx = 0, dy = 0 }) => {
    if (tag === "rect") { const x = +a.x || 0, y = +a.y || 0, w = +a.width, h = +a.height, m = Math.min(amp || Math.hypot(dx, dy), w / 4, h / 4), l = m * rnd(), t = m * rnd(); return { x: n1(x + l), y: n1(y + t), width: n1(Math.max(0, w - l - m * rnd())), height: n1(Math.max(0, h - t - m * rnd())), rx: a.rx, ry: a.ry }; }
    if (tag === "polygon") { const p = a.points.trim().split(/[ ,]+/).map(Number); return { points: p.map((v, i) => n1(v + (amp ? shake(amp) : i % 2 ? dy : dx))).join(" ") }; }
    return { d: dOf(pathOf(a.d).map(([c, ...p]) => [c, ...p.map((v, i) => v + (amp ? shake(amp) : i % 2 ? dy : dx))])) };
  };
  const box = (tag, a) => {
    if (tag === "rect") return (+a.width || 0) * (+a.height || 0);
    const p = tag === "polygon" ? a.points.trim().split(/[ ,]+/).map(Number) : pathOf(a.d).flatMap(([, ...v]) => v), xs = p.filter((_, i) => i % 2 === 0), ys = p.filter((_, i) => i % 2);
    return xs.length ? (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) : 0;
  };
  const geo = (tag, a) => Object.fromEntries([...GEO[tag], ...KEEP].map(k => [k, a[k]]));
  // The wash. A short shape (a bar, a building) is drawn again a little off, its edges irregular; a long one (all the regions of a class) is repeated by
  // reference, shifted, which costs a few bytes: what is added stays within WASH_SHARE of the drawing, the largest shapes first.
  const SHORT = 600, subpaths = d => (d?.match(/[mM]/g) ?? []).length;
  let chosen = null, at = 0, uses = 0, left = 0;   // left: what the drawing may still gain, shared by the wash and the wavering of lines
  function choose(svg) {
    const list = [...svg.matchAll(AREA)].map((m, i) => { const a = attrsOf(m[2]), f = a.fill?.toUpperCase(), len = (a.d ?? a.points ?? "").length; return isHex(f) && f !== paper && !a["data-texture"] ? { i, size: box(m[1], a), cost: len > SHORT ? 70 * (F.layers - 1) : (len + 60) * (box(m[1], a) < F.small ? 1 : F.layers - 1 + (F.edge > 0 ? 1 : 0)) } : null; }).filter(Boolean);
    const out = new Set();
    for (const x of list.sort((p, q) => q.size - p.size || p.i - q.i)) { if (x.cost > left) continue; left -= x.cost; out.add(x.i); }
    return out;
  }
  // l'encre et le lavis : le lavis de l'aquarelle, dont chaque couche est peinte d'une tuile (la couleur, et des coups de pinceau sec d'une encre
  // plus sombre) au lieu de la couleur seule : aucun tracé de plus ; une couleur très claire (la terre d'une carte, un fond) reste un lavis seul
  function area(whole, tag, s, close) {
    const out = areaOf(whole, tag, s, close);
    if (F.kind !== "inkwash") return out;
    const { fill, width, height } = attrsOf(s);
    // a thin bar shows only scraps of the brush strokes, on some bars and not on others: on a new figure it is a wash alone
    if (alone && tag === "rect" && Math.min(+width, +height) < INK * 0.4) return out;
    return !isHex(fill) || fill.toUpperCase() === paper || toOklab(fill)[0] > 0.86 ? out : out.split(` fill="${fill}"`).join(` fill="${inkTile(fill.toUpperCase())}"`);
  }
  function areaOf(whole, tag, s, close) {
    const n = at++, a = attrsOf(s), fill = a.fill?.toUpperCase();
    if (!isHex(fill) || fill === paper || a["data-texture"]) return whole;
    if (a["data-arrow"]) return F.kind === "ink" || F.kind === "grey" ? whole.replace(/ fill="#[0-9a-fA-F]{6}"/, ` fill="${F.kind === "ink" ? ink : greyOf(fill)}"`) : whole;   // an arrow is a sign, in one flat ink from its start to its head
    if (F.kind === "hatch" || F.kind === "dots") return whole.replace(/ fill="#[0-9a-fA-F]{6}"/, ` fill="${pattern(fill, { ground: mix(paper, fill, 0.3), color: fill, lines: F.lines, step: F.step, width: F.width, dots: F.kind === "dots" })}"`);
    if (F.kind === "pencil") return whole.replace(/ fill="#[0-9a-fA-F]{6}"/, ` fill="${pencil(fill, KINDS.lines.includes(a["data-pencil-lines"]) ? a["data-pencil-lines"] : null)}"`);
    if (F.kind === "grey") { const g = greys.of(fill); return whole.replace(/ stroke="(#[0-9a-fA-F]{6})"/, (m, c) => ` stroke="${greyOf(c)}"`).replace(/ fill="#[0-9a-fA-F]{6}"/, ` fill="${g.lines ? pattern(`grey-${fill}`, { ground: g.grey, color: contrast(g.grey, BLACK) > 7 ? mix(BLACK, paper, 0.25) : mix(paper, BLACK, 0.05), lines: g.lines, step: g.step, width: 1.1 }) : g.grey}"`); }
    if (F.kind === "ink") {
      // an arrowhead (a small filled triangle: M, L, L, Z) is a sign, not an area: solid ink, never a pattern, so a route reads on a busy map
      if (tag === "path" && /^M[-\d. ]+L[-\d. ]+L[-\d. ]+Z$/.test(a.d ?? "")) return whole.replace(/ fill="#[0-9a-fA-F]{6}"/, ` fill="${ink}"`);
      const k = ranks.get(fill) ?? LADDER[0], to = k.solid ? ink : k.blank ? paper : pattern(`ink-${fill}`, { ground: paper, color: ink, lines: k.lines ?? "/", step: k.step, width: k.dots ? 0.9 : 0.8, dots: k.dots });
      return whole.replace(/ stroke="#[0-9a-fA-F]{6}"/, ` stroke="${ink}"`).replace(/ fill="#[0-9a-fA-F]{6}"/, ` fill="${to}"${k.blank && !k.bare && !a.stroke ? ` stroke="${ink}" stroke-width="${T.stroke.hairline}"` : ""}`);
    }
    if (F.kind !== "wash" && F.kind !== "inkwash") return whole;
    const len = (a.d ?? a.points ?? "").length, long = len > SHORT, small = box(tag, a) < F.small, rich = chosen.has(n), under = [], top = [];
    // the shape itself, translucent; and, on a long one with few parts, an edge that dries darker
    const edge = rich && long && F.edge > 0 && !a.stroke && subpaths(a.d) <= 8 ? ` stroke="${dark(fill)}" stroke-width="${F.edge}" stroke-opacity="0.5" stroke-linejoin="round"` : "";
    // une forme déjà translucide (un cartouche) : les deux opacités se multiplient, un seul attribut
    const op = between(...F.opacity), had = a["fill-opacity"];
    let own = (had == null ? whole : whole.replace(/ fill-opacity="[^"]*"/, "")).replace(/ fill="#[0-9a-fA-F]{6}"/, m => `${m} fill-opacity="${had == null ? op : Math.round(+had * op * 100) / 100}"${edge}`);
    if (!rich) return own;
    if (long) {
      // repeated by reference, shifted: the shape needs a name
      const ref = a.id ?? `${id}-a${++uses}`; if (!a.id) own = own.replace(/^<(\w+)/, `<$1 id="${ref}"`);
      for (let k = 1; k < F.layers; k++) top.push(`<use href="#${ref}" x="${n1(shake(F.jitter * 2))}" y="${n1(shake(F.jitter * 2))}" opacity="${between(0.2, 0.32)}" pointer-events="none" aria-hidden="true"/>`);
      return close ? own + top.join("") : own;   // after the element: one with children is closed further on, and its copies are left out
    }
    const g = geo(tag, a);
    if (small) under.push(`<${tag}${write({ ...g, ...moved(tag, a, { dx: shake(F.jitter), dy: shake(F.jitter) }) })} fill="${fill}" fill-opacity="0.3"/>`);
    else for (let k = 1; k < F.layers; k++) under.push(`<${tag}${write({ ...g, ...moved(tag, a, { amp: F.jitter }) })} fill="${fill}" fill-opacity="${between(0.18, 0.32)}"/>`);
    if (F.edge > 0 && !small) top.push(`<${tag}${write({ ...g, ...moved(tag, a, { amp: F.jitter * 0.6 }) })} fill="none" stroke="${dark(fill)}" stroke-width="${F.edge}" stroke-opacity="0.5" stroke-linejoin="round" pointer-events="none"/>`);
    // an element with children (a title for hover) keeps them: its edge would go inside it, so it has none
    return `${under.join("")}${own}${close ? top.join("") : ""}`;
  }
  // le double au graphite d'un trait : plus fin, plus clair, décalé de 0,6 px au plus (dans sa géométrie), interrompu de loin en loin
  const twinOf = (a, st, w, tag = "path") => {
    const dx = shake(0.6) / Math.SQRT2, dy = shake(0.6) / Math.SQRT2, look = ` fill="none" stroke="${mix(paper, st, 0.55)}" stroke-width="${n1(Math.min(between(0.5, 1.4), Math.max(w, 0.5)))}" stroke-dasharray="${n1(between(40, 120))} ${n1(between(1.5, 4))}" stroke-linecap="round" pointer-events="none" aria-hidden="true"`;
    if (tag === "line") return `<line x1="${n1(+a.x1 + dx)}" y1="${n1(+a.y1 + dy)}" x2="${n1(+a.x2 + dx)}" y2="${n1(+a.y2 + dy)}"${look}/>`;
    return `<path d="${moved("path", a, { dx, dy }).d}"${look}/>`;
  };
  // a line drawn by a figure (a road, a boundary, a trace): rough or double
  function strokes(svg) {
    if (r.stroke.kind === "regular" && F.kind !== "ink" && F.kind !== "grey") return svg;
    return svg.replace(/<(path|line)\b([^>]*?)\/>/g, (whole, tag, s) => {
      const a = attrsOf(s), st = a.stroke, w = Number(a["stroke-width"] ?? 1);
      if (!isHex(st)) return whole;
      // le contour d'une aire, au graphite : son double seul, sans remplissage, après elle
      if (tag === "path" && a.fill !== "none") return r.stroke.kind === "pencil" && F.kind !== "ink" && F.kind !== "grey" && (a.d ?? "").length <= ROUGH_MAX * 4 && (left -= (a.d ?? "").length + 80) >= 0 ? whole + twinOf(a, st, w) : whole;
      let out = whole;
      if (F.kind === "ink") out = out.replace(/ stroke="#[0-9a-fA-F]{6}"/, ` stroke="${contrast(st, paper) < 1.6 ? paper : ink}"`);
      // in ink alone, a route (an itinerary) is stronger than the streets it follows: a paper casing under it, the line four-fifths thicker
      if (F.kind === "ink" && a["data-layer"] === "itinerary") { const wide = n1(w * 1.8); out = out.replace(/ stroke-width="[^"]*"/, ` stroke-width="${wide}"`); out = out.replace(/ stroke="[^"]*"/, ` stroke="${paper}"`).replace(/ stroke-width="[^"]*"/, ` stroke-width="${n1(w * 1.8 + 4)}"`).replace(/ data-layer="[^"]*"/, "") + out; }
      if (F.kind === "grey") out = out.replace(/ stroke="#[0-9a-fA-F]{6}"/, ` stroke="${greyOf(st)}"`);
      if (r.stroke.kind === "rough" && tag === "path" && (a.d ?? "").length <= ROUGH_MAX && (left -= (a.d ?? "").length) >= 0) out = out.replace(/ d="[^"]*"/, ` d="${moved("path", a, { amp: r.stroke.rough }).d}"`);
      // le graphite : le trait, puis un second plus fin et plus clair, décalé de 0,6 px au plus, d'une épaisseur qui change d'un trait à l'autre et
      // interrompu de loin en loin ; à graine fixe. La géométrie du trait principal ne bouge pas
      if (r.stroke.kind === "pencil" && (left -= (a.d ?? "").length + 80) >= 0) out += twinOf(a, st, w, tag);
      // la plume : deux tracés de plus, de la même encre, un peu décalés et d'épaisseur changeante (un contour nerveux)
      if (r.stroke.kind === "pen" && tag === "path" && (a.d ?? "").length <= ROUGH_MAX && (left -= (a.d ?? "").length + 160) >= 0) for (let k = 0; k < 1; k++) out += `<path d="${moved("path", a, { amp: 0.7 }).d}" fill="none" stroke="${st}" stroke-width="${n1(Math.max(0.4, w * between(0.4, 0.9)))}" stroke-opacity="${between(0.5, 0.85)}" stroke-linecap="round" stroke-linejoin="round" pointer-events="none" aria-hidden="true"/>`;
      // le double trait de la gravure : deux filets fins de l'encre du trait, le papier presque nu entre eux (un trait large ne s'alourdit plus)
      if (r.stroke.kind === "double" && w >= 2 && !a["data-arrow"]) { const outer = out.replace(/ stroke-width="[^"]*"/, ` stroke-width="${n1(w + 1.4)}"`).replace(/ (id|data-[\w-]+)="[^"]*"/g, ""); out = outer + out.replace(/ stroke="[^"]*"/, ` stroke="${mix(paper, F.kind === "ink" ? paper : st, F.kind === "ink" ? 0 : 0.1)}"`).replace(/ stroke-width="([^"]*)"/, (m, x) => ` stroke-width="${n1(Math.max(0.6, Number(x) - 0.2))}"`); }
      return out;
    });
  }
  // the outline: a shape that shows data (a bar, a part, a zone) is edged in the ink of the charter, whatever edge it had; never the paper, a rule, a see-through
  // band, the ground of a location map (data-layer) or the head of an arrow
  const O = r.outline, edgeInk = O.ink === "none" ? null : C[O.ink], isShape = (tag, a) => isHex(a.fill) && ![paper, ...rules].includes(a.fill.toUpperCase()) && !a["data-texture"] && !a["data-layer"] && !a["fill-opacity"] && !a["data-annotation"] && !a["data-arrow"] && !(tag === "path" && /^M[-\d. ]+L[-\d. ]+L[-\d. ]+Z$/.test(a.d ?? ""));
  function outlined(svg) {
    if (!edgeInk) return svg;
    const n = [...svg.matchAll(AREA)].filter(m => isShape(m[1], attrsOf(m[2]))).length, w = n1(O.width * (n > OUTLINE_MANY ? OUTLINE_SMALL : 1));
    return svg.replace(AREA, (whole, tag, s, close) => (isShape(tag, attrsOf(s)) ? `<${tag}${s.replace(/ stroke(?:-width|-linejoin|-opacity)?="[^"]*"/g, "").trimEnd()} stroke="${edgeInk}" stroke-width="${w}" stroke-linejoin="round"${close}>` : whole));
  }
  const texts = svg => (F.kind === "ink" ? svg.replace(/(<text\b[^>]*?) fill="(#[0-9a-fA-F]{6})"/g, (m, head, c) => `${head} fill="${contrast(c, paper) < 1.6 ? paper : ink}"`) : F.kind === "grey" ? svg.replace(/(<text\b[^>]*?) fill="(#[0-9a-fA-F]{6})"/g, (m, head, c) => `${head} fill="${greyOf(c)}"`) : svg);
  // the ground of a map says what each of its layers is (data-layer): in ink alone, each layer takes the pattern of an engraved map, and a legend
  // swatch of the same colour, drawn after it, the same
  const layers = svg => { if (F.kind === "ink") for (const m of svg.matchAll(AREA)) { const a = attrsOf(m[2]), k = INK_LAYERS[a["data-layer"]], f = a.fill?.toUpperCase(); if (k && isHex(f) && f !== paper) ranks.set(f, k); } };
  // un seul rendu, dans le poids tenu (au plus un cinquième de plus, compressé) : une version sans plafond ne se voyait pas à l'œil
  const dress = raw => { const svg = outlined(raw); left = svg.length * WASH_SHARE; if ((F.kind === "pencil" || F.kind === "inkwash") && !sets.size) thin = Math.min(1, Math.max(0.55, svg.length * 0.05 / 2800)); if (r.stroke.kind === "pencil") left = svg.length * WASH_SHARE / 3; layers(svg); if (F.kind === "wash" || F.kind === "inkwash") { chosen = choose(svg); at = 0; } const out = texts(strokes(svg.replace(AREA, (whole, tag, s, close) => area(whole, tag, s, close)))); return out; };
  return {
    plain: false,
    drawing: dress,
    // the swatch of a name (`one`), as a disc when the charter asks for it; colours that touch, in a scale, stay cells
    swatch: (svg, one = false) => dress(one && r.legend.swatch === "round" ? svg.replace(/^<rect x="([^"]*)" y="([^"]*)" width="([^"]*)" height="\3"/, (m, x, y, w) => { const h = w / 2; return `<path d="M${n1(+x)} ${n1(+y + h)}a${n1(h)} ${n1(h)} 0 1 1 ${n1(+w)} 0a${n1(h)} ${n1(h)} 0 1 1 ${n1(-w)} 0Z"`; }) : svg),
    // the grain of the paper: a short tile of marks, the same over the whole figure
    grain(width, height) {
      if (r.paper.grain === "none") return "";
      const t = r.paper.step * 4, c = C[r.paper.ink], marks = Array.from({ length: 10 }, () => (r.paper.grain === "dots" ? `<circle cx="${n1(t * rnd())}" cy="${n1(t * rnd())}" r="${n1(T.stroke.hairline)}"/>` : (() => { const x = t * rnd(), y = t * rnd(), a = Math.PI * rnd(), l = 2 + 2 * rnd(); return `<line x1="${n1(x)}" y1="${n1(y)}" x2="${n1(x + l * Math.cos(a))}" y2="${n1(y + l * Math.sin(a))}"/>`; })()));
      defs.set("grain", { pid: `${id}-g`, svg: `<pattern id="${id}-g" data-texture="paper" patternUnits="userSpaceOnUse" width="${t}" height="${t}"><g fill="${c}" stroke="${c}" stroke-width="${n1(T.stroke.hairline * 0.8)}" opacity="${r.paper.opacity * 2.5}">${marks.join("")}</g></pattern>` });
      return `<rect x="0" y="0" width="${n1(width)}" height="${n1(height)}" fill="url(#${id}-g)" data-texture="paper"/>`;
    },
    // a frame around the figure, inside its margin
    ornament(width, height, pad) {
      if (r.ornament.frame === "none" || pad < 6) return "";
      const one = k => `<rect x="${n1(k)}" y="${n1(k)}" width="${n1(width - 2 * k)}" height="${n1(height - 2 * k)}" fill="none" stroke="${C.ink}" stroke-width="${k === pad / 3 ? 1 : 0.5}"/>`;
      return r.ornament.frame === "double" ? one(pad / 3) + one(pad / 3 + 2.5) : one(pad / 3);
    },
    // a box around the title, in the margin around it
    // a rule under the title, across the figure: one line, or two close lines (an engraver's double rule)
    titleRule(x, y, w) { const k = r.ornament.title_rule; if (k === "none") return ""; const l = yy => `<line x1="${n1(x)}" y1="${n1(yy)}" x2="${n1(x + w)}" y2="${n1(yy)}" stroke="${C.ink}" stroke-width="${T.stroke.hairline * (k === "double" ? 1 : 1.4)}"/>`; return k === "double" ? l(y) + l(y + Math.max(2, T.stroke.hairline * 3)) : l(y); },
    cartouche(x, y, w, h) { return r.ornament.cartouche ? `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" fill="none" stroke="${C.ink}" stroke-width="${T.stroke.hairline}"/>` : ""; },
    defs: () => (defs.size ? `<defs>${[...defs.values()].map(d => d.svg).join("")}</defs>` : ""),
  };
}
