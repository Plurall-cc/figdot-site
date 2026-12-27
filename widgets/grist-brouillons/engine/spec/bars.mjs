// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// Spec form "bars": one horizontal bar per row, coloured by a class the
// collection names, an optional reference mark, a value column with its header,
// and rows that were not measured shown as words, never as a zero-length bar.
//
// encoded: { rows: [{ label, value, cls, missing_text, extra? }] }
// spec:    { kind: "bars", classes: { <cls>: { color, legend } }, mark: { at, label },
//            tail_header, missing_class, extra?: { header, unit?, decimals? }, full_line?: what a full line is worth, longer bars being folded }
//
// `extra`, une seconde colonne de nombres à droite, pour une mesure d'une autre nature que celle dessinée (une
// barre par pays, une colonne de personnes), avec son en-tête et son unité ; jamais dessinée en barre ; une valeur
// absente (null) s'écrit « non mesuré », jamais 0. Avec un repère, le dessin rend `markSides` : combien de lignes
// mesurées sont sous le repère, dessus, au-dessus, et combien ne sont pas mesurées, pour que la phrase de compute le
// dise et qu'un test le compare. Sans `extra`, le SVG est celui d'avant la seconde colonne, à l'octet (un relevé des SVG le vérifie).
import { refuse } from "../refuse.mjs";
import { lookOf } from "../emphasis.mjs";
import { mix } from "../color.mjs";
import { textWidth, ellipsis, wrapText } from "../text.mjs";
import { resolveColor, familyFor } from "../theme-core.mjs";
import { esc, n1, text, rect, line } from "../svg.mjs";
import { EN } from "../locale.mjs";

// Values and labels are written through the collection's locale: one
// number format for the whole engine, the locale's typography on every label.
// The legend lists the classes actually drawn, not every class declared (A4).
// The charter sets the narrow width (composition.narrow, 640 by default: below the width
// exports are drawn at, 672, so that no output moved), the share of the width left to
// labels, the inks of label, value and secondary text, and the reference mark.
const MAX_FOLDS = 5;
// the next round number: 1, 1.2, 1.5, 1.6, 2, 2.5, 3… times a power of ten
export const roundUp = v => { const e = 10 ** Math.floor(Math.log10(v)), m = [1, 1.2, 1.5, 1.6, 2, 2.5, 3, 4, 5, 6, 8, 10].find(x => x >= v / e - 1e-9); return Number((m * e).toPrecision(2)); };
// what a full line could be worth, for the author to take or not: only when one value crushes the others (a normalised entropy under 0.75, or the largest more
// than 4.5 interquartile ranges above the third quartile: Karduni and others, 2020, arXiv:2001.03271), and when it folds five times at most
export function lineWorth(values) {
  const v = values.filter(x => x > 0).sort((a, b) => a - b), n = v.length; if (n < 3 || values.some(x => x < 0)) return null;
  const sum = v.reduce((a, x) => a + x, 0), entropy = -v.reduce((a, x) => a + (x / sum) * Math.log(x / sum), 0) / Math.log(n), q = p => { const k = (n - 1) * p, i = Math.floor(k); return v[i] + ((v[i + 1] ?? v[i]) - v[i]) * (k - i); };
  if (!(entropy < 0.75 || v[n - 1] - q(0.75) > 4.5 * (q(0.75) - q(0.25)))) return null;
  const line = roundUp(v[n - 2]); return v[n - 1] > line && Math.ceil(v[n - 1] / line) - 1 <= MAX_FOLDS ? line : null;
}
export function drawBars(encoded, spec, theme, { width, target = "internal", locale = EN, emphasize = null, reach = null }) {
  const T = theme, S = T.space, Z = T.type.size, W = T.type.weight, C = T.color;
  // la graisse des valeurs en bout de barre vient de la charte (figure.value_weight), gras par défaut
  const VW = T.figure.value_weight === "regular" ? W.regular : W.bold;
  const F = T.figure, ink = role => C[role], NARROW = T.frame.narrow, share = F.bars.label_share;
  // les nombres d'une colonne ont les mêmes décimales, celles du plus précis (jusqu'à deux : au-delà, chacun garde les siennes)
  const same = vs => { const d = Math.max(0, ...vs.filter(v => v != null).map(v => (/[.,](\d+)$/.exec(locale.formatNumber(v % 1)) ?? ["", ""])[1].length)); return d > 0 && d <= 2 ? { decimals: d } : {}; };
  const asValue = same((encoded.rows || []).map(r => r.value)), fmt = v => locale.formatNumber(v, asValue);
  // numbers in a column: the theme's numeric variant (tabular figures), and its widths
  const num = T.type.numeric ? { style: `font-variant-numeric:${T.type.numeric}` } : {};
  const rows = (encoded.rows || []).map(r => ({ ...r, label: locale.typo(r.label),
    missing_text: r.missing_text == null ? null : locale.typo(r.missing_text) }));
  const fs = Z.label, fsSmall = Z.small;
  const classes = spec.classes || {};
  const colourOf = cls => {
    if (!classes[cls]) throw new Error(`bars: row class "${cls}" is not declared in the spec`);
    return resolveColor(T, classes[cls].color);
  };

  // A label that would be cut goes on its own line(s) above its bar, at any width: it is never cut.
  const longest = Math.max(...rows.map(r => textWidth(T, r.label, fs, W.regular)));
  let stacked = longest > width * share;
  let labelRoom = stacked ? width : Math.min(Math.max(longest, 40), width * share);
  let labelW = stacked ? 0 : labelRoom + S.inline;
  const tailTexts = rows.filter(r => r.value != null).map(r => fmt(r.value));
  const tailRoom = Math.max(textWidth(T, spec.tail_header || "", fsSmall, W.regular),
                            ...tailTexts.map(s => textWidth(T, s, fs, VW, { numeric: true })), 10);
  const tailW = tailRoom + S.inline * 2;
  // la seconde colonne, son en-tête et son unité (sur une seconde ligne d'en-tête, entre parenthèses)
  const X = spec.extra ? { ...spec.extra, unit: !spec.extra.unit || spec.extra.unit.toLowerCase() === spec.extra.header.toLowerCase() ? undefined : `(${spec.extra.unit})` } : null, xdec = X?.decimals, asExtra = xdec == null ? same((encoded.rows || []).map(r => r.extra)) : { decimals: xdec };   // une unité qui répète l'en-tête ne s'écrit pas deux fois
  const extraText = r => (r.extra == null ? null : locale.formatNumber(r.extra, asExtra));
  if (X) for (const r of rows) if (r.extra !== undefined && r.extra !== null && !Number.isFinite(r.extra)) throw new Error(`bars: row "${r.label}": extra is not a number (null when it is not measured)`);
  const extraRoom = X ? Math.max(textWidth(T, X.header, fsSmall, W.regular), X.unit ? textWidth(T, X.unit, fsSmall, W.regular) : 0,
    ...rows.map(r => (r.extra == null ? textWidth(T, locale.labels.not_measured, fsSmall, W.regular) : textWidth(T, extraText(r), fs, W.regular, { numeric: true }))), 10) : 0;
  const extraW = X ? extraRoom + S.inline * 2 : 0;
  let barW = width - labelW - tailW - extraW;
  let tailRoomU = tailRoom, extraRoomU = extraRoom, tailW2 = tailW, extraW2 = extraW;
  // avec une seconde colonne, à la largeur étroite, les libellés montent au-dessus des barres si la place manque
  if (X && !stacked && barW < 60 && width <= NARROW) { stacked = true; labelRoom = width; labelW = 0; barW = width - tailW - extraW; }
  // à la largeur étroite, quand les en-têtes des colonnes de nombres prennent la place des barres, les en-têtes passent à la ligne dans la
  // place que leurs nombres demandent (jamais plus étroite que leur mot le plus long) ; les figures qui tenaient avant n'y passent pas
  let headLines = null;
  if (barW < Math.max(60, width * 0.4) && width <= NARROW) {
    const word = s => Math.max(0, ...String(s || "").split(/\s+/).map(w => textWidth(T, w, fsSmall, W.regular)));
    const valT = Math.max(...tailTexts.map(s => textWidth(T, s, fs, VW, { numeric: true })), 10);
    tailRoomU = Math.max(valT, word(spec.tail_header));
    extraRoomU = X ? Math.max(...rows.map(r => (r.extra == null ? textWidth(T, locale.labels.not_measured, fsSmall, W.regular) : textWidth(T, extraText(r), fs, W.regular, { numeric: true }))), word(X.header), word(X.unit), 10) : 0;
    // l'en-tête de la colonne dessinée tient en deux lignes au plus quand les barres gardent leur place (60 px) : la colonne
    // s'élargit juste assez pour la meilleure coupe en deux ; sinon, elle garde la place de son mot le plus long
    if (spec.tail_header && wrapText(T, locale.typo(spec.tail_header), tailRoomU, fsSmall, W.regular).length > 2) {
      const w = String(locale.typo(spec.tail_header)).split(/\s+/), tw = s => textWidth(T, s, fsSmall, W.regular);
      const two = Math.min(...w.slice(1).map((_, i) => Math.max(tw(w.slice(0, i + 1).join(" ")), tw(w.slice(i + 1).join(" ")))));
      const room = two + 0.5, barLeft = width - labelW - (room + S.inline * 2) - (X ? extraRoomU + S.inline * 2 : 0);
      if (barLeft >= Math.max(60, width * 0.4) && wrapText(T, locale.typo(spec.tail_header), room, fsSmall, W.regular).length <= 2) tailRoomU = room;
    }
    tailW2 = tailRoomU + S.inline * 2; extraW2 = X ? extraRoomU + S.inline * 2 : 0;
    barW = width - labelW - tailW2 - extraW2;
    headLines = { tail: spec.tail_header ? wrapText(T, locale.typo(spec.tail_header), tailRoomU, fsSmall, W.regular) : [],
      extra: X ? [...wrapText(T, locale.typo(X.header), extraRoomU, fsSmall, W.regular), ...(X.unit ? wrapText(T, locale.typo(X.unit), extraRoomU, fsSmall, W.regular) : [])] : [] };
  }
  if (barW < 60) throw new Error(`bars: ${width}px leaves ${Math.round(barW)}px for the bars`);

  // a mark position may come with the data (a threshold the figure declares)
  const mark = spec.mark ? { ...spec.mark, ...(encoded.mark || {}) } : null;
  if (mark && mark.at == null) throw new Error("bars: a mark needs a position");
  // un axe de valeurs (spec.axis : { domain?, ticks?, title? }) ; son domaine fixe l'échelle, qu'aucune barre ne dépasse
  const ax = spec.axis || null;
  const dataMax = Math.max(...rows.map(r => r.value ?? 0), mark ? mark.at : 0, ...(reach?.x ?? [])) || (rows.some(r => r.value < 0) ? 0 : 1), dataMin = Math.min(0, ...rows.map(r => r.value ?? 0), mark ? mark.at : 0, ...(reach?.x ?? []));
  if (ax?.domain && ax.domain[1] < dataMax) throw new Error(`bars: le domaine de l'axe s'arrête à ${ax.domain[1]}, une barre ou le repère va à ${dataMax}`);
  // folded bars (spec.full_line: what a full line is worth): a bar longer than a line goes on to the next one, back and forth, on one scale for every row; the
  // links at the turns are lighter and stand for nothing, which a sentence under the figure always says
  const full = spec.full_line ?? null, runsOf = v => (full ? Math.max(1, Math.ceil(v / full - 1e-9)) : 1);
  if (full != null) {
    if (!(full > 0)) refuse("Folded bars: what a full line is worth is a number above zero");
    if (mark || ax) refuse("Folded bars have no axis and no reference line, average or threshold: a value beyond a full line has no one place on them. Take one or the other");
    if (dataMin < 0) refuse("Folded bars start from zero, and a value here is below it");
    const lines = runsOf(dataMax); if (lines - 1 > MAX_FOLDS) refuse(`Folded bars: a full line worth ${locale.formatNumber(full)} folds the longest bar ${lines - 1} times, ${MAX_FOLDS} at most, or its length can no longer be read: let a line be worth ${locale.formatNumber(roundUp(dataMax / (MAX_FOLDS + 1)))} or more`);
  }
  const max = full ?? (ax?.domain ? ax.domain[1] : dataMax);
  // des valeurs négatives : la barre part du zéro vers la gauche, et le zéro a son trait
  if (ax?.domain && ax.domain[0] > dataMin) throw new Error(`bars: le domaine de l'axe commence à ${ax.domain[0]}, une barre ou le repère va à ${dataMin}`);
  const min = dataMin < 0 ? (ax?.domain ? ax.domain[0] : dataMin) : 0, x = v => labelW + ((v - min) / (max - min)) * barW;
  const markItems = [];   // la fin de chaque barre, pour le test de sens
  const hovers = [];      // la légende au survol, sur la page (hover.mjs) : la barre et ce qu'elle vaut
  const rowH = Math.max(S.row, S.bar + S.inline);
  const headH = Math.ceil(fsSmall * T.type.line_height.text) * (headLines ? Math.max(1, headLines.tail.length, headLines.extra.length) : X?.unit ? 2 : 1) + S.inline;
  // row geometry: top, bottom, centre of the bar band, label lines and their baselines
  const lead = Math.ceil(fs * T.type.line_height.text);
  let yy = headH;
  const foldGap = Math.max(2, Math.round(S.bar / 4)), step = S.bar + foldGap, foldedH = r => (r.value == null ? 0 : (runsOf(r.value) - 1) * step);
  const geo = rows.map((r, i) => {
    if (full && !stacked) { const y0 = yy, h = foldedH(r); yy = y0 + rowH + h; return { y0, y1: yy, cy: y0 + rowH / 2 }; }
    if (!stacked) { const y0 = headH + i * rowH; return { y0, y1: y0 + rowH, cy: y0 + rowH / 2 }; }
    const lines = wrapText(T, r.label, width, fs, W.regular);
    const band = S.bar + S.inline / 2;
    const g = { lines, base: lines.map((_, k) => yy + fs + k * lead), y0: yy, band0: yy + lines.length * lead, cy: yy + lines.length * lead + band / 2 };
    g.y1 = g.band0 + band + S.inline / 2 + (full ? foldedH(r) : 0);
    yy = g.y1;
    return g;
  });
  const bodyEnd = stacked || full ? yy : headH + rows.length * rowH;
  const axisH = ax ? (ax.ticks?.length ? lead : 0) + (ax.title ? lead : 0) + S.inline : 0;
  const height = bodyEnd + axisH + S.inline;

  const parts = [];
  const ink3 = ink(F.text.secondary);
  if (X) {
    const xx = labelW + barW + tailW2 + S.inline, small = Math.ceil(fsSmall * T.type.line_height.text);
    if (headLines) headLines.extra.forEach((l, k) => parts.push(text(xx, headH - S.inline - (headLines.extra.length - 1 - k) * small, l, { "font-size": fsSmall, fill: ink3, "data-fit": n1(extraRoomU) })));
    else {
      parts.push(text(xx, headH - S.inline - (X.unit ? small : 0), locale.typo(X.header), { "font-size": fsSmall, fill: ink3, "data-fit": n1(extraRoom) }));
      if (X.unit) parts.push(text(xx, headH - S.inline, locale.typo(X.unit), { "font-size": fsSmall, fill: ink3, "data-fit": n1(extraRoom) }));
    }
    rows.forEach((r, i) => {
      const { cy } = geo[i], t = extraText(r);
      parts.push(t == null ? text(xx, cy + fsSmall * 0.35, locale.labels.not_measured, { "font-size": fsSmall, fill: ink3, "data-fit": n1(extraRoomU) })
        : text(xx, cy + fs * 0.35, t, { "font-size": fs, fill: ink(F.text.value), "data-fit": n1(extraRoomU), ...num }));
    });
  }
  if (spec.tail_header && headLines) headLines.tail.forEach((l, k) => parts.push(text(labelW + barW + S.inline, headH - S.inline - (headLines.tail.length - 1 - k) * Math.ceil(fsSmall * T.type.line_height.text), l, { "font-size": fsSmall, fill: ink3, "data-fit": n1(tailRoomU) })));
  else if (spec.tail_header) parts.push(text(labelW + barW + S.inline, headH - S.inline, locale.typo(spec.tail_header),
    { "font-size": fsSmall, fill: ink3, "data-fit": n1(tailRoom) }));
  rows.forEach((r, i) => {
    const { cy } = geo[i];
    if (stacked) {
      geo[i].lines.forEach((l, k) => parts.push(text(0, geo[i].base[k], l, { "font-size": fs, fill: ink(F.text.label), "data-fit": n1(width) })));
    } else {
    const label = ellipsis(T, r.label, labelRoom, fs, W.regular);
    const labelSvg = text(0, cy + fs * 0.35, label, { "font-size": fs, fill: ink(F.text.label), "data-fit": n1(labelRoom) });
    // A cut label keeps its full form as an accessible title.
    parts.push(label === r.label ? labelSvg
      : labelSvg.replace(/<\/text>$/, `<title>${esc(r.label)}</title></text>`));
    }
    if (r.value == null) {
      parts.push(text(labelW, cy + fsSmall * 0.35, r.missing_text || locale.labels.not_measured,
        { "font-size": fsSmall, fill: ink3 }));
      return;
    }
    // la mise en valeur déclarée (emphasis.mjs) : la barre, son libellé, sa valeur et sa classe
    const fill = emphasize ? lookOf(emphasize, { label: r.label, values: { x: r.value }, cls: r.cls, side: null }, colourOf(r.cls), T, locale.typo).fill : colourOf(r.cls);
    if (runsOf(r.value) > 1) {
      const n = runsOf(r.value), pale = mix(C.paper, fill, 0.45), t = Math.min(S.bar / 2, barW / 12), said = `${r.label}${locale.colon}${fmt(r.value)}`;
      for (let k = 0; k < n; k++) {
        const w = k < n - 1 ? barW : ((r.value - k * full) / full) * barW, top = cy - S.bar / 2 + k * step, back = k % 2 === 1;
        parts.push(rect(back ? labelW + barW - w : labelW, top, w, S.bar, { fill, "data-run": k + 1 }).replace(/\/>$/, `><title>${esc(said)}</title></rect>`));
        // the link: inside the width of the drawing, over the gap between two lines, at the side where the bar turns
        if (k < n - 1) parts.push(rect(back ? labelW : labelW + barW - t, top + S.bar, t, foldGap, { fill: pale, "data-link": "1" }));
      }
      hovers.push({ x: labelW, y: cy - S.bar / 2, w: barW, h: (n - 1) * step + S.bar, text: `${r.label}${spec.tail_header ? `, ${locale.typo(spec.tail_header)}` : ""}${locale.colon}${fmt(r.value)}` });
      parts.push(text(labelW + barW + S.inline, cy + fs * 0.35, fmt(r.value), { "font-size": fs, "font-weight": VW, fill: ink(F.text.value), "data-fit": n1(tailRoomU), ...num }));
      return;
    }
    parts.push(min < 0 ? rect(Math.min(x(0), x(r.value)), cy - S.bar / 2, Math.abs(x(r.value) - x(0)), S.bar, { fill }) : rect(labelW, cy - S.bar / 2, x(r.value) - labelW, S.bar, { fill }));
    markItems.push({ value: r.value, pos: x(r.value) });
    { const from = min < 0 ? x(0) : labelW; hovers.push({ x: Math.min(from, x(r.value)), y: cy - S.bar / 2, w: Math.abs(x(r.value) - from), h: S.bar, text: `${r.label}${spec.tail_header ? `, ${locale.typo(spec.tail_header)}` : ""}${locale.colon}${fmt(r.value)}` }); }
    parts.push(text(labelW + barW + S.inline, cy + fs * 0.35, fmt(r.value),
      { "font-size": fs, "font-weight": VW, fill: ink(F.text.value), "data-fit": n1(tailRoomU), ...num }));
  });
  if (min < 0) for (const { y0, y1, band0 } of geo) parts.push(line(x(0), band0 ?? y0, x(0), y1, { stroke: C.ink_4 ?? ink3, "stroke-width": T.stroke.regular }));   // jamais à travers un libellé
  if (ax) {
    parts.push(line(labelW, bodyEnd, labelW + barW, bodyEnd, { stroke: C.line, "stroke-width": T.stroke.hairline }));
    const kept = (ax.ticks || []).filter(t => t >= min && t <= max);
    // une graduation au bord ne sort pas du dessin (le « 0 » coupé à 320 px) : collée au bord, ancrée au début ou à la fin ;
    // deux graduations qui se toucheraient : la seconde est retirée (la première et la dernière restent)
    const placed = [];
    for (const t of kept) {
      const s = locale.formatNumber(t), w = textWidth(T, s, fsSmall, W.regular, { numeric: true }), cx = x(t);
      const [x0, anchor] = cx - w / 2 < 0 ? [0, "start"] : cx + w / 2 > width ? [width, "end"] : [cx, "middle"];
      const left = anchor === "start" ? x0 : anchor === "end" ? x0 - w : x0 - w / 2;
      placed.push({ t, s, w, x0, anchor, left });
    }
    const shown = [];
    for (const [i, p] of placed.entries()) {
      const last = i === placed.length - 1, prev = shown[shown.length - 1];
      if (prev && p.left < prev.left + prev.w + S.inline) { if (last && shown.length > 1) shown.pop(); else if (!last) continue; }
      shown.push(p);
    }
    for (const p of shown) parts.push(text(n1(p.x0), n1(bodyEnd + S.inline / 2 + fsSmall), p.s, { "font-size": fsSmall, fill: ink3, "text-anchor": p.anchor, ...num }));
    if (ax.title) parts.push(text(n1(labelW), n1(bodyEnd + S.inline / 2 + (kept.length ? lead : 0) + fsSmall), locale.typo(ax.title), { "font-size": fsSmall, fill: ink3, "data-fit": n1(barW) }));
  }
  if (mark) {
    const mx = x(mark.at);
    // drawn across measured rows only: a row with no measure has no scale to mark
    rows.forEach((r, i) => {
      if (r.value == null) return;
      const { y0, y1 } = stacked ? { y0: geo[i].band0, y1: geo[i].y1 } : geo[i];
      parts.push(line(mx, i === 0 && !stacked ? headH - S.inline / 2 : y0, mx, y1,
        { stroke: ink(F.mark.color), "stroke-width": T.stroke.regular, ...(mark.style === "solid" ? {} : { "stroke-dasharray": F.mark.dash }) }));
    });
    // avec une seconde colonne (les barres sont plus étroites), le libellé du repère reste dans la zone des barres.
    // Sans elle, rien ne change : aucun SVG existant ne bouge (une collection qui n'est pas lue ici comprise).
    const mw = mark.label ? textWidth(T, locale.typo(mark.label), fsSmall, W.regular) : 0;
    const lx = (X || (spec.tail_header && mx + mw / 2 > labelW + barW)) && mw <= barW ? Math.min(Math.max(mx, labelW + mw / 2), labelW + barW - mw / 2) : mx;
    if (mark.label) parts.push(text(lx, headH - S.inline, locale.typo(mark.label),
      { "font-size": fsSmall, fill: ink3, "text-anchor": "middle" }));
  }
  const drawn = new Set(rows.filter(r => r.value != null).map(r => r.cls));
  const legend0 = Object.entries(classes).filter(([k, c]) => c.legend && drawn.has(k))
    .map(([k]) => [classes[k].legend, colourOf(k)]);
  const firstCls = rows.find(r => r.value != null)?.cls, keptOf = sel => rows.find(r => r.value != null && lookOf(emphasize, { label: r.label, values: { x: r.value }, cls: r.cls }, colourOf(r.cls), T, locale.typo).faded === sel);
  const legend = emphasize?.highlight?.label && keptOf(false) ? [[locale.typo(emphasize.highlight.label), lookOf(emphasize, { label: keptOf(false)?.label, values: { x: keptOf(false)?.value }, cls: keptOf(false)?.cls }, colourOf(keptOf(false)?.cls ?? firstCls), T, locale.typo).fill],
    ...(emphasize.highlight.others_label && keptOf(true) ? [[locale.typo(emphasize.highlight.others_label), lookOf(emphasize, { label: keptOf(true).label, values: { x: keptOf(true).value }, cls: keptOf(true).cls }, colourOf(keptOf(true).cls), T, locale.typo).fill]] : [])] : legend0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${n1(width)}" height="${n1(height)}" `
    + `viewBox="0 0 ${n1(width)} ${n1(height)}" font-family="${esc(familyFor(T, target))}">`
    + parts.join("") + `</svg>`;
  // de part et d'autre du repère, les lignes mesurées ; les autres comptées à part
  const markSides = mark ? { below: rows.filter(r => r.value != null && r.value < mark.at).length, at: rows.filter(r => r.value != null && r.value === mark.at).length,
    above: rows.filter(r => r.value != null && r.value > mark.at).length, not_measured: rows.filter(r => r.value == null).length } : null;
  // pour ce que la figure déclare en plus (annotate.mjs) : l'axe des valeurs, la place d'une ligne (le bout de sa barre)
  const axes = { ...(full ? {} : { x: { at: x, domain: [min, max] } }), plot: { x0: labelW, x1: labelW + barW, y0: headH, y1: bodyEnd } };
  const anchorOf = a => { const i = rows.findIndex(r => r.label === locale.typo(a.row)); return i < 0 || rows[i].value == null ? null : runsOf(rows[i].value) > 1 ? foldEnd(rows[i].value, geo[i].cy) : [x(rows[i].value), geo[i].cy]; };
  // the end of a folded bar: on its last line, from the side where that line starts
  const foldEnd = (v, cy) => { const n = runsOf(v), w = ((v - (n - 1) * full) / full) * barW; return [n % 2 ? labelW + w : labelW + barW - w, cy + (n - 1) * step]; };
  const foldSaid = full && rows.some(r => r.value != null && runsOf(r.value) > 1) ? [locale.typo(locale.labels.bars_fold.replace("{n}", () => `${locale.formatNumber(full)}${spec.tail_header ? ` (${spec.tail_header})` : ""}`))] : null;
  return { svg, width, height, legend, marks: [{ along: "x", sense: "right", items: markItems }], ...(markSides ? { markSides } : {}), ...(foldSaid ? { notes: foldSaid, essential: foldSaid } : {}), axes, anchorOf, hovers };
}
