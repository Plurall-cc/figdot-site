// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// From a computed result to a framed SVG, the pure steps: what
// compute must return, the sources, the locale's typography, the declarative
// forms, the frame. No file system: the engine runs them in Node (collection.mjs,
// buildFigure), the Grist widget in a browser. One code path, so the preview in
// the widget is the SVG the build writes.
import { VALUE_COLOUR_FORMS, EMPHASIS_FORMS, TINTED_FORMS, OWN_COLOUR, byClass, checkRole, roleColor } from "./emphasis.mjs";
import { contrast } from "./color.mjs";
import { confusable } from "./cvd.mjs";
import { BASE } from "./shapes/registry.mjs";
import { schemaErrors } from "./profile-check.mjs";
import { composeExport } from "./frame.mjs";
import { decorate, reachOf, ACCENT_SERIES_MAX, ACCENT_LINE_FORMS } from "./annotate.mjs";
import { workOut } from "./worked.mjs";
import { kindsWith } from "./layers.mjs";
import { EN } from "./locale.mjs";
export { composeExport };

// The four-module contract: a figure.json says its format; an older one is
// refused with the command that migrates it (engine/lib/migrate.mjs).
export const FIGURE_FORMAT = "figdot.figure/2";
export const MIGRATE_HINT = dir => `lancez « node <moteur>/cli.mjs migrate --collection ${dir ?? "<collection>"} » (contrat à quatre modules)`;

// The declarative forms: a registry of shapes (shapes/registry.mjs). BASE knows
// bars and matrix, and runs in a browser; the engine in Node draws with the whole catalog.
export const SPEC_FORMS = BASE;

// A required key is refused when it is missing OR blank: null, an
// empty string, a string of spaces, an empty list. "Never a blank" (contract §4).
export const blank = v => v == null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length);

// What compute must return (contract §4): the four modules around the
// drawing. Missing or blank is an error. A key of the contract before the four modules
// (sentence, rule_label, exportNotes) is refused with the command that migrates.
const OLD_RESULT_KEYS = { sentence: "subtitle", rule_label: "option_label", exportNotes: "notes" };
function checkResult(name, r, meta) {
  const bad = k => { throw new Error(`${name}: result has no ${k} (missing or blank)`); };
  if (!r || typeof r !== "object") bad("result");
  const old = Object.keys(OLD_RESULT_KEYS).filter(k => k in r);
  if (old.length) throw new Error(`${name} : le résultat de compute porte ${old.map(k => `« ${k} »`).join(", ")}, clés d'avant le contrat à quatre modules (${old.map(k => `${k} -> ${OLD_RESULT_KEYS[k]}`).join(", ")}) ; ${MIGRATE_HINT()}`);
  if (blank(r.subtitle?.html)) bad("subtitle.html");
  if (blank(r.subtitle?.text)) bad("subtitle.text");
  if (blank(r.perimeter)) bad("perimeter");
  if (r.encoded == null) bad("encoded");
  if (r.sources == null && meta.sources == null && blank(r.dating)) bad("dating");
  for (const k of ["unit", "option_label", "source_words", "source_link", "source_no_link", "source_licence"]) if (k in r && r[k] != null && blank(r[k])) bad(k);
}

// A link to the origin of a source: an absolute http(s) address. Never made up.
const LINK = /^https?:\/\/\S+$/;
const checkLink = (name, where, l, noLink) => {
  if (l != null && !LINK.test(String(l))) throw new Error(`${name}: ${where}: link "${l}" is not an http(s) address`);
  // « no_link » dit pourquoi la source n'a pas d'adresse publique ; il exclut un lien
  if (noLink != null && blank(noLink)) throw new Error(`${name}: ${where}: no_link is blank (give the reason there is no public address, or drop it)`);
  if (noLink != null && !blank(l)) throw new Error(`${name}: ${where}: give either a link or no_link, not both`);
};
// la licence d'une source, telle que relevée dans la provenance de la collection. Facultative
// (une source sans licence relevée l'affiche comme « non relevée ») ; jamais vide quand elle est donnée.
const checkLicence = (name, where, lic) => {
  if (lic != null && (typeof lic !== "string" || blank(lic))) throw new Error(`${name}: ${where}: licence must be the words of the licence as recorded in the provenance (a non-empty string), or be left out`);
};

// Either one source in words with one date sentence, or a list of sources, each
// with its own date. Not both: a single date over several sources
// would again be a date that is wrong for some of them.
// A source may name the files of the collection it stands for (`files`, paths
// relative to the collection): each must exist. They are never printed.
function checkSources(name, r, checkFile) {
  if (r.sources != null) {
    if (!Array.isArray(r.sources) || !r.sources.length) throw new Error(`${name}: sources must be a non-empty list`);
    for (const [i, s] of r.sources.entries()) {
      if (blank(s?.words)) throw new Error(`${name}: source ${i + 1} has no words`);
      if (s.short != null && (typeof s.short !== "string" || blank(s.short))) throw new Error(`${name}: source ${i + 1}: short is the issuer's name in the compact line, a non-empty string`);
      if (s.files != null) {
        if (!Array.isArray(s.files) || s.files.some(blank)) throw new Error(`${name}: source ${i + 1}: files must be a list of paths`);
        for (const f of s.files) if (checkFile && !checkFile(f)) throw new Error(`${name}: source ${i + 1} names ${f}, which does not exist in the collection`);
      }
      if (s.as_of != null && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(s.as_of))) throw new Error(`${name}: source ${i + 1}: as_of "${s.as_of}" is not YYYY, YYYY-MM or YYYY-MM-DD`);
      // le jour où ses données ont été figées (téléchargées, lues, exportées), à l'heure près si on la sait
      if (s.frozen != null && !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/.test(String(s.frozen))) throw new Error(`${name}: source ${i + 1}: frozen "${s.frozen}" is not YYYY-MM-DD (or an ISO 8601 date and time)`);
      // des sources sœurs (un jeu de données en plusieurs fichiers, une adresse chacun) : `links`, au moins deux
      // adresses, à la place de `link` ; la source s'écrit une fois dans l'image, avec le nombre de fichiers
      if (s.links != null) {
        if (!Array.isArray(s.links) || s.links.length < 2) throw new Error(`${name}: source ${i + 1}: links must be a list of at least two addresses (for one address, give link)`);
        if (!blank(s.link)) throw new Error(`${name}: source ${i + 1}: give either link or links, not both`);
        if (!blank(s.no_link)) throw new Error(`${name}: source ${i + 1}: give either links or no_link, not both`);
        for (const l of s.links) checkLink(name, `source ${i + 1}`, l, null);
      }
      else if (s.page_links != null) {
        // les adresses publiques d'une source, sur la page de la figure seulement (jamais dans l'image, la notice, les téléchargements)
        if (!Array.isArray(s.page_links) || !s.page_links.length) throw new Error(`${name}: source ${i + 1}: page_links must be a non-empty list of addresses`);
        if (!blank(s.link) || !blank(s.no_link)) throw new Error(`${name}: source ${i + 1}: give either page_links or link or no_link, not several`);
        for (const l of s.page_links) checkLink(name, `source ${i + 1}`, l, null);
        if (s.page_links_note != null && blank(s.page_links_note)) throw new Error(`${name}: source ${i + 1}: page_links_note is blank`);
      }
      else checkLink(name, `source ${i + 1}`, s.link, s.no_link);
      checkLicence(name, `source ${i + 1}`, s.licence);
    }
    if (!blank(r.dating)) throw new Error(`${name}: give either sources (each with its date) or dating, not both`);
  } else if (blank(r.source_words)) throw new Error(`${name}: no source_words and no sources`);
  else { checkLink(name, "source", r.source_link, r.source_no_link); checkLicence(name, "source", r.source_licence); }
}

// The sources of a result that have neither a link to their origin nor a stated
// reason for having none: refused for a published figure, a warning for a draft.
// [{ n, words }], n from 1.
export function sourcesWithoutLink(r) {
  const list = r.sources ? r.sources.map(s => ({ words: s.words, link: s.links?.length ? s.links[0] : s.page_links?.length ? s.page_links[0] : s.link, no_link: s.no_link })) : [{ words: r.source_words, link: r.source_link, no_link: r.source_no_link }];
  return list.map((s, i) => ({ n: i + 1, words: s.words, link: s.link, no_link: s.no_link })).filter(s => blank(s.link) && blank(s.no_link)).map(({ n, words }) => ({ n, words }));
}
export function linkMessage(title, missing, total) {
  const which = missing.map(s => `${total > 1 ? `la source n° ${s.n} ` : "la source "}(« ${s.words} »)`).join(", ");
  return `« ${title} » : ${which} ${missing.length > 1 ? "n'ont" : "n'a"} pas de lien vers ${missing.length > 1 ? "leur" : "son"} origine ; une figure publiée cite chaque source avec un lien, ou dit pourquoi elle n'en a pas. Donnez-lui « link » ou « no_link » (le motif : document non public, entretien, ouvrage imprimé…), ou repassez la figure en brouillon`;
}

// ce qu'une figure dit elle-même l'empêcher d'être publiée (result.blockers, rendu par compute : une question à
// fournir, des nombres de la phrase non vérifiés contre la table). Une figure publiée est refusée ; un brouillon est
// construit, avec un avertissement.
export const blockersOf = r => (Array.isArray(r.blockers) ? r.blockers.filter(b => !blank(b)) : []);
export const blockersMessage = (title, blockers) => `« ${title} » : ${blockers.join(" ; ")} ; une figure publiée n'en porte aucun : repassez la figure en brouillon, ou faites porter ce qui manque par l'export`;

// What FigDot writes while nobody has said better, and which tells a reader nothing: how many rows the table had, that no address was given. The
// author is asked for them; the figure, its page and its files leave them out.
export const ROWS_ONLY = /^(the )?[\d,.\s]+ rows?( of the (Grist )?table( \S+)?)?$|^(les )?[\d,.\s]+ lignes?( (du tableau|de la table)( \S+)?)?$/i;
const unsaid = r => { if (typeof r.perimeter === "string" && ROWS_ONLY.test(r.perimeter.trim())) r.perimeter = null; const none = s => /^no address given$/i.test(String(s ?? "").trim()); if (none(r.source_no_link)) r.source_no_link = null; if (r.sources?.some(s => none(s.no_link))) r.sources = r.sources.map(s => (none(s.no_link) ? { ...s, no_link: null } : s)); };
// The locale's typography on every text the result carries. English
// leaves them untouched.
function polish(r, locale) {
  const t = locale.typo; unsaid(r);
  r.subtitle = { html: t(r.subtitle.html), text: t(r.subtitle.text) };
  for (const k of ["perimeter", "unit", "option_label", "source_words", "source_no_link", "source_licence", "dating"]) if (r[k] != null) r[k] = t(r[k]);
  if (r.notes) r.notes = r.notes.map(t);
  if (r.sources) r.sources = r.sources.map(s => ({ ...s, words: t(s.words), ...(s.no_link != null ? { no_link: t(s.no_link) } : {}), ...(s.page_links_note != null ? { page_links_note: t(s.page_links_note) } : {}), ...(s.licence != null ? { licence: t(s.licence) } : {}) }));
}

// A spec may name a collection palette entry as "collection:<palette>.<key>".
function resolveSpecPalettes(spec, palettes) {
  const pal = palettes || {};
  const walk = v => {
    if (typeof v === "string" && v.startsWith("collection:")) {
      const [p, k] = v.slice(11).split(".");
      const ref = pal[p]?.[k];
      if (!ref) throw new Error(`no collection palette entry ${v}`);
      return ref;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([a, b]) => [a, walk(b)]));
    return v;
  };
  return walk(spec);
}


// compute's result, checked and completed as the frame needs it (contract §4).
export function prepareResult(name, meta, raw, locale, { checkFile } = {}) {
  const result = { ...raw };
  checkResult(name, result, meta);
  result.source_words = result.source_words || meta.source_words;
  result.source_link = result.source_link ?? meta.source_link;
  result.source_no_link = result.source_no_link ?? meta.source_no_link;
  result.source_licence = result.source_licence ?? meta.source_licence;
  result.unit = result.unit ?? meta.unit;
  result.sources = result.sources ?? meta.sources;
  checkSources(name, result, checkFile);
  polish(result, locale);
  markEssential(name, meta, result, locale);
  return result;
}

// What a reader must see without opening the fold of the page: figure.json, `essential`, a list of « perimeter » and of paths in `texts`
// (« note_secret », « notes.0 »), each a note of the figure. A note is known by its template, its numbers apart; a path that leads to no text
// is an error, a note that an option does not print is not. compute may also name them itself (result.essential, the notes as it writes them).
const bare = x => String(x).replace(/[\s\u00a0\u202f]+/g, " ").replace(/\u2019/g, "'").trim();
// un texte suit-il un gabarit : ses morceaux, dans l'ordre, les nombres entre eux ; le premier au début
const follows = (x, [head, ...rest]) => {
  if (!x.startsWith(head)) return false;
  let at = head.length;
  for (const p of rest) { const i = x.indexOf(p, at); if (i < 0) return false; at = i + p.length; }
  return true;
};
function markEssential(name, meta, r, locale) {
  const list = meta.essential ?? [], must = new Set((r.essential ?? []).map(x => bare(locale.typo(x))));
  if (!Array.isArray(list) || list.some(x => typeof x !== "string" || blank(x))) throw new Error(`${name}/figure.json : essential est une liste de « perimeter » et de chemins de texts (« note_secret », « notes.0 »)`);
  const tests = list.filter(x => x !== "perimeter").map(path => {
    const t = path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), meta.texts);
    if (typeof t !== "string" || blank(t)) throw new Error(`${name}/figure.json : essential « ${path} » ne mène à aucun texte de la figure (texts.${path})`);
    return bare(locale.typo(t)).split(/\{[^}]*\}/);
  });
  r.essential = (r.notes || []).filter(x => must.has(bare(x)) || tests.some(parts => follows(bare(x), parts)));
  r.essential_perimeter = list.includes("perimeter") || r.essential_perimeter === true;
}

// A declarative form (contract §5), from a registry of shapes: its spec checked against
// the shape's schema, its collection palettes resolved, its smallest width enforced.
// la précision d'affichage d'une mesure, déclarée une fois par la figure (figure.json : "precision":
// { "<mesure>": décimales }). Un spec qui nomme sa mesure (`"measure": "<mesure>"`) en reçoit `decimals` ; il ne
// peut pas aussi dire autre chose. Sans `measure`, le spec est rendu tel quel (même objet : rien ne change).
export function applyPrecision(name, spec, meta) {
  if (!spec || spec.measure == null) return spec;
  const { measure, ...rest } = spec, p = meta?.precision?.[measure];
  if (!Number.isInteger(p)) throw new Error(`${name} : le spec nomme la mesure « ${measure} », que figure.json ne déclare pas (precision.${measure})`);
  if (rest.decimals != null && rest.decimals !== p) throw new Error(`${name} : le spec dit decimals ${rest.decimals} et la mesure « ${measure} » ${p} : une seule précision par mesure`);
  return { ...rest, decimals: p };
}

// Ce qu'une figure déclare en plus de sa forme (annotations, repères, extrémités d'une échelle ordonnée) n'est pas lu par la forme : il est
// retiré du spec, puis posé sur le dessin qu'elle rend (annotate.mjs). Sans ces clés, le dessin est celui de la forme, à l'octet.
export const DECLARED_KEYS = ["annotations", "marks", "scale_ends", "emphasize", "circles", "rules"];
const REMARKS = ["timeseries", "map", "symbol_map", "dot_map", "flow_map", "box", "violin", "histogram", "density", "ridgeline", "cumulative", "mosaic"];   // the shapes whose notes are remarks or a method: said to the author, who may write them
export function drawSpec(name, encoded0, spec0, T, { width, target, locale, palettes, shapes = BASE }) {
  const { annotations, marks, scale_ends, emphasize, circles, rules = 0, ...spec } = spec0, row_kinds = encoded0?.row_kinds, encoded = row_kinds ? { ...encoded0 } : encoded0; if (row_kinds) delete encoded.row_kinds;
  const shape = shapes[spec.kind];
  if (!shape) throw new Error(`${name}: unknown spec form ${spec.kind} (forms: ${Object.keys(shapes).join(", ")})`);
  const bad = schemaErrors(shape.schema, spec);
  if (bad.length) throw new Error(`${name} : le spec de la forme « ${shape.name} » ne convient pas : ${bad.join(" ; ")}`);
  if (width < shape.minWidth) throw new Error(`${name} : la forme « ${shape.name} » demande ${shape.minWidth} px au moins, il y en a ${Math.round(width)}`);
  const sp = resolveSpecPalettes(spec, palettes);
  // la mise en valeur déclarée (emphasis.mjs) : la forme la porte, ou la refuse
  if (emphasize != null && !EMPHASIS_FORMS.includes(spec.kind) && !(TINTED_FORMS.includes(spec.kind) && !emphasize.highlight && !emphasize.points)) throw new Error(`${name}: highlight, colors and points are drawn by ${EMPHASIS_FORMS.join(", ")}; the ${spec.kind} shape does not take them yet`);
  if ((emphasize?.colors?.length || emphasize?.by) && VALUE_COLOUR_FORMS.includes(spec.kind)) throw new Error(`${name}: in a ${spec.kind}, colour carries the values: a colour of its own would change what an element says; put it forward with highlight, which draws its outline and its name`);
  if (emphasize != null && (["locator_map", "flow_map"].includes(spec.kind) || (spec.kind === "symbol_map" && (spec.background || encoded?.places)))) throw new Error(`${name}: a locator map puts a place forward by its pictogram and its callout, not with highlight, colors or points`);
  if (emphasize?.points && !kindsWith("points").includes(spec.kind)) throw new Error(`${name}: points are drawn larger or ringed where each row is a point (${kindsWith("points").join(", ")}); in a ${spec.kind}, put the element forward with highlight`);
  for (const c of [...(emphasize?.colors ?? []), ...(emphasize?.by ?? [])]) checkRole(T, c.role, `${name}: colors`);
  const typo = (locale ?? EN).typo, classed = emphasize?.by ? byClass(emphasize, row_kinds ?? [], T, typo) : null, E = classed?.E ?? emphasize ?? undefined;
  // a moving average or a trend drawn over a series: the series steps back, so that both are read
  const worked = marks?.some(m => m.type === "average"), soft = worked && marks.some(m => m.of === "trend" || m.over) ? { soft: true } : {};
  let d = shape.draw(encoded, sp, T, { width, target, locale, emphasize: E, rules, ...soft }); const reach = reachOf(d, marks); if (reach) { soft.reach = reach; d = shape.draw(encoded, sp, T, { width, target, locale, emphasize: E, rules, ...soft }); }
  // under a new figure stand its sources and the words of its author: what the drawing remarks by itself is said to the author, who may keep it
  if (encoded?.alone === true && REMARKS.includes(spec.kind) && d.notes?.length) d = { ...d, notes: [], essential: [], asides: [...(d.asides ?? []), ...d.notes] };
  // colours that alone tell marks apart, and that a vision confuses: the shape draws again with its recourse (direct labels), or says it has none
  // the colours the author gave stay as they are, whatever eye reads them: what is too close, or too pale on the paper, is said to the author
  const own = [...new Set((E?.colors ?? []).map(c => c.role).filter(c => OWN_COLOUR.test(c)).map(c => c.toLowerCase()))];
  if (classed && !d.classes_said) d = { ...d, legend: [...(d.legend ?? []), ...classed.legend] };
  const near = own.length ? confusable([...new Set((E.colors ?? []).map(c => roleColor(T, c.role)))]).filter(p => own.includes(p.a) || own.includes(p.b)) : [], pale = own.filter(c => contrast(c, T.color.paper) < 3);
  if (near.length || pale.length) d = { ...d, readability: [...(d.readability || []), ...(near.length ? [{ rule: "own_near", pairs: near.map(({ a, b }) => ({ a, b })) }] : []), ...(pale.length ? [{ rule: "own_pale", colours: pale }] : [])] };
  const pairs = confusable(d.colours).filter(p => !(own.includes(p.a) || own.includes(p.b)) || shape.direct);
  if (pairs.length) d = shape.direct ? { ...shape.draw(encoded, sp, T, { width, target, locale, rules, direct: true, emphasize: E, ...soft }), cvd: { pairs, fallback: "direct labels" } } : { ...d, cvd: { pairs, fallback: null } };
  // readability: on a chart of lines, two series at most stand forward; more is said to the editor (the figure is drawn as declared)
  const lit = E?.highlight?.select?.rows?.length ?? 0;
  if (ACCENT_LINE_FORMS.includes(spec.kind) && lit > ACCENT_SERIES_MAX) d = { ...d, readability: [...(d.readability || []), { rule: "accent", n: lit, max: ACCENT_SERIES_MAX }] };
  if (annotations == null && marks == null && scale_ends == null && circles == null) return d;
  let shown = marks; if (worked) [shown, d] = workOut(d, encoded, spec, marks, { locale: locale ?? EN, name });
  return decorate(d, { annotations, marks: shown, scaleEnds: scale_ends, circles }, T, { locale: locale ?? EN, name, editor: target === "internal", alone: encoded?.alone === true, rules });
}
