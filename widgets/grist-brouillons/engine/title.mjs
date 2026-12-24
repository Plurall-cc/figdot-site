// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// The title of a figure, dressed by its charter; its words stay the figure's.
import { upper } from "./locale.mjs";
import { mix, readableOn } from "./color.mjs";
import { esc, n1, rect } from "./svg.mjs";
import { rolesOf } from "./theme-core.mjs";
import { roleChoices, roleColor } from "./emphasis.mjs";

export const CASES = ["normal", "uppercase", "small_caps"], SMALL = 0.8;   // a small capital is 0.8 of the capital
export const MARKS = { under: 0.08, behind: 0.42 };                        // the thickness of a mark, in parts of the size, when the charter gives none
// sans style : la marque de la charte (titre), le souligné (phrase)
export const MARK_STYLES = { underline: { position: "under", thickness: MARKS.under }, highlight: { position: "behind", thickness: 0.9 }, half_highlight: { position: "behind", thickness: MARKS.behind } };
export const markText = m => (typeof m === "string" ? m : m?.text);
export const markStyleOf = m => (typeof m === "string" ? null : m?.style ?? null);
// The colours a figure gives to its own frame (figure.json, head_colors: { eyebrow, mark, rule }), each one a role of the design system, never a value:
// "ink", "brand" (the accent of its frame), a role of the data, or a rank of its palette. Kept by name on the theme, so that the same figure at night
// takes the night's colour; a role the design system does not have leaves its own colour.
export const HEAD_PARTS = ["eyebrow", "mark", "rule"];
export const headColor = (T, role) => (role === "ink" ? T.color.ink : role === "brand" ? T.color.accent : typeof role === "string" ? roleColor(T, role) : null);
export const headChoices = T => [["ink", T.color.ink], ["brand", T.color.accent], ...roleChoices(T)].filter(([, c], i, all) => c && all.findIndex(([, x]) => x.toUpperCase() === c.toUpperCase()) === i);
export const headOf = v => { const o = Object.fromEntries(HEAD_PARTS.map(k => [k, v?.[k]]).filter(([, r]) => typeof r === "string" && /^[a-z][a-z0-9_.]{0,39}$/.test(r))); return Object.keys(o).length ? o : null; };
export const withHead = (T, meta) => { const head = headOf(meta?.head_colors); return T && head ? { ...T, head } : T; };
// The rule under the figure: the charter's style, unless the figure has none (meta.rule: false). A colour the figure gives to its rule draws it, even
// where the charter draws none: whoever chose the colour asked for the line.
export const ruleStyleOf = (T, meta) => (meta?.rule === false ? "none" : T.frame.rule === "double" ? "double" : T.frame.rule === "none" && !headColor(T, T.head?.rule) ? "none" : "single");
export const ruleInk = T => headColor(T, T.head?.rule) ?? T.color.rule_bar;
const headMark = (T, position) => { const c = headColor(T, T.head?.mark); return !c ? null : position === "under" ? readableOn(c, T.color.paper, 3) : mix(c, T.color.paper, 0.62); };

// l'encre : celle de la charte, sinon l'accent
export function markInk(T, style) {
  const own = T.title?.mark, pos = MARK_STYLES[style]?.position ?? "under", accent = rolesOf(T).accent, chosen = headMark(T, pos);
  if (chosen) return chosen;
  if (own?.color && (own.position ?? "behind") === pos) return own.color;
  return pos === "under" ? readableOn(accent, T.color.paper) : mix(accent, T.color.paper, 0.62);
}
export function markBox(style, base, size, thickness = MARK_STYLES[style].thickness, position = MARK_STYLES[style].position) {
  const h = thickness * size;
  return { y: position === "under" ? base + 0.1 * size : base + 0.14 * size - h, h };
}

// what the charter asks for, completed; null when it asks for nothing
export function titleStyle(T) {
  const t = T.title, own = T.type.title;
  if (!t && !own) return null;
  const m = t?.mark;
  return {
    family: own?.family ?? null, metrics: own?.metrics ?? T.type.metrics, weight: t?.weight ?? own?.weight ?? T.type.weight.bold,
    size: Math.round(T.type.size.title * (t?.scale ?? 1) * 10) / 10, case: t?.case ?? "normal", spacing: t?.letter_spacing ?? 0, color: T.color.title,
    mark: m?.color ? { color: headMark(T, m.position ?? "behind") ?? m.color, position: m.position ?? "behind", thickness: m.thickness ?? MARKS[m.position ?? "behind"] } : null,
  };
}
// The line above the title: a short text of the figure, or its number when the collection asks for it. Its ink is the charter's; without one, the ink of titles when
// the charter dresses them, else the accent, darkened just enough to be read on the paper.
export const eyebrowInk = T => { const c = headColor(T, T.head?.eyebrow); return c ? readableOn(c, T.color.paper) : ownEyebrow(T); };
const ownEyebrow = T => T.title?.eyebrow?.color ?? (titleStyle(T) ? T.color.title : readableOn(rolesOf(T).accent, T.color.paper));
export const eyebrowStyle = T => ({ color: eyebrowInk(T), case: T.title?.eyebrow?.case ?? "uppercase", spacing: T.title?.eyebrow?.letter_spacing ?? 0 });

// the words of the title that the figure marks, as ranges of characters; a phrase that the title does not have is an error
export function markRanges(title, marks, name = "figure") {
  const letter = c => c != null && /[\p{L}\p{N}]/u.test(c), out = [];
  for (const mk of marks || []) {
    const m = markText(mk), style = markStyleOf(mk);
    let at = -1, found = false;
    while ((at = title.indexOf(m, at + 1)) >= 0) if (!letter(title[at - 1]) && !letter(title[at + m.length])) { out.push(style ? [at, at + m.length, style] : [at, at + m.length]); found = true; }
    if (!found) throw new Error(`${name}: title_marks « ${m} » is not in the title « ${title} »`);
  }
  if (out.length > 12) throw new Error(`${name}: title_marks marks ${out.length} places of the title; twelve at most`);
  return out.sort((a, b) => a[0] - b[0]);
}

// title_keys : [{ words, series }], chaque extrait une seule fois, sans chevauchement, six au plus -> [{ range, series }]
export function keyRanges(title, keys, name = "figure") {
  if (!Array.isArray(keys) || !keys.length || keys.length > 6) throw new Error(`${name}: title_keys is a list of one to six { words, series }`);
  const letter = c => c != null && /[\p{L}\p{N}]/u.test(c), out = [];
  for (const k of keys) {
    if (!k || typeof k !== "object" || typeof k.words !== "string" || !k.words.trim() || typeof k.series !== "string" || !k.series.trim()) throw new Error(`${name}: each entry of title_keys is { words, series }: words, an extract of the title; series, the header of a series or a class of the figure`);
    const at = []; let i = -1;
    while ((i = title.indexOf(k.words, i + 1)) >= 0) if (!letter(title[i - 1]) && !letter(title[i + k.words.length])) at.push(i);
    if (!at.length) throw new Error(`${name}: title_keys « ${k.words} » is not in the title « ${title} »: copy the words exactly as the title writes them`);
    if (at.length > 1) throw new Error(`${name}: title_keys « ${k.words} » is written ${at.length} times in the title: give a longer extract, one the title writes once`);
    out.push({ range: [at[0], at[0] + k.words.length], series: k.series, words: k.words });
  }
  out.sort((a, b) => a.range[0] - b.range[0]);
  for (let j = 1; j < out.length; j++) if (out[j].range[0] < out[j - 1].range[1]) throw new Error(`${name}: title_keys « ${out[j - 1].words} » and « ${out[j].words} » share words of the title: each word goes with one series`);
  return out;
}
// le titre d'une charte qui ne le dresse pas, pour y porter des mots liés : la police, la graisse et la taille des titres ordinaires
export const plainTitleStyle = T => ({ family: null, metrics: T.type.metrics, weight: T.type.weight.bold, size: T.type.size.title, case: "normal", spacing: 0, color: T.color.title, mark: null });

// a digit set small, above or below the line (CO₂, m²), that the typeface was not measured on: two thirds of the digit, not the width of a letter,
// which would push the mark of the words that follow
const smallDigit = (M, c) => { const d = c.normalize("NFKD"); return d !== c && /^[0-9]$/.test(d) && M[d] ? M[d] * 0.66 : null; };
const isSpace = c => /[ \t\n\r]/.test(c);
// The title in runs: [{ text (as drawn), size, marked, space }], each measured with the advance widths of its own typeface.
function runsOf(st, text, ranges, lang, keys = []) {
  const ws = Object.keys(st.metrics).map(Number), near = ws.reduce((a, k) => (Math.abs(k - st.weight) < Math.abs(a - st.weight) ? k : a), ws[0]), M = st.metrics[near], out = [];
  let i = 0;
  for (const ch of text) {
    const small = st.case === "small_caps" && ch !== upper(ch, lang) && ch === ch.toLowerCase(), shown = st.case === "normal" ? ch : upper(ch, lang);
    const size = small ? st.size * SMALL : st.size, marked = (rg => (rg ? rg[2] ?? true : false))(ranges.find(([a, b]) => i >= a && i < b)), space = isSpace(ch), key = keys.findIndex(k => i >= k.range[0] && i < k.range[1]);
    let w = 0; for (const c of shown) w += (M[c] ?? smallDigit(M, c) ?? M._fallback ?? M.n) / 1000 * size + st.spacing * st.size;
    const last = out.at(-1);
    if (last && last.size === size && last.marked === marked && last.space === space && last.key === key) { last.text += space ? "" : shown; if (!space) last.w += w; } else out.push({ text: space ? " " : shown, size, marked, space, w, key });
    i += ch.length;
  }
  return out;
}
// a word wider than the room, in large spaced capitals on a narrow image: the whole title is drawn smaller, just enough for it to hold
function fitted(T, text, ranges, room, lang, keys = [], base = titleStyle(T)) {
  const st = base, safety = T.type.safety || 1; let widest = 0, word = 0;
  for (const r of runsOf(st, text, ranges, lang, keys)) { word = r.space ? 0 : word + r.w * safety; widest = Math.max(widest, word); }
  return widest > room ? { ...st, size: Math.floor(st.size * room / widest * 10) / 10 } : st;
}
export function titleLines(T, text, ranges, room, lang = "en", st = fitted(T, text, ranges, room, lang), keys = []) {
  const lines = [], safety = T.type.safety || 1; let line = [], width = 0, word = [];
  const wide = l => l.reduce((a, r) => a + r.w, 0) * safety;
  const trim = l => { while (l.length && l.at(-1).space) l.pop(); return l; };
  const put = () => { if (!word.length) return; if (line.length && width + wide(word) > room + 1e-6) { lines.push(trim(line)); line = []; width = 0; } line.push(...word); width += wide(word); word = []; };
  for (const r of runsOf(st, text, ranges, lang, keys)) { if (!r.space) word.push(r); else { put(); if (line.length) { line.push(r); width += wide([r]); } } }
  put(); if (trim(line).length) lines.push(line);
  return lines;
}

// the title in an image: its lines, then the height they take; the mark is drawn first, behind the letters
// keys : les mots liés à une série, [{ range, look: { mode: "text" | "mark", color } }] : en couleur soulignée, ou au surligneur de la série
// a line of the head on its own axis: at the start, or in the middle when the charter centres its titles
export const headShift = (T, room, width) => (T.title?.align === "center" ? Math.max(0, (room - width) / 2) : 0);
export function titleSvg(T, text, marks, { x: x0, y, room, lang, keys = [] }) {
  const ranges = marks ?? [], base = titleStyle(T) ?? plainTitleStyle(T), st = fitted(T, text, ranges, room, lang, keys, base), lines = titleLines(T, text, ranges, room, lang, st, keys), lead = Math.round(st.size * T.type.line_height.title), safety = T.type.safety || 1, bits = []; let x = x0;
  const attrs = `${st.family ? ` font-family="${esc(st.family)}"` : ""} font-weight="${st.weight}"${st.spacing ? ` letter-spacing="${n1(st.spacing * st.size)}"` : ""}`;
  // une bande sous des runs consécutifs qui vérifient `on`, de la couleur `color`, à l'épaisseur et à la place données
  const bands = (runs, base0, on, colorOf, position, thickness) => {
    let at = x, from = null, to = null, c = null;
    const end = () => { if (from != null) { const h = thickness * st.size; bits.push(rect(from, position === "under" ? base0 + 0.1 * st.size : base0 + 0.14 * st.size - h, to - from, h, { fill: c })); } from = null; };
    for (const r of runs) { const w = r.w * safety; if (on(r) && (from == null || colorOf(r) === c)) { if (from == null) { from = at; c = colorOf(r); } to = at + w - st.spacing * st.size; } else if (from != null && !(r.space && on(r))) { end(); if (on(r)) { from = at; c = colorOf(r); to = at + w - st.spacing * st.size; } } at += w; }
    end();
  };
  lines.forEach((runs, k) => {
    const basel = y + st.size + k * lead; x = x0 + headShift(T, room, runs.reduce((a, r) => a + r.w, 0) * safety);
    if (st.mark) bands(runs, basel, r => r.marked === true, () => st.mark.color, st.mark.position, st.mark.thickness);
    for (const [s, k] of Object.entries(MARK_STYLES)) bands(runs, basel, r => r.marked === s, () => markInk(T, s), k.position, k.thickness);
    if (keys.length) {
      const look = r => (r.key >= 0 ? keys[r.key].look : null);
      bands(runs, basel, r => look(r)?.mode === "mark", r => look(r).color, "behind", T.title?.mark?.position === "behind" ? st.mark.thickness : MARKS.behind);
      bands(runs, basel, r => look(r)?.mode === "text", r => look(r).color, "under", MARKS.under);
    }
    const fillOf = r => (r.key >= 0 && keys[r.key].look.mode === "text" ? keys[r.key].look.color : null);
    const groups = runs.reduce((a, r) => { const l = a.at(-1), f = fillOf(r); if (l && (l.size === r.size || r.space) && l.fill === (r.space ? l.fill : f)) l.text += r.text; else a.push({ ...r, fill: f }); return a; }, []);
    bits.push(`<text x="${n1(x)}" y="${n1(basel)}" font-size="${st.size}" fill="${st.color}"${attrs}>${groups.map(r => (r.size === st.size && !r.fill ? esc(r.text) : `<tspan${r.size !== st.size ? ` font-size="${n1(r.size)}"` : ""}${r.fill ? ` fill="${r.fill}"` : ""}>${esc(r.text)}</tspan>`)).join("")}</text>`);
  });
  return { svg: bits.join(""), height: lines.length * lead };
}

// ---------- on a page ----------
// the title as it is written, its marked words in a span; capitals are a matter of style
export const titleHtml = (text, ranges, esc, keys = []) => {
  const spans = [...(ranges || []).map(([a, b, s]) => ({ a, b, open: s ? `<span class="fd-ts fd-ts-${s}">` : '<span class="fd-tm">' })), ...keys.map(k => ({ a: k.range[0], b: k.range[1], open: k.look.mode === "text"
    ? `<span class="fd-tk" style="color:${k.look.color};text-decoration:underline;text-decoration-color:${k.look.color};text-decoration-thickness:${MARKS.under}em;text-underline-offset:.1em">`
    : `<span class="fd-tk" style="background:linear-gradient(${k.look.color},${k.look.color}) 0 calc(50% + ${Math.round((0.49 - MARKS.behind / 2) * 1000) / 1000}em)/100% ${MARKS.behind}em no-repeat">` }))].sort((p, q) => p.a - q.a);
  let out = "", at = 0;
  for (const sp of spans) { if (sp.a < at) continue; out += `${esc(text.slice(at, sp.a))}${sp.open}${esc(text.slice(sp.a, sp.b))}</span>`; at = sp.b; }
  return out + esc(text.slice(at));
};
const caseCss = c => (c === "uppercase" ? "text-transform:uppercase;" : c === "small_caps" ? "font-variant-caps:small-caps;" : "");
export function titleCss(T, scope = ".fd") {
  const st = titleStyle(T); if (!st) return "";
  const m = st.mark, em = x => `${Math.round(x * 1000) / 1000}em`;
  return `${T.title?.align === "center" ? `\n${scope} h1,${scope} .fd-sentence{text-align:center;text-wrap:balance}` : ""}\n${scope} h1{font-size:${st.size}px;font-weight:${st.weight};${st.family ? `font-family:${st.family};` : ""}${caseCss(st.case)}${st.spacing ? `letter-spacing:${em(st.spacing)};` : ""}overflow-wrap:anywhere}`
    + (!m ? "" : m.position === "under" ? `${scope} .fd-tm{text-decoration:underline;text-decoration-color:${m.color};text-decoration-thickness:${em(m.thickness)};text-underline-offset:.1em;text-decoration-skip-ink:none}`
      : `${scope} .fd-tm{background:linear-gradient(${m.color},${m.color}) 0 calc(50% + ${em(0.49 - m.thickness / 2)})/100% ${em(m.thickness)} no-repeat;-webkit-box-decoration-break:clone;box-decoration-break:clone}`);
}
export const eyebrowCss = (T, scope = ".fd") => { const e = eyebrowStyle(T); return `\n${scope} .fd-num{font-size:${T.type.size.label}px;font-weight:${T.type.weight.bold};${caseCss(e.case)}${e.spacing ? `letter-spacing:${e.spacing}em;` : ""}color:${e.color};margin:0 0 ${T.space.inline / 4}px}`; };

// les runs d'une phrase recoupés à ses mots marqués ; un mot absent ne se marque pas
export function markRuns(runs, marks, typo = x => x) {
  if (!marks?.length) return runs;
  const text = runs.map(r => r.text).join(""), letter = c => c != null && /[\p{L}\p{N}]/u.test(c), at = new Array(text.length).fill(null);
  for (const mk of marks.slice(0, 6)) {
    const m = typo(markText(mk) ?? ""), style = markStyleOf(mk) ?? "underline"; if (!m.trim()) continue;
    let i = -1; while ((i = text.indexOf(m, i + 1)) >= 0) if (!letter(text[i - 1]) && !letter(text[i + m.length])) for (let k = i; k < i + m.length; k++) at[k] ??= style;
  }
  const out = []; let p = 0;
  for (const r of runs) for (let k = 0; k < r.text.length; k++, p++) {
    const mark = at[p], last = out.at(-1);
    if (last && last.bold === r.bold && last.mark === mark && last.from === r) last.text += r.text[k]; else out.push({ text: r.text[k], bold: r.bold, mark, from: r });
  }
  return out.map(({ from, mark, ...r }) => (mark ? { ...r, mark } : r));
}
