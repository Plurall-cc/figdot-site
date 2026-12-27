// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// The frame of an exported figure: everything an image must carry once it
// travels without its page (P1), in the four modules of the contract: the
// framing (title, explanatory subtitle), the drawing(s), the legend and the notes,
// the mentions (unit and option: variables and options; perimeter; sources and
// their dates), and the collection's credit line. Every colour, size, stroke and spacing is a
// theme token; every label comes from the collection's locale.
import { textWidth, wrapRuns, wrapText, htmlToRuns } from "./text.mjs";
import { familyFor } from "./theme-core.mjs";
import { eyebrowStyle, headShift, markBox, markInk, markRuns, ruleInk, ruleStyleOf, titleStyle, titleSvg } from "./title.mjs";
import { esc, n1, rect, line, attrs, PLAIN_HAND } from "./svg.mjs";
import { EN, upper } from "./locale.mjs";
import { markSvg } from "./mark.mjs";
import { areaColours, styler } from "./rendering.mjs";
import { darkPaper } from "./color.mjs";
import { commonLegend } from "./legend.mjs";
import { roleColor } from "./emphasis.mjs";

// What may go with the drawing. The drawing always stays. Two vocabularies name the same atoms:
//  - the modules (`show`), the four of the contract and the two ends of the figure: cadrage, variables, legende, sources, link, badge;
//  - the parts (`parts`), one by one: see docs/public/reference/embed-parameters.md.
// An address or a command that asks for modules keeps giving what it gave. An image has no switch and no fold: `options` and `details` ask
// nothing of it. Without a list, the defaults of the collection's visibility: the link and the mention as soon as the collection's pages
// exist at their address (open by link, or public), since the page is reachable only then.
export const MODULES = ["cadrage", "variables", "legende", "sources", "link", "badge"];
export const PARTS = ["title", "sentence", "options", "legend", "notes", "sources", "details", "link", "badge"];
export const ATOMS = {
  modules: { cadrage: ["title", "sentence"], variables: ["options", "line-unit"], legende: ["legend", "notes", "details-notes"], sources: ["line-sources", "details-sources"], link: ["link"], badge: ["badge"] },
  parts: { title: ["title"], sentence: ["sentence"], options: ["options"], legend: ["legend"], notes: ["notes"], sources: ["line-sources", "line-unit"], details: ["details-notes", "details-sources"], link: ["link"], badge: ["badge"] },
};
export const PAGE_ONLY = ["link", "badge"];
export const defaultModules = visibility => new Set(visibility !== "private" ? MODULES : MODULES.filter(m => !PAGE_ONLY.includes(m)));
// the atoms of a set of modules, or of parts (a set that carries `.parts`, see parseParts)
export const atomsOf = show => new Set([...show].flatMap(x => ATOMS[show.parts ? "parts" : "modules"][x] ?? []));
export const refusalOfPageModules = (show, visibility) => {
  const asked = show ? PAGE_ONLY.filter(m => show.has(m)) : [];
  if (asked.length && visibility === "private")
    throw new Error(`« ${asked.join("\u00a0» et «\u00a0")} » demandé sur une collection privée : sa page n'est pas accessible, le lien et la mention n'auraient nulle part où mener ; ils ne se règlent que sur une collection ouverte par lien ou publique`);
};
// l'adresse lisible d'une page : sans « https:// », sans barre finale
export const readableAddress = a => String(a).replace(/^https?:\/\//, "").replace(/\/+$/, "");
// "cadrage,sources" -> Set; "" -> the drawing alone; an unknown module is an error
const parseList = (list, known, one, many) => {
  if (list == null) return null;
  const ids = String(list).split(",").map(x => x.trim()).filter(Boolean), bad = ids.filter(x => !known.includes(x));
  if (bad.length) throw new Error(`${one} : ${bad.join(", ")} (${many} : ${known.join(", ")} ; aucun : la visualisation seule)`);
  return new Set(ids);
};
export const parseModules = list => parseList(list, MODULES, "module inconnu", "modules");
// the same, part by part; the set says which vocabulary it speaks
export const parseParts = list => { const s = parseList(list, PARTS, "élément inconnu", "éléments"); return s && Object.assign(s, { parts: true }); };

// Une adresse plus large que sa place se coupe après une barre, jamais ailleurs, et sans trait d'union ; celle qui tient n'est pas touchée.
function breakAddress(T, lines, room, fs, weight) {
  return lines.flatMap(l => {
    if (textWidth(T, l, fs, weight) <= room + 1e-6 || !l.includes("/")) return [l];
    const out = [""];
    for (const part of l.split(/(?<=\/)/)) { if (out.at(-1) && textWidth(T, out.at(-1) + part, fs, weight) > room) out.push(""); out[out.length - 1] += part; }
    return out;
  });
}

// Une source sur sa ligne : émetteur, titre, date en lettres, puis le nombre d'adresses ou de fichiers s'il y en a. Le titre ne répète
// pas l'émetteur ; un titre en minuscule initiale (« the study's records ») perd l'article « the » et prend la majuscule, rien d'autre.
export const sourceTitle = t => { const x = String(t).trim().replace(/^the\s+(?=\S)/, ""); return x.charAt(0).toUpperCase() + x.slice(1); };
const stop = x => String(x).trim().replace(/[.\s]+$/, "") + ".";
export const sourceName = s => String(s.issuer && s.title ? `${s.issuer} \u2014 ${sourceTitle(s.title)}` : s.words).trim().replace(/[.\s]+$/, "");
export function sourceLine(s, locale = EN) {
  const L = locale.labels, n = k => locale.formatNumber(k);
  const date = s.as_of ? locale.asOf(s.as_of) : s.undated === "reading" ? L.source_access_undated : L.undated;
  const addresses = s.page_links?.length ? locale.countLabel("source_links", s.page_links.length) : "";
  const files = s.links?.length ? stop(locale.countLabel("source_files", s.links.length)) : "";
  const frozen = s.frozen ? L.frozen_on.replace("{date}", locale.formatDateShort(s.frozen)) : "";
  // un fond de carte : la mention que sa licence exige, mot pour mot, puis sa catégorie et sa fraîcheur en clair
  const said = s.attribution ? stop(s.attribution) : "";
  const state = s.category ? stop([s.category.charAt(0).toUpperCase() + s.category.slice(1), s.freshness].filter(Boolean).join("; ")) : "";
  return [stop(sourceName(s)), date, frozen, addresses, files, said, state].filter(Boolean).join(" ");
}

// The mentions under the drawing, in order: unit, option, perimeter, then either
// the sources, one line each with its own date, or the single source
// in words followed by the date sentence (`dating`), as in the first format.
export function footerMentions(result, locale = EN) {
  const L = locale.labels, ms = [];
  if (result.unit) ms.push({ key: "unit", label: L.unit, lines: [result.unit] });
  if (result.option_label) ms.push({ key: "option", label: L.option, lines: [result.option_label] });
  if (result.perimeter) ms.push({ key: "perimeter", label: L.perimeter, lines: [result.perimeter] });
  if (result.sources) ms.push({ key: "sources", label: result.sources.length > 1 ? L.sources : L.source,
    // numérotées quand un dessin y renvoie (« [2] » dans la chaîne d'étapes)
    lines: result.sources.map((s, i) => `${result.numbered_sources ? `[${i + 1}] ` : ""}${sourceLine(s, locale)}`) });
  else ms.push({ key: "source", label: L.source, lines: [`${result.source_words}. ${result.dating}`] });
  return ms;
}

// ---------- the compact line ----------
// Who the sources come from, each once with the years of its data, then the unit and the option: what a reader needs at a glance. The sources
// in full (title, link, date) are in the fold of the page, in the notice and in the figure's page.
// The short name of an issuer: the one the source gives (`short`), else the acronym its name gives in brackets (« Institut … (INAO) »), else its name without what is in brackets.
export function issuerOf(s) {
  // OpenStreetMap: the credit its licence (ODbL) asks, word for word, whatever words the source gives
  if (/^(©\s*)?openstreetmap\b/i.test(String(s.short ?? s.issuer ?? s.words ?? "").trim())) return "© OpenStreetMap contributors";
  if (s.short) return s.short;
  const full = String(s.issuer ?? String(s.words ?? "").split(/,|\s\u2014\s/)[0]).replace(/\s+/g, " ").trim().slice(0, 300).trim(), acronym = /\(([A-Z][A-Z0-9&.-]{1,11})\)/.exec(full)?.[1];
  return acronym ?? (full.replace(/\s*\([^)]*\)/g, "").trim() || full);
}
const yearOf = d => /^\d{4}/.exec(String(d ?? ""))?.[0] ?? null;
export function sourceGroups(result) {
  const list = result.sources ?? [{ words: result.source_words, as_of: /\b(1[5-9]|20)\d\d\b/.exec(result.dating ?? "")?.[0] ?? null }], out = [];
  list.forEach((s, i) => {
    if (s.boundaries || s.outlines) return;   // the boundaries of a map have their own line
    const name = issuerOf(s); let g = out.find(x => x.name === name);
    if (!g) out.push(g = { name, years: [], refs: [] });
    const y = yearOf(s.as_of); if (y && !g.years.includes(y)) g.years.push(y);
    if (result.numbered_sources) g.refs.push(i + 1);
  });
  for (const g of out) g.years.sort();
  return out;
}
// la date la plus récente à laquelle les données d'une figure ont été figées (« AAAA-MM-JJ »), ou null : lue dans ses sources
export const frozenOf = result => (result.sources ?? []).map(s => s.frozen).filter(Boolean).map(d => String(d).slice(0, 10)).sort().at(-1) ?? null;
// [{ atom, key, label, text }]
// la licence d'une source, en court, pour une image qui part ailleurs : les noms connus ramenés à leur forme courante ; un texte long (un
// renvoi à un article de loi) n'est pas abrégé, il reste sur la page de la figure
export function shortLicence(text) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim(); if (!t) return null;
  if (/licence ouverte|open licen[cs]e|etalab|fr-lo/i.test(t)) return `Licence Ouverte${/2\.0/.test(t) ? " 2.0" : ""}`;
  const cc = /\bCC[ -]?(BY(?:[ -](?:SA|NC|ND))*|0)[ -]?(\d\.\d)?/i.exec(t); if (cc) return `CC ${cc[1].toUpperCase().replace(/ /g, "-")}${cc[2] ? ` ${cc[2]}` : ""}`;
  if (/\bODbL\b/i.test(t)) return "ODbL";
  return t.length <= 40 ? t : null;
}
// the boundaries a map is drawn on: which division, of when, whose, under what licence. « regions, Dec 2021 – Dec 2024, Central Statistics Agency,
// via OCHA, CC BY-IGO »
// `brief`: whose, and of when for an edition that has ended, for a line where they stand among the sources; a licence that asks for nothing is left out
export function boundariesLine(s, locale = EN, brief = false) {
  if (brief && !s.boundaries.words) { const b = s.boundaries, y = d => String(d ?? "").slice(0, 4), last = d => (/^\d{4}-\d\d-\d\d$/.test(d) ? new Date(Date.parse(d) - 864e5).toISOString() : d), lic = /^CC BY-IGO/.test(s.licence ?? "") ? "CC BY-IGO" : shortLicence(s.licence); return [String(s.issuer).replace(/\s*\([^)]*\)/g, "").trim() + (b.valid_to ? ` (${[...new Set([y(b.valid_from), y(last(b.valid_to))])].join("\u2013")})` : ""), b.via ? `via ${b.via}` : null, /^CC 0/.test(lic ?? "") ? null : lic].filter(Boolean).join(", "); }
  const b = s.boundaries, whose = [String(s.issuer).replace(/\s*\([^)]*\)/g, "").trim(), b.via ? `via ${b.via}` : null, /^CC BY-IGO/.test(s.licence ?? "") ? "CC BY-IGO" : shortLicence(s.licence)]; if (b.also) return (b.words ? [b.words] : whose).filter(Boolean).join(", ");   // another issuer of the same map, named after the first
  const L = locale.labels, month = d => { const m = /^(\d{4})-(\d{2})/.exec(d ?? ""); return m ? `${locale.monthsShort[m[2] - 1]} ${m[1]}` : String(d); }, name = b.label[locale.lang] ?? b.label.en;
  // an edition ends the day the next one starts: its last month is the one before
  const last = d => { const m = /^(\d{4})-(\d{2})-01$/.exec(d); return m ? (m[2] === "01" ? `${m[1] - 1}-12` : `${m[1]}-${String(m[2] - 1).padStart(2, "0")}`) : d; };
  const when = b.valid_from && b.valid_to ? `${month(b.valid_from)} \u2013 ${month(last(b.valid_to))}` : b.valid_from ? L.boundaries_since.replace("{date}", month(b.valid_from)) : null;
  if (b.words) return [locale.lang === "de" ? name : name.charAt(0).toLowerCase() + name.slice(1), when, b.words].filter(Boolean).join(", ");   // a mention its licence asks for word for word
  return [locale.lang === "de" ? name : name.charAt(0).toLowerCase() + name.slice(1), when, ...whose].filter(Boolean).join(", ");
}
export function compactLine(result, locale = EN, { licence = false, fold = false } = {}) {
  const L = locale.labels, groups = sourceGroups(result), n = (result.sources ?? [1]).filter(s => !s.boundaries && !s.outlines).length, out = [];
  out.push({ atom: "line-sources", key: "sources", label: n > 1 ? L.sources : L.source, text: groups.map(g => `${g.name}${g.years.length ? ` (${g.years.join(", ")})` : ""}${g.refs.length ? ` [${g.refs.join(", ")}]` : ""}`).concat(result.credits ?? []).join(", ") });   // credits: what the family of the signs drawn asks to name
  // la date à laquelle les données ont été figées, la plus récente quand la figure en a plusieurs (toutes sont dans le dépliant)
  const frozen = frozenOf(result);
  if (frozen) out.push({ atom: "line-sources", key: "frozen", label: (n > 1 ? L.frozen : L.frozen_single ?? L.frozen).replace(/ /g, "\u00a0"), text: locale.formatDateShort(frozen), bare: true });
  // chaque licence une fois ; une forme sans version se tait devant la même avec sa version
  const said = licence ? [...new Set((result.sources ?? []).map(x => shortLicence(x.licence)).filter(Boolean))] : [], licences = said.filter(x => !said.some(y => y !== x && y.startsWith(`${x} `)));
  if (licences.length) out.push({ atom: "line-sources", key: "licence", label: L.licence, text: licences.join(", ") });
  const drawnOn = (result.sources ?? []).filter(s => s.boundaries).sort((a, b) => !!a.boundaries.also - !!b.boundaries.also);
  // a new figure: one line under it, the boundaries at the end of the sources
  if (fold && drawnOn.length) { const semi = locale.lang === "fr" ? "\u202f; " : "; ", said = [...new Set(drawnOn.map(s => boundariesLine(s, locale, true)))].join(semi), w = L.boundaries; out[0].text += `${out[0].text ? semi : ""}${locale.lang === "de" ? w : w.charAt(0).toLowerCase() + w.slice(1)}${locale.colon}${said}`; }
  else for (const [i, s] of drawnOn.entries()) if (!s.boundaries.also || !i) out.push({ atom: "line-sources", key: "boundaries", label: L.boundaries, text: [s, ...(i ? [] : drawnOn.filter(x => x !== s && x.boundaries.also))].map(x => boundariesLine(x, locale)).join("; ") });
  // the outlines a map is drawn on, that hold no data of the figure: named as such, never among the sources of the numbers
  for (const s of result.sources ?? []) if (s.outlines) out.push({ atom: "line-sources", key: "boundaries", label: L.boundaries, text: [issuerOf(s), yearOf(s.as_of)].filter(Boolean).join(", ") });
  if (result.unit) out.push({ atom: "line-unit", key: "unit", label: L.unit, text: result.unit });
  if (result.option_label) out.push({ atom: "line-unit", key: "option", label: L.option, text: result.option_label });
  return out.map(({ bare, ...x }) => ({ ...x, label: locale.typo(bare ? x.label : x.label + locale.colon.trimEnd()), text: locale.typo(x.text) }));
}
// the notes a reader must see without opening anything, then the others; the perimeter is one of them when it changes the reading
export function notesOf(result, locale = EN) {
  const must = new Set(result.essential || []), all = result.notes || [];
  const perimeter = result.perimeter ? locale.typo(`${locale.labels.perimeter}${locale.colon}${result.perimeter}`) : null;
  return { essential: [...all.filter(x => must.has(x)), ...(perimeter && result.essential_perimeter ? [perimeter] : [])], others: all.filter(x => !must.has(x)), perimeter: perimeter && !result.essential_perimeter ? perimeter : null };
}

// The same mentions as one line of text, for <desc> and for its test. In
// English with a single source it is, character for character, the original line:
// "Unit: … Rule: … Perimeter: … Source: …. Data as of …".
export function ruleLine(result, locale = EN) {
  const ms = footerMentions(result, locale);
  return locale.typo(ms.map(m => m.label + locale.colon + m.lines.join(m.key === "sources" || m.key === "source" ? " " : locale.listSep)).join(". "));
}

function runsSvg(lines, x, y0, size, lead, fill, weights, family = null) {
  return lines.map((runs, i) => `<text x="${n1(Array.isArray(x) ? x[i] : x)}" y="${n1(y0 + i * lead)}"${family ? ` font-family="${esc(family)}"` : ""} font-size="${size}" fill="${fill}">`
    + runs.map(r => `<tspan font-weight="${r.bold ? weights.bold : weights.regular}"${r.fill ? ` fill="${r.fill}"` : ""}>${esc(r.text)}</tspan>`).join("")
    + `</text>`).join("");
}

// ---------- the blocks of a figure ----------
// Each writes itself in a flow { x, y, inner, bits }: from x, over a width of inner, down from y. composeExport stacks them in one column; a sheet of a fixed
// size (engine/lib/sheet.mjs) puts the same blocks elsewhere. The words are the same everywhere: they are written here only.
export function blocksOf({ meta, result, drawings, theme, locale = EN, link = null, legendPosition = "bottom", eyebrow = null, marks = null, keys = null, has = () => true, licence = false, seed }) {
  const T = theme, S = T.space, Z = T.type.size, W = T.type.weight, C = T.color, L = T.type.line_height;
  const X = T.frame.text, I = role => C[role];   // the inks of the frame's texts (composition.text)
  const typo = locale.typo, title = typo(meta.title);
  // how the charter renders areas and strokes (style.render), the same in the drawing and in its legend; nothing for a charter that says nothing
  const ST = drawingStyler(T, meta, drawings, seed);   // worked out only for a charter that renders
  // the line of sources and the notes: in the design system's note typeface when it has one (a display face does not read at the smallest size)
  const NT = T.type.note?.family && T.type.note?.metrics ? { ...T, type: { ...T.type, metrics: T.type.note.metrics } } : T, noteFamily = NT === T ? null : T.type.note.family;
  const lineBlock = (F, lines, size, lead, fill, weights, x = F.x, family = null) => {
    F.y += size;                                   // baseline of the first line
    F.bits.push(runsSvg(lines, x, F.y, size, lead, fill, weights, family));
    F.y += (lines.length - 1) * lead + (lead - size);
  };
  // the common legend (legend.mjs): what it takes from the drawing (the colours that it carries, the sizes of its circles) and from the table (how
  // many rows are in each class, the smallest value and the largest)
  function common(F, card, legend, swatchAt, ends) {
    const entries = legend.map(e => ({ ...e, label: typo(e.label) })), sizes = drawings.find(d => d.sizes)?.sizes, amounts = drawings.find(d => d.amounts)?.amounts, pair = drawings.find(d => d.pair)?.pair, title = card.title ?? drawings.find(d => d.legendTitle)?.legendTitle, svg = drawings.map(d => d.svg).join("").toLowerCase(), t = result.table, at = h => (h == null ? -1 : t?.headers.indexOf(h) ?? -1), v = at(card.measure), k = at(card.by);
    const told = drawings.find(d => d.absent)?.absent?.map(typo), seen = e => { if (told) return !told.includes(typo(e.label)); const c = e.shape === "line" || e.shape === "arrow" ? e.stroke : e.shape === "box" ? (e.stroke && e.fill === C.paper ? e.stroke : e.fill) : null; return typeof c !== "string" || !c.startsWith("#") || svg.includes(`"${c.toLowerCase()}"`); };
    if (!entries.some(seen) && !sizes && !amounts && !pair && !title && !card.lines) return;
    const nums = v < 0 ? [] : t.rows.map(r => r[v]).filter(x => x !== "" && x != null).map(Number), short = x => Number(x.toPrecision(3));
    swatchAt.box = (e, x, y, w, h) => { const inside = e.shape === "zone" ? [rect(x, y, w, h, { fill: e.fill }), ...Array.from({ length: Math.max(1, Math.floor(w / Math.min(w, h))) }, (_, i) => zoneMarks(x + i * Math.min(w, h), y, Math.min(w, h), e, T.stroke))].join("") : rect(x, y, w, h, { fill: e.fill, stroke: e.stroke || C.paper, "stroke-width": T.stroke.hairline }); return ST.swatch(inside); };
    commonLegend(F, { T, card: { ...card, ...(amounts && !entries.length ? { title: null, unit: null } : title ? { title } : {}), ...(nums.length && nums.every(Number.isFinite) ? { span: [short(Math.min(...nums)), short(Math.max(...nums))] } : {}), counts: k >= 0 && card.counts && (x => (x ? locale.labels.per_class.replace("{what}", x) : locale.labels[card.counts] ?? locale.labels.per_area))(drawings.find(d => d.counted)?.counted),
      ...(k >= 0 && nums.length ? { holds: b => { const c = card.classes.map(typo); return t.rows.every(r => { const i = c.indexOf(typo(String(r[k]))), x = Number(r[v]); return i < 0 || r[v] === "" || r[v] == null || (x >= (b[i] ?? -Infinity) && x <= (b[i + 1] ?? Infinity)); }); } } : {}), counted: e => t.rows.filter(r => typo(String(r[k])) === e.label).length, lines: card.lines?.map(l => ({ ...l, ink: l.color ? roleColor(T, l.color) : null })) },
      entries, drawn: seen, sizes, amounts, pair, ends, locale, swatchAt, keyed: F.keyed ?? ((i, words, room, draw) => draw()), ink: C.ink, muted: I(T.figure.text.secondary) });
    F.y += legendPosition === "top" ? S.block : S.inline;
  }
  const B = {
    style: ST,
    title(F) {
      const top = F.y;
      const titleLead = Math.round(Z.title * L.title);
      if (eyebrow) {
        // le surtitre : un texte court de la figure, ou son numéro quand la collection le demande ; en capitales, sauf si la charte dit autre chose
        const e = eyebrowStyle(T), shown = e.case === "normal" ? typo(eyebrow) : upper(typo(eyebrow), locale.lang), lead = Math.round(Z.label * L.text);
        const lines = textWidth(T, shown, Z.label, W.bold) + e.spacing * Z.label * shown.length > F.inner ? wrapText(T, shown, F.inner / (1 + e.spacing), Z.label, W.bold) : [shown];
        if (e.spacing) F.bits.push(`<g letter-spacing="${n1(e.spacing * Z.label)}">`);
        lineBlock(F, lines.map(text => [{ text, bold: true }]), Z.label, lead, e.color, W);
        if (e.spacing) F.bits.push("</g>");
        F.y += S.inline / 4;
      }
      if (titleStyle(T) || keys?.length || marks?.some(m => m[2])) { const t = titleSvg(T, title, marks, { x: F.x, y: F.y, room: F.inner, lang: locale.lang, keys: keys ?? [] }); F.bits.push(t.svg); F.y += t.height; }
      else lineBlock(F, wrapRuns(T, [{ text: title, bold: true }], F.inner, Z.title, W), Z.title, titleLead, C.title,
        { regular: W.bold, bold: W.bold });
      if (!ST.plain) { const m = Math.min(S.inline / 2, F.x); F.bits.push(ST.cartouche(F.x - m, top - S.inline / 2, F.inner + 2 * m, F.y - top + S.inline)); }
      if (!ST.plain) { const rl = ST.titleRule(F.x, F.y + S.inline / 2, F.inner); if (rl) { F.bits.push(rl); F.y += S.inline; } }
      F.y += has("sentence") ? S.inline : S.block;
    },
    sentence(F) {
      const sentLead = Math.round(Z.sentence * L.text);
      const sentence = wrapRuns(T, markRuns(htmlToRuns(result.subtitle.html), meta.sentence_marks, locale.typo), F.inner, Z.sentence, W);
      const from = sentence.map(runs => F.x + headShift(T, F.inner, runs.reduce((a, r) => a + textWidth(T, r.text, Z.sentence, r.bold ? W.bold : W.regular), 0)));
      // les mots marqués (sentence_marks), derrière le texte
      sentence.forEach((runs, i) => {
        let x = from[i]; const base = F.y + Z.sentence + i * sentLead;
        for (const r of runs) {
          const w = textWidth(T, r.text, Z.sentence, r.bold ? W.bold : W.regular);
          if (r.mark && r.text.trim()) { const b = markBox(r.mark, base, Z.sentence); F.bits.push(rect(x, b.y, w, b.h, { fill: markInk(T, r.mark) })); }
          x += w;
        }
      });
      // le soulignement d'accent de la charte, sous les nombres en gras de la phrase (derrière le texte) ; une charte qui n'en déclare pas n'en dessine pas
      const u = T.data?.accent_underline;
      if (u) sentence.forEach((runs, i) => {
        let x = from[i];
        for (const r of runs) {
          const w = textWidth(T, r.text, Z.sentence, r.bold ? W.bold : W.regular);
          if (r.bold && r.text.trim()) {
            const lead = r.text.length - r.text.trimStart().length, shown = r.text.trim();
            const x0 = x + textWidth(T, r.text.slice(0, lead), Z.sentence, W.bold), w0 = textWidth(T, shown, Z.sentence, W.bold);
            const base = F.y + Z.sentence + i * sentLead, boxH = sentLead, centre = base - Z.sentence * 0.35;
            F.bits.push(rect(x0, centre - boxH / 2 + u.start * boxH, w0, (u.end - u.start) * boxH, { fill: u.color }));
          }
          x += w;
        }
      });
      lineBlock(F, sentence, Z.sentence, sentLead, I(X.sentence), W, from);
      F.y += S.block;
    },
    drawings(F) {
      for (const d of drawings) {
        if (d.width > F.inner + 0.5) throw new Error(`drawing ${d.width}px wider than the frame's ${F.inner}px`);
        const inside = (d.plain ? d.svg : ST.drawing(d.svg)).replace(/^<svg /, `<svg x="${n1(F.x)}" y="${n1(F.y)}" `);
        F.bits.push(inside);
        F.y += d.height + S.block;
      }
    },
    // Legend entries: [label, fill, stroke?] for a swatch, or an object
    // { label, fill?, stroke?, shape: "box" | "line" | "symbol", width?, casing?, glyph? }: a line
    // is drawn as a stroke across the swatch, for a boundary or a trace (with its casing, for a road);
    // a symbol is a locator-map badge: a disc of fill and its glyph.
    legend(F) {
      const legend = legendOf(drawings), card = drawings.find(d => d.legendCard)?.legendCard; if (card?.hide || (!legend.length && !card)) return;
      const sw = S.swatch, gapAfter = S.inline / 2, gapItem = S.block;
      let lx = F.x;
      const lineH = Math.max(sw, Z.label) + S.inline;
      // les extrémités d'une échelle ordonnée (scale_ends) : un mot avant la première marche, un après la dernière, sur la ligne de la légende
      const ends = drawings.find(d => d.scaleEnds)?.scaleEnds, endText = s => {
        const t = typo(s), w = textWidth(T, t, Z.label, W.regular);
        if (lx > F.x && lx + w > F.x + F.inner) { lx = F.x; F.y += lineH; }
        F.bits.push(`<text x="${n1(lx)}" y="${n1(F.y + sw - 1)}" font-size="${Z.label}" fill="${I(T.figure.text.secondary)}" font-style="italic" data-scale-end="1">${esc(t)}</text>`);
        lx += w + gapAfter * 2;
      };
      // la case d'une entrée, à sa place
      const swatchAt = (e, x, y) => {
          if (e.shape === "dot") F.bits.push(`<circle cx="${n1(x + sw / 2)}" cy="${n1(y + sw / 2)}" r="${n1(sw / 3.5)}" fill="${e.fill}"/>`);
          else if (e.shape === "glyph") F.bits.push(e.glyphAt(x + sw / 2, y + sw / 2, sw));
          else if (e.shape === "symbol") {
            // un pictogramme de carte de localisation : sa pastille, réduite à la taille de la case
            F.bits.push(`<circle ${attrs({ cx: n1(x + sw / 2), cy: n1(y + sw / 2), r: n1(sw / 2), fill: e.fill })}/>${e.glyphAt(x + sw / 2, y + sw / 2, sw / 18)}`);
          } else if (e.shape === "mark") {
            // un repère numéroté : le disque de l'encre et son « 1 »
            F.bits.push(`<circle ${attrs({ cx: n1(x + sw / 2), cy: n1(y + sw / 2), r: n1(sw / 2), fill: e.fill })}/>`, `<text x="${n1(x + sw / 2)}" y="${n1(y + sw * 0.8)}" font-size="${n1(sw * 0.75)}" font-weight="${W.bold}" fill="${e.stroke}" text-anchor="middle">${e.n ?? 1}</text>`);
          } else if (e.shape === "chip") {
            // un minéral : son symbole chimique dans un cartouche cerné
            F.bits.push(`<rect ${attrs({ x: n1(x - 2), y: n1(y), width: n1(sw + 4), height: n1(sw), rx: 2, fill: e.fill, stroke: e.stroke, "stroke-width": T.stroke.regular })}/>`, `<text x="${n1(x + sw / 2)}" y="${n1(y + sw * 0.78)}" font-size="${n1(sw * 0.7)}" font-weight="${W.bold}" fill="${e.stroke}" text-anchor="middle">${esc(e.text)}</text>`);
          } else if (e.shape === "zone") {
            // une zone : son fond, sa trame (hachures ou points) et son contour en tirets, à la taille de la case
            F.bits.push(e.pencil ? ST.swatch(rect(x, y, sw, sw, { fill: e.fill, "data-pencil-lines": e.pencil })) : rect(x, y, sw, sw, { fill: e.fill }), zoneMarks(x, y, sw, e, T.stroke), ...(e.outline === false ? [] : [rect(x, y, sw, sw, { fill: "none", stroke: e.stroke, "stroke-width": T.stroke.strong, "stroke-dasharray": e.dash ?? "4 3", ...(e.cap ? { "stroke-linecap": e.cap } : {}) })]));
          } else if (e.shape === "arrow") {
            // un itinéraire ou un flux : le trait et sa pointe
            const w = e.width ?? T.stroke.strong, ew = e.swW ?? sw;
            F.bits.push(line(x, y + sw / 2, x + ew - 4 - w, y + sw / 2, { stroke: e.stroke, "stroke-width": w, ...(e.dash ? { "stroke-dasharray": e.dash } : {}) }), `<path d="M${n1(x + ew)} ${n1(y + sw / 2)}L${n1(x + ew - 5 - w)} ${n1(y + sw / 2 - 3 - w / 2)}L${n1(x + ew - 5 - w)} ${n1(y + sw / 2 + 3 + w / 2)}Z" fill="${e.stroke}"/>`);
          } else if (e.shape === "open_arrow") {
            // another kind of movement: a thin stroke and an open head
            const y0 = y + sw / 2, x1 = x + (e.swW ?? sw), r = sw * 0.42;
            F.bits.push(`<path ${attrs({ d: `M${n1(x)} ${n1(y0)}H${n1(x1)}M${n1(x1 - r)} ${n1(y0 - r * 0.8)}L${n1(x1)} ${n1(y0)}L${n1(x1 - r)} ${n1(y0 + r * 0.8)}`, fill: "none", stroke: e.stroke, "stroke-width": T.stroke.strong, ...(e.dash ? { "stroke-dasharray": e.dash } : {}), "stroke-linecap": "round", "stroke-linejoin": "round" })}/>`);
          } else if (e.shape === "line") {
            if (!e.stroke) throw new Error(`legend "${e.label}": a line needs a stroke colour`);
            // une route cernée : le trait du bord, plus large, d'abord
            if (e.casing) F.bits.push(line(x, y + sw / 2, x + sw, y + sw / 2, { stroke: e.casing, "stroke-width": (e.width ?? T.stroke.strong) + T.stroke.strong }));
            F.bits.push(ST.swatch(line(x, y + sw / 2, x + (e.swW ?? sw), y + sw / 2, { stroke: e.stroke, "stroke-width": e.width ?? T.stroke.strong, ...(e.dash ? { "stroke-dasharray": e.dash } : {}), ...(e.cap ? { "stroke-linecap": e.cap } : {}) })));
          } else {
            F.bits.push(ST.swatch(rect(x, y, sw, sw, { fill: e.fill, stroke: e.stroke || (e.fill === C.paper ? I(T.figure.text.secondary) : e.fill), "stroke-width": T.stroke.regular }), true));
          }
      };
      if (card) { common(F, card, legend, swatchAt, ends); return; }
      // une légende structurée (des entrées avec « group ») : des blocs titrés, côte à côte quand ils tiennent, une phrase par signe
      if (legend.some(e => e.group)) {
        const groups = [...new Set(legend.map(e => e.group ?? ""))], cols = Math.max(1, Math.min(groups.length, Math.floor((F.inner + S.block) / 210))), colW = (F.inner - (cols - 1) * S.block) / cols, lead = Math.round(Z.label * L.text);
        for (let g0 = 0; g0 < groups.length; g0 += cols) {
          let rowH = 0;
          groups.slice(g0, g0 + cols).forEach((g, c) => {
            const x0 = F.x + c * (colW + S.block); let y = F.y;
            if (g) { F.bits.push(`<text x="${n1(x0)}" y="${n1(y + Z.small)}" font-size="${Z.small}" font-weight="${W.bold}" letter-spacing="${n1(Z.small * 0.06)}" fill="${I(T.figure.text.secondary)}">${esc(upper(typo(g), locale.lang))}</text>`); y += Z.small + S.inline; }
            for (const e of legend.filter(e => (e.group ?? "") === g)) {
              const ew = e.swW ?? sw, ls = wrapText(T, typo(e.label), colW - ew - gapAfter, Z.label, W.regular);
              swatchAt(e, x0, y);
              ls.forEach((l, k) => F.bits.push(`<text x="${n1(x0 + ew + gapAfter)}" y="${n1(y + sw - 1 + k * lead)}" font-size="${Z.label}" fill="${I(T.figure.text.secondary)}">${esc(l)}</text>`));
              y += Math.max(sw, ls.length * lead) + S.inline / 2;
            }
            rowH = Math.max(rowH, y - F.y);
          });
          F.y += rowH + S.inline;
        }
        if (legendPosition === "top") F.y += S.inline;
        return;
      }
      if (ends) endText(ends.low);
      for (const e of legend) {
        const label = typo(e.label), ew = e.swW ?? sw;   // swW : une case plus large (la flèche d'un flux, à son épaisseur)
        const w = ew + gapAfter + textWidth(T, label, Z.label, W.regular);
        if (lx > F.x && lx + w > F.x + F.inner) { lx = F.x; F.y += lineH; }
        swatchAt(e, lx, F.y);
        // le soulignement de la charte (jaune « stabilo ») sous le libellé d'une entrée d'accent, derrière le texte
        if (e.underline) {
          const u = e.underline, boxH = Z.label * L.text, centre = F.y + sw - 1 - Z.label * 0.35, pad2 = S.inline / 4;
          F.bits.push(rect(lx + ew + gapAfter - pad2, centre - boxH / 2 + u.start * boxH, textWidth(T, label, Z.label, W.regular) + 2 * pad2, (u.end - u.start) * boxH, { fill: u.color }));
        }
        // un libellé qui sortirait de l'image passe à la ligne sous lui-même ; les autres s'écrivent comme avant
        const room = F.inner - ew - gapAfter, ls = w <= (drawings.some(d => d.alone) ? F.inner : F.inner + (F.margin ?? 0) - 1) ? [label] : wrapText(T, label, room, Z.label, W.regular), lead = Math.round(Z.label * L.text);
        ls.forEach((l, k) => F.bits.push(`<text x="${n1(lx + ew + gapAfter)}" y="${n1(F.y + sw - 1 + k * lead)}" font-size="${Z.label}" fill="${I(T.figure.text.secondary)}">${esc(l)}</text>`));
        F.y += (ls.length - 1) * lead;
        lx += w + gapItem;
      }
      if (ends) { lx -= gapItem - gapAfter * 2; endText(ends.high); }
      F.y += lineH + S.inline;
      if (legendPosition === "top") F.y += S.inline;   // un peu d'air entre la légende et le dessin qui la suit
    },
    // the compact line, then the essential notes; the rest is in the fold of the page, never in the image
    line(F, room = F.inner, only = null) {
      const line0 = compactLine(result, locale, { licence, fold: drawings.some(d => d.alone) }).filter(x => has(x.atom) && (!only || x.atom === only)); if (!line0.length) return;
      const label = { bold: true, fill: I(X.mention_label) }, own = x => x.key === "boundaries", runsOf = l => l.flatMap((x, i) => [{ ...label, text: x.label }, { text: `${x.key === "frozen" ? "\u00a0" : " "}${x.text}${i < l.length - 1 ? " \u00b7 " : ""}` }]);
      // the boundaries go under the rest, on a line of their own
      const flows = [line0.filter(x => !own(x)), ...line0.filter(own).map(x => [x])].filter(l => l.length);
      lineBlock(F, flows.flatMap(l => wrapRuns(NT, runsOf(l), room, Z.small, W)).map(l => l.map(r => (r.bold ? { ...r, fill: label.fill } : r))), Z.small, Math.round(Z.small * L.text), I(X.mention_text), W, F.x, noteFamily);
      F.y += S.inline;
    },
    notes(F, room = F.inner) {
      for (const n of notesOf(result, locale).essential) {
        lineBlock(F, wrapText(NT, typo(n), room, Z.small, W.regular).map(t => [{ text: t }]), Z.small, Math.round(Z.small * L.text), I(X.note), W, F.x, noteFamily);
        F.y += S.inline;
      }
    },
    // le lien à gauche (lisible, sans https://), la mention à droite : le logo du service, puis les mots
    link(F, { showLink = true, showBadge = true, corner = false } = {}) {
      const smallLead = Math.round(Z.small * L.text), lg = corner ? T.logoWeb : null, lgW = lg ? Math.min(smallLead * 2 * lg.w / lg.h, F.inner / 4) : 0;
      F.y += S.inline / 2;
      const markH = Math.round(Z.small * 1.25), gap = Math.round(S.inline / 2);
      const badgeText = typo(locale.labels.badge), badgeW = showBadge ? markH + gap + textWidth(T, badgeText, Z.small, W.regular) : 0;
      const linkText = typo(`${locale.labels.full_figure} ${readableAddress(link)}`);
      // côte à côte quand l'adresse tient à côté de la mention ; sinon la mention passe sous le lien, toujours alignée à droite
      const tooWide = ls => ls.some(t => textWidth(T, t, Z.small, W.regular) > (F.inner - badgeW - S.block) + 1e-6);
      const beside = showBadge && showLink && !tooWide(wrapText(T, linkText, F.inner - badgeW - S.block, Z.small, W.regular));
      const room = showBadge && showLink && beside ? F.inner - badgeW - S.block : F.inner - (lg ? lgW + S.inline : 0);
      const lines = showLink ? breakAddress(T, wrapText(T, linkText, room, Z.small, W.regular), room, Z.small, W.regular) : [];
      const linkH = lines.length ? Z.small + (lines.length - 1) * smallLead : 0;
      const stacked = showBadge && showLink && !beside;
      const rowH = stacked ? linkH + S.inline / 2 + markH : Math.max(markH, linkH);
      if (showLink) F.bits.push(lines.map((t, i) => `<text x="${n1(F.x)}" y="${n1(F.y + Z.small + i * smallLead)}" font-size="${Z.small}" fill="${I(X.credit)}" data-fit="${n1(room)}">${esc(t)}</text>`).join(""));
      if (showBadge) {
        const bx = F.x + F.inner - badgeW, by = stacked ? F.y + rowH - markH : F.y + (rowH - markH) / 2;
        F.bits.push(`<g data-badge="figdot"><svg x="${n1(bx)}" y="${n1(by)}" width="${markH}" height="${markH}" viewBox="0 0 100 100">${markSvg(C.ink, C.paper)}</svg>`
          + `<text x="${n1(F.x + F.inner)}" y="${n1(by + markH / 2 + Z.small * 0.35)}" font-size="${Z.small}" fill="${I(X.credit)}" text-anchor="end">${esc(badgeText)}</text></g>`);
      }
      // sans la mention, le logo de la charte prend le coin
      if (lg) { const lgH = lgW * lg.h / lg.w, top = F.y + rowH - lgH; F.bits.push(`<g data-fd="logo">${lg.svg(F.x + F.inner - lgW, top, lgW)}</g>`); }
      F.y += rowH;
    },
  };
  return B;
}
// a drawing on its own, as a page of the service shows it: dressed as in the framed figure, its patterns and the grain of the paper inside it; the
// drawing itself for a charter that does not render
export function styledDrawing(T, meta, drawing, seed) {
  const ST = drawingStyler(T, meta, [drawing], seed);
  if (ST.plain) return drawing.svg;
  const body = ST.drawing(drawing.svg), head = /^<svg\b[^>]*>/.exec(body)?.[0] ?? "", size = k => Number(new RegExp(`\\s${k}="([\\d.]+)"`).exec(head)?.[1] ?? 0);
  const grain = size("width") && size("height") ? ST.grain(size("width"), size("height")) : "";   // before the patterns are written out: the grain is one of them
  return head ? head + ST.defs() + grain + body.slice(head.length) : body;
}
// the common legend on its own, as a page shows it with its drawing: { svg, height, entries }, or null for a figure that has none; `keyed`: what wraps
// each entry that a reader can point at
export function legendAlone({ meta, result, drawing, theme: T, locale, legendPosition, seed, target }) {
  if (!drawing.legendCard || drawing.legendCard.hide) return null;
  const B = blocksOf({ meta, result, drawings: [drawing], theme: T, locale, legendPosition, seed }), F = { x: 0, y: 0, inner: drawing.width, bits: [] }, entries = legendOf([drawing]).map(e => ({ ...e, label: locale.typo(e.label) }));
  F.keyed = (i, words, r, draw) => { if (i == null) return draw(); F.bits.push(`<g class="fd-lk" data-lk="${i}" tabindex="0" role="img" aria-label="${esc(words)}">`); draw(); F.bits.push(rect(r.x - 1, r.y - 1, r.w + 2, r.h + 2, { class: "fd-lh", fill: "none" }), "</g>"); };
  B.legend(F); if (!F.bits.length) return null;
  return { entries, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${n1(drawing.width)}" height="${n1(F.y)}" viewBox="0 0 ${n1(drawing.width)} ${n1(F.y)}" font-family="${esc(familyFor(T, target))}">${B.style.plain ? "" : B.style.defs()}${F.bits.join("")}</svg>` };
}
// how a charter renders the areas and strokes of drawings (style.render): the colours told apart are those of the drawings and of their legend
export const drawingStyler = (T, meta, drawings, seed = meta.slug ?? meta.title ?? "") => (styler ?? (() => PLAIN_HAND))(T, {   // (a page loads the rendering styles only with a design system that has one)
   seed, alone: drawings.some(d => d.alone), colours: () => areaColours([...drawings.map(d => d.svg), ...legendOf(drawings).filter(e => e.shape === "box" && e.fill).map(e => `<rect fill="${e.fill}"/>`)]) });   // worked out only for a charter that renders
export const legendOf = drawings => drawings.flatMap(d => d.legend || []).map(e => (Array.isArray(e) ? { label: e[0], fill: e[1], stroke: e[2], shape: "box" } : { shape: "box", ...e }));
// what a screen reader says of an image: its title and its sentence, then the line of the rule
// ce que la figure déclare en plus de sa forme (les mots du titre liés à une série, les annotations, les repères), en phrases : `said`
// le titre puis la phrase ; un titre qui finit déjà par une ponctuation ne reçoit pas de point
const joinTitle = (title, text) => `${title}${/[.?!…:]$/.test(title.trim()) ? "" : "."} ${text}`;
export const ariaOf = ({ meta, result, locale = EN, said = [] }) => ({ label: joinTitle(locale.typo(meta.title), locale.typo(result.subtitle.text)), desc: `${locale.typo(result.subtitle.text)} ${ruleLine(result, locale)}${said.length ? ` ${said.join(" ")}` : ""}` });

// ---------- the logo of the design system, in a flow: the words beside it make room for it ----------
// two lines of small text high, a quarter of the width at most
const logoHigh = T => Math.round(T.type.size.small * T.type.line_height.text) * 2, wideOf = (F, lg, h) => Math.min(h * lg.w / lg.h, F.inner / 4), put = (F, lg, x, y, w) => F.bits.push(`<g data-fd="logo">${lg.svg(x, y, w)}</g>`);
// a row of its own (no title to stand beside)
function logoRow(F, T, lg, left) { const h = logoHigh(T), w = wideOf(F, lg, h); put(F, lg, left ? F.x : F.x + F.inner - w, F.y, w); F.y += w * lg.h / lg.w + h / 2; }
// at the top, in the band of the title: as tall as the line above the title and the title together, within limits; the words are written once to know their height
export function logoAtTop(F, { T, lg, left, after, title }) {
  const least = logoHigh(T), gap = T.space.inline * 1.5, words = (w, y, bits) => { const G = { ...F, x: F.x + (left ? w + gap : 0), y, inner: F.inner - w - gap, bits }; title(G); return G.y - y - after; };
  const w = wideOf(F, lg, Math.max(least, Math.min(words(wideOf(F, lg, least * 2), F.y, []), least * 2))), h = w * lg.h / lg.w, tall = words(w, F.y, []), band = Math.max(tall, h);
  words(w, F.y + (band - tall) / 2, F.bits); put(F, lg, left ? F.x : F.x + F.inner - w, F.y + (band - h) / 2, w); F.y += band + after;
}
// at the foot, beside the sources and the notes, whose last line it ends with
export function logoAtFoot(F, { T, lg, left, words }) {
  const S = T.space, w = wideOf(F, lg, logoHigh(T)), gap = left ? S.inline * 1.5 : S.inline, room = F.inner - w - gap, foot = F.y, G = { ...F, x: F.x + (left ? w + gap : 0) }; words(G, room); F.y = G.y;
  if (F.y > foot) { const h = w * lg.h / lg.w, y = Math.max(foot, F.y - S.inline - h); put(F, lg, left ? F.x : F.x + F.inner - w, y, w); F.y = Math.max(F.y, y + h + S.inline); }
}

// show: a Set of MODULES, or null for the four frame modules (and the link and the mention when `link` is given).
// link: the address of the full figure, for the readable link and the mention.
export function composeExport({ meta, result, drawings, theme, width, target = "internal", locale = EN, show = null, link = null, legendPosition = "bottom", eyebrow = null, marks = null, keys = null, said = [] }) {
  const atoms = show && atomsOf(show), has = a => !atoms || atoms.has(a);
  if (show && PAGE_ONLY.some(m => show.has(m)) && !link) throw new Error("le lien et la mention demandent l'adresse de la figure complète : donnez-la (--site)");
  const showLink = !!link && has("link"), showBadge = !!link && has("badge"), T = theme, S = T.space, C = T.color, pad = S.pad, inner = width - pad * 2;
  const B = blocksOf({ meta, result, drawings, theme, locale, link, legendPosition, eyebrow, marks, keys, has }), F = { x: pad, y: pad, inner, margin: pad, bits: [] };
  // the design system's logo: where the figure says, else where the design system says (forFigure, theme.mjs)
  const place = !T.logoWeb || darkPaper(T) ? "none" : T.logoPosition ?? "bottom-right", lg = T.logoWeb, top = place === "top-right" || place === "top-left";
  if (top && has("title")) logoAtTop(F, { T, lg, left: place === "top-left", after: has("sentence") ? S.inline : S.block, title: B.title });
  else { if (top) logoRow(F, T, lg, place === "top-left"); if (has("title")) B.title(F); }
  if (has("sentence")) B.sentence(F);
  // la légende au-dessus du dessin quand la figure ou sa collection le déclarent (legendPosition « top »), sinon au-dessous
  if (legendPosition !== "top") B.drawings(F);
  if (has("legend")) { const y = F.y; B.legend(F); if (F.y > y) drawings[0].legendAt = [pad, y, inner, F.y - y]; }   // where a click opens its settings, in the editor
  if (legendPosition === "top") B.drawings(F);
  const home = place === "bottom-right", corner = home && showLink && !showBadge, words = (G, w) => { B.line(G, w); if (has("notes")) B.notes(G, w); };
  if ((home && !corner) || place === "bottom-left") logoAtFoot(F, { T, lg, left: !home, words }); else words(F, inner);
  if (showLink || showBadge) B.link(F, { showLink, showBadge, corner });
  F.y += S.block;
  const ruleStyle = ruleStyleOf(T, meta);
  if (ruleStyle !== "none") F.bits.push(rect(pad, F.y, inner, T.frame.rule_height, { fill: ruleInk(T) }));
  if (ruleStyle === "double") { F.y += T.frame.rule_height + 2; F.bits.push(rect(pad, F.y, inner, T.frame.rule_height, { fill: ruleInk(T) })); }
  const height = Math.ceil(F.y + T.frame.rule_height + pad), aria = ariaOf({ meta, result, locale, said });
  const grain = B.style.grain(width, height), frame = B.style.ornament(width, height, pad);   // before the patterns are written out: the grain is one of them
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n1(width)}" height="${height}" `
    + `viewBox="0 0 ${n1(width)} ${height}" font-family="${esc(familyFor(T, target))}" data-target="${esc(target)}" `
    // un dessin qui expose sa structure (le tableau de texte : role="table") ne doit pas être rendu muet par role="img"
    + `role="${drawings.some(d => d.structure) ? "group" : "img"}" aria-label="${esc(aria.label)}">`
    + `<title>${esc(locale.typo(meta.title))}</title><desc>${esc(aria.desc)}</desc>`
    + B.style.defs()   // empty unless the charter renders with patterns
    + rect(0, 0, width, height, { fill: C.paper })
    + grain + F.bits.join("") + frame + `</svg>`;
}

// a zone's hatching or dots in a square of the legend, in the colour of its outline; the lines run as on the map ("/", "\\", "-" or "|")
export function zoneMarks(x, y, s, e, K) {
  if (e.pattern && e.pattern !== ".") {
    const mark = (x1, y1, x2, y2) => `<line x1="${n1(x + x1)}" y1="${n1(y + y1)}" x2="${n1(x + x2)}" y2="${n1(y + y2)}" stroke="${(e.ruled ?? e.stroke)}" stroke-width="${K.hairline}"/>`;
    if (e.pattern === "-" || e.pattern === "|") return [0.25, 0.5, 0.75].map(k => (e.pattern === "-" ? mark(0, k * s, s, k * s) : mark(k * s, 0, k * s, s))).join("");
    const over = e.pattern === "\\" ? v => s - v : v => v;
    return [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75].map(k => { const a = k * s; return mark(over(Math.max(0, a - s)), Math.min(s, a), over(Math.min(s, a)), Math.max(0, a - s)); }).join("");
  }
  if (e.pattern === ".") return [0.25, 0.75].flatMap(i => [0.25, 0.75].map(j => `<circle cx="${n1(x + i * s)}" cy="${n1(y + j * s)}" r="${K.regular}" fill="${(e.ruled ?? e.stroke)}"/>`)).join("");
  return "";
}
