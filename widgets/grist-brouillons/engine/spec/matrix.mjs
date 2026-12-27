// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// Spec form "matrix": rows x columns of cells. A cell carries either a number,
// coloured on a binned scale of the theme (or of the collection), or a named
// state ("closed", "not reported", ...) drawn with the state's own fill and
// stroke. A state is never a number and never a zero.
//
// encoded: { rows: [label], cols: [label], cells: [[{ value } | { state }]] }
// spec:    { kind: "matrix", scale: { palette, bins: [upper bounds], labels: [..] },
//            states: { <state>: { fill, stroke, legend } }, empty_state, show_values,
//            cell_stroke }
// all_values: the numbers are written in every cell, or in none when one does not hold; without it, where they hold.
// values_from: only the numbers from this one up are written; the others are read in their colour, and by a screen reader.
// same: words of the legend for the cells whose row and column carry one name (the same place at both ends): outlined.
// Columns named by a month each (« 2024-03 ») are headed by the months, and above them by their year.
// cell_stroke (optional colour reference) outlines every numbered cell and its
// legend swatch, so that a bin coloured like the paper (the middle of a diverging
// palette) stays visible. Without it, numbered cells have no outline.
import { textWidth, ellipsis } from "../text.mjs";
import { resolveColor, familyFor, get } from "../theme-core.mjs";
import { contrast, mix } from "../color.mjs";
import { esc, n1, text, rect, line } from "../svg.mjs";
import { EN } from "../locale.mjs";

// relative luminance, to choose ink or paper on a cell
function lum(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

// Values and labels go through the collection's locale.
export function drawMatrix(encoded, spec, theme, { width, target = "internal", locale = EN }) {
  const T = theme, S = T.space, Z = T.type.size, W = T.type.weight, C = T.color;
  // set by the charter: gap between cells, share of the labels, smallest cell, ink switch, inks
  const M = T.figure.matrix, X = T.figure.text, gap = M.gap;
  const fmt = v => locale.formatNumber(v);
  const num = T.type.numeric ? { style: `font-variant-numeric:${T.type.numeric}` } : {};
  const { cells } = encoded;
  const rows = encoded.rows.map(locale.typo), cols = encoded.cols.map(locale.typo);
  const fs = Z.label, fsSmall = Z.small;
  const palette = (() => {
    const ref = spec.scale.palette;
    if (Array.isArray(ref)) return ref.map(r => resolveColor(T, r));
    const v = get(T, String(ref).replace(/^theme:/, ""));
    if (!Array.isArray(v)) throw new Error(`matrix: ${ref} is not a palette`);
    return v;
  })();
  const bins = spec.scale.bins;
  // more classes than the scale has steps, up to seven: the steps between two of its colours
  const more = bins.length > palette.length;
  if (more && /\.categorical$/.test(String(spec.scale.palette))) throw new Error(`matrix: ${bins.length} bins, palette has ${palette.length} colours`);   // colours that only tell apart have nothing between two of them
  if (bins.length > 7 && more) throw new Error(`matrix: ${bins.length} classes, 7 at most: more shades cannot be told apart`);
  // spread the bins over the palette, lightest to darkest
  const binColour = i => { const at = i * (palette.length - 1) / Math.max(1, bins.length - 1); return more ? mix(palette[Math.floor(at)], palette[Math.ceil(at)], at % 1) : palette[Math.round(at)]; };
  const binOf = v => { const i = bins.findIndex(b => v <= b); return i < 0 ? bins.length - 1 : i; };
  const states = spec.states || {};
  const cellStroke = spec.cell_stroke ? resolveColor(T, spec.cell_stroke) : null;
  const stateStyle = s => {
    if (!states[s]) throw new Error(`matrix: state "${s}" is not declared in the spec`);
    return { fill: resolveColor(T, states[s].fill), stroke: resolveColor(T, states[s].stroke) };
  };

  // un libellé qui serait coupé prend la place que les cellules peuvent rendre sans se fermer (un tiers de plus que la plus petite)
  const longest = Math.max(...rows.map(r => textWidth(T, r, fs, W.regular)), 40), labelRoom = Math.min(longest, Math.max(width * M.label_share, width - S.inline - cols.length * M.min_cell * 1.3, spec.all_values && cols.length > 8 ? Math.min(width / 2, width - S.inline - cols.length * fsSmall) : 0));
  const labelW = labelRoom + S.inline;
  const stamps = cols.map(c => /^(\d{4})-(0[1-9]|1[0-2])$/.exec(c)), months = stamps.length > 1 && stamps.every(Boolean) ? stamps.map(m => ({ y: m[1], name: locale.monthsShort[m[2] - 1] })) : null;
  // months are read as a run: on a narrow page their cells go down to 5 px, and their numbers are left out
  const cellW = months ? Math.min((width - labelW) / cols.length, 1e9) : Math.floor((width - labelW) / cols.length);
  // the names of the columns stand upright: a page a little too narrow closes the cells a little, down to the height of a name
  if (cellW < (months ? 5 : Math.min(M.min_cell, fsSmall))) throw new Error(`matrix: ${cols.length} columns do not fit in ${width}px`);
  const colRoom = cellW - 2 * gap;
  const colHeaderFits = cols.every(c => textWidth(T, c, fsSmall, W.regular) <= colRoom);
  const wOf = s => textWidth(T, s, fsSmall, W.regular), short = months?.every(m => wOf(m.name) <= cellW - 3), first = months?.every(m => wOf(m.name[0].toUpperCase()) <= cellW - 1);
  const headH = months ? (short || first ? 2 : 1) * Math.ceil(fsSmall * T.type.line_height.text) + S.inline : colHeaderFits ? Math.ceil(fsSmall * T.type.line_height.text) + S.inline
    : Math.ceil(Math.max(...cols.map(c => textWidth(T, c, fsSmall, W.regular)))) + S.inline;
  const cellH = Math.max(S.row - 2, fs + S.inline);
  const height = headH + rows.length * cellH + 2;

  // l'encre d'une valeur : celle que dit la charte (ink_switch), sauf si elle ne s'y lit pas et que l'autre s'y lit mieux
  const on = f => { const a = lum(f) > M.ink_switch ? C[X.value] : C.paper, b = a === C.paper ? C[X.value] : C.paper; return contrast(a, f) < 4.5 && contrast(b, f) > contrast(a, f) ? b : a; };
  const parts = [], same = spec.same ? locale.typo(spec.same) : null;
  if (months) {
    const lead = Math.ceil(fsSmall * T.type.line_height.text);
    let from = 0; months.forEach((m, j) => {
      if (j + 1 < months.length && months[j + 1].y === m.y) return;
      const x = labelW + from * cellW, w = (j + 1 - from) * cellW; if (from) parts.push(line(x, 0, x, headH - 2, { stroke: C.line ?? C[X.secondary], "stroke-width": T.stroke.hairline }));
      if (wOf(m.y) <= w - 4) parts.push(text(x + (from ? 4 : gap), fsSmall, m.y, { "font-size": fsSmall, "font-weight": W.bold, fill: C[X.label], "data-fit": n1(w) })); from = j + 1;
    });
    if (short || first) months.forEach((m, j) => parts.push(text(labelW + (j + 0.5) * cellW, lead + fsSmall, short ? m.name : m.name[0].toUpperCase(), { "font-size": fsSmall, fill: C[X.secondary], "text-anchor": "middle" })));
  } else cols.forEach((c, j) => {
    const cx = labelW + j * cellW + cellW / 2;
    parts.push(colHeaderFits
      ? text(cx, headH - S.inline, c, { "font-size": fsSmall, fill: C[X.secondary], "text-anchor": "middle", "data-fit": n1(colRoom) })
      : text(0, 0, c, { "font-size": fsSmall, fill: C[X.secondary], transform: `translate(${n1(cx + fsSmall / 3)},${n1(headH - S.inline / 2)}) rotate(-90)` }));
  });
  let homes = 0; const statesIn = new Set(cells.flatMap((l, i) => cols.map((c, j) => (l || [])[j]?.state ?? ((l || [])[j] ? null : spec.empty_state)))); const over = [];
  const anchors = [];   // où se pose une note ancrée à une rangée : sa dernière case
  const fits = s => textWidth(T, s, fsSmall, W.regular, { numeric: true }) <= cellW - 4, every = !spec.all_values || cells.every(l => l.every(c => c?.value == null || c.value < spec.values_from || fits(fmt(c.value))));
  rows.forEach((r, i) => {
    const y = headH + i * cellH;
    anchors.push({ x: labelW + (cols.length - 1) * cellW + gap, y: y + gap, w: cellW - 2 * gap, h: cellH - 2 * gap, row: r });
    const label = ellipsis(T, r, labelRoom, fs, W.regular);
    parts.push(text(0, y + cellH / 2 + fs * 0.35, label, { "font-size": fs, fill: C[X.label], "data-fit": n1(labelRoom) }));
    cols.forEach((c, j) => {
      const cell = (cells[i] || [])[j] || { state: spec.empty_state };
      const x = labelW + j * cellW, home = same && r === c;
      if (home) { homes++; over.push(rect(x + gap + T.stroke.strong / 2, y + gap + T.stroke.strong / 2, cellW - 2 * gap - T.stroke.strong, cellH - 2 * gap - T.stroke.strong, { fill: "none", stroke: C.ink, "stroke-width": T.stroke.strong })); if (cell.state) return; }
      if (cell.state) {
        const st = stateStyle(cell.state);
        parts.push(rect(x + gap, y + gap, cellW - 2 * gap, cellH - 2 * gap, { fill: st.fill, stroke: st.stroke, "stroke-width": T.stroke.regular }));
        return;
      }
      const fill = binColour(binOf(cell.value));
      parts.push(rect(x + gap, y + gap, cellW - 2 * gap, cellH - 2 * gap,
        cellStroke ? { fill, stroke: cellStroke, "stroke-width": T.stroke.regular } : { fill }));
      if (spec.show_values && !(cell.value < spec.values_from)) {
        const s = fmt(cell.value);
        if (every && fits(s))
          parts.push(text(x + cellW / 2, y + cellH / 2 + fsSmall * 0.35, s, {
            "font-size": fsSmall, "text-anchor": "middle", fill: on(fill), ...num }));
      }
    });
  });

  const legend = bins.map((b, i) => cellStroke ? [spec.scale.labels[i], binColour(i), cellStroke] : [spec.scale.labels[i], binColour(i)])
    .concat(Object.entries(states).filter(([k, s]) => s.legend && !(spec.all_values && !statesIn.has(k)))
      .map(([k, s]) => [s.legend === "not measured" ? locale.labels.not_measured : s.legend, stateStyle(k).fill, stateStyle(k).stroke]));
  if (homes) legend.push([same, C.paper, C.ink]);
  parts.push(...over);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${n1(width)}" height="${n1(height)}" `
    + `viewBox="0 0 ${n1(width)} ${n1(height)}" font-family="${esc(familyFor(T, target))}">`
    + parts.join("") + `</svg>`;
  return { svg, width, height, legend, ramp: spec.scale.palette !== "theme:data.diverging", anchors };
}
