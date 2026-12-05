// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// The title of a figure, dressed by its charter: its typeface and weight, capitals or small capitals, colour, letter-spacing, size, a line above it
// (the eyebrow), and a line or a band under words that the figure names. The words stay the figure's: what is read aloud, copied or searched is
// the title as it is written. A charter that says nothing here (composition.title beyond its colour, style.type.title) draws as it always did.
import { readableOn } from "./color.mjs";
import { esc, n1, rect } from "./svg.mjs";
import { rolesOf } from "./theme-core.mjs";

export const CASES = ["normal", "uppercase", "small_caps"], SMALL = 0.8;   // a small capital is 0.8 of the capital
export const MARKS = { under: 0.08, behind: 0.42 };                        // the thickness of a mark, in parts of the size, when the charter gives none

// what the charter asks for, completed; null when it asks for nothing
export function titleStyle(T) {
  const t = T.title, own = T.type.title;
  if (!t && !own) return null;
  const m = t?.mark;
  return {
    family: own?.family ?? null, metrics: own?.metrics ?? T.type.metrics, weight: t?.weight ?? own?.weight ?? T.type.weight.bold,
    size: Math.round(T.type.size.title * (t?.scale ?? 1) * 10) / 10, case: t?.case ?? "normal", spacing: t?.letter_spacing ?? 0, color: T.color.title,
    mark: m?.color ? { color: m.color, position: m.position ?? "behind", thickness: m.thickness ?? MARKS[m.position ?? "behind"] } : null,
  };
}
// The line above the title: a short text of the figure, or its number when the collection asks for it. Its ink is the charter's; without one, the ink of titles when
// the charter dresses them, else the accent, darkened just enough to be read on the paper.
export const eyebrowInk = T => T.title?.eyebrow?.color ?? (titleStyle(T) ? T.color.title : readableOn(rolesOf(T).accent, T.color.paper));
export const eyebrowStyle = T => ({ color: eyebrowInk(T), case: T.title?.eyebrow?.case ?? "uppercase", spacing: T.title?.eyebrow?.letter_spacing ?? 0 });

// The short line and the marked words of a figure, as its file gives them: what is wrong with them, or null. An import refuses them before anything is drawn.
export function headProblem({ title, eyebrow, title_marks }, name = "figure") {
  if (eyebrow != null && (typeof eyebrow !== "string" || !eyebrow.trim() || eyebrow.length > 60)) return `${name}: eyebrow is a short text (60 characters at most)`;
  if (title_marks == null) return null;
  if (!Array.isArray(title_marks) || title_marks.length > 6 || title_marks.some(m => typeof m !== "string" || !m.trim())) return `${name}: title_marks is a list of words of the title (six at most)`;
  try { markRanges(String(title ?? ""), title_marks, name); return null; } catch (e) { return e.message; }
}
// the words of the title that the figure marks, as ranges of characters; a phrase that the title does not have is an error
export function markRanges(title, marks, name = "figure") {
  const letter = c => c != null && /[\p{L}\p{N}]/u.test(c), out = [];
  for (const m of marks || []) {
    let at = -1, found = false;
    while ((at = title.indexOf(m, at + 1)) >= 0) if (!letter(title[at - 1]) && !letter(title[at + m.length])) { out.push([at, at + m.length]); found = true; }
    if (!found) throw new Error(`${name}: title_marks « ${m} » is not in the title « ${title} »`);
  }
  if (out.length > 12) throw new Error(`${name}: title_marks marks ${out.length} places of the title; twelve at most`);
  return out.sort((a, b) => a[0] - b[0]);
}

const isSpace = c => /[ \t\n\r]/.test(c);
// The title in runs: [{ text (as drawn), size, marked, space }], each measured with the advance widths of its own typeface.
function runsOf(st, text, ranges, lang) {
  const keys = Object.keys(st.metrics).map(Number), near = keys.reduce((a, k) => (Math.abs(k - st.weight) < Math.abs(a - st.weight) ? k : a), keys[0]), M = st.metrics[near], out = [];
  let i = 0;
  for (const ch of text) {
    const small = st.case === "small_caps" && ch !== ch.toLocaleUpperCase(lang) && ch === ch.toLocaleLowerCase(lang), shown = st.case === "normal" ? ch : ch.toLocaleUpperCase(lang);
    const size = small ? st.size * SMALL : st.size, marked = ranges.some(([a, b]) => i >= a && i < b), space = isSpace(ch);
    let w = 0; for (const c of shown) w += (M[c] ?? M._fallback ?? M.n) / 1000 * size + st.spacing * st.size;
    const last = out.at(-1);
    if (last && last.size === size && last.marked === marked && last.space === space) { last.text += space ? "" : shown; if (!space) last.w += w; } else out.push({ text: space ? " " : shown, size, marked, space, w });
    i += ch.length;
  }
  return out;
}
// a word wider than the room, in large spaced capitals on a narrow image: the whole title is drawn smaller, just enough for it to hold
function fitted(T, text, ranges, room, lang) {
  const st = titleStyle(T), safety = T.type.safety || 1; let widest = 0, word = 0;
  for (const r of runsOf(st, text, ranges, lang)) { word = r.space ? 0 : word + r.w * safety; widest = Math.max(widest, word); }
  return widest > room ? { ...st, size: Math.floor(st.size * room / widest * 10) / 10 } : st;
}
export function titleLines(T, text, ranges, room, lang = "en", st = fitted(T, text, ranges, room, lang)) {
  const lines = [], safety = T.type.safety || 1; let line = [], width = 0, word = [];
  const wide = l => l.reduce((a, r) => a + r.w, 0) * safety;
  const trim = l => { while (l.length && l.at(-1).space) l.pop(); return l; };
  const put = () => { if (!word.length) return; if (line.length && width + wide(word) > room + 1e-6) { lines.push(trim(line)); line = []; width = 0; } line.push(...word); width += wide(word); word = []; };
  for (const r of runsOf(st, text, ranges, lang)) { if (!r.space) word.push(r); else { put(); if (line.length) { line.push(r); width += wide([r]); } } }
  put(); if (trim(line).length) lines.push(line);
  return lines;
}

// the title in an image: its lines, then the height they take; the mark is drawn first, behind the letters
export function titleSvg(T, text, marks, { x, y, room, lang }) {
  const ranges = marks ?? [], st = fitted(T, text, ranges, room, lang), lines = titleLines(T, text, ranges, room, lang, st), lead = Math.round(st.size * T.type.line_height.title), safety = T.type.safety || 1, bits = [];
  const attrs = `${st.family ? ` font-family="${esc(st.family)}"` : ""} font-weight="${st.weight}"${st.spacing ? ` letter-spacing="${n1(st.spacing * st.size)}"` : ""}`;
  lines.forEach((runs, k) => {
    const base = y + st.size + k * lead;
    if (st.mark) {
      let at = x, from = null, to = null;
      const end = () => { if (from != null) { const h = st.mark.thickness * st.size; bits.push(rect(from, st.mark.position === "under" ? base + 0.1 * st.size : base + 0.14 * st.size - h, to - from, h, { fill: st.mark.color })); } from = null; };
      for (const r of runs) { const w = r.w * safety; if (r.marked) { from ??= at; to = at + w - st.spacing * st.size; } else if (from != null && !r.space) end(); else if (from != null && r.space && !r.marked) end(); at += w; }
      end();
    }
    bits.push(`<text x="${n1(x)}" y="${n1(base)}" font-size="${st.size}" fill="${st.color}"${attrs}>${runs.reduce((a, r) => { const l = a.at(-1); if (l && (l.size === r.size || r.space)) l.text += r.text; else a.push({ ...r }); return a; }, []).map(r => (r.size === st.size ? esc(r.text) : `<tspan font-size="${n1(r.size)}">${esc(r.text)}</tspan>`)).join("")}</text>`);
  });
  return { svg: bits.join(""), height: lines.length * lead };
}

// ---------- on a page ----------
// the title as it is written, its marked words in a span; capitals are a matter of style
export const titleHtml = (text, ranges, esc) => { let out = "", at = 0; for (const [a, b] of ranges || []) { if (a < at) continue; out += `${esc(text.slice(at, a))}<span class="fd-tm">${esc(text.slice(a, b))}</span>`; at = b; } return out + esc(text.slice(at)); };
const caseCss = c => (c === "uppercase" ? "text-transform:uppercase;" : c === "small_caps" ? "font-variant-caps:small-caps;" : "");
export function titleCss(T, scope = ".fd") {
  const st = titleStyle(T); if (!st) return "";
  const m = st.mark, em = x => `${Math.round(x * 1000) / 1000}em`;
  return `\n${scope} h1{font-size:${st.size}px;font-weight:${st.weight};${st.family ? `font-family:${st.family};` : ""}${caseCss(st.case)}${st.spacing ? `letter-spacing:${em(st.spacing)};` : ""}overflow-wrap:anywhere}`
    + (!m ? "" : m.position === "under" ? `${scope} .fd-tm{text-decoration:underline;text-decoration-color:${m.color};text-decoration-thickness:${em(m.thickness)};text-underline-offset:.1em;text-decoration-skip-ink:none}`
      : `${scope} .fd-tm{background:linear-gradient(${m.color},${m.color}) 0 calc(50% + ${em(0.49 - m.thickness / 2)})/100% ${em(m.thickness)} no-repeat;-webkit-box-decoration-break:clone;box-decoration-break:clone}`);
}
export const eyebrowCss = (T, scope = ".fd") => { const e = eyebrowStyle(T); return `\n${scope} .fd-num{font-size:${T.type.size.label}px;font-weight:${T.type.weight.bold};${caseCss(e.case)}${e.spacing ? `letter-spacing:${e.spacing}em;` : ""}color:${e.color};margin:0 0 ${T.space.inline / 4}px}`; };
