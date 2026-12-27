// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// La mise en valeur que l'auteur déclare sur le dessin, en plus de sa forme, toujours ancrée aux données, jamais aux pixels :
// - `highlight` : { select, others, label, others_label } : ce que `select` désigne garde sa couleur, le reste s'estompe à l'un de trois paliers
//   (15, 25 ou 40 % : la part de la couleur gardée sur le papier) ; la légende dit les deux états ;
// - `colors` : [{ select, role }] : une couleur de la charte, par son rôle (highlight, accent, muted…) ou son rang dans la palette
//   (« palette.3 »), jamais une valeur ; une couleur qui ne se voit pas assez sur le papier (3:1 pour une marque) est refusée, avec la plus
//   proche de la palette qui passe ;
// - `points` : { rows, style } : au plus douze points désignés, plus gros (larger) ou cernés (ring).
// `select` désigne des lignes : { rows: [libellés] }, { class: <la classe de la légende> }, { range: { axis, from, to } } ou
// { side_of: "above" | "below" } (le côté de la droite de repère). La forme dit ce qu'est chaque élément (son libellé, ses valeurs, sa classe,
// son côté) ; ici, rien ne se dessine : on décide seulement de ce que chaque élément devient.
import { contrast, mix } from "./color.mjs";
import { kindsWith, OFFERS } from "./layers.mjs";

export const OTHERS = [15, 25, 40];
export const POINTS_MAX = 12;
export const EMPHASIS_KEYS = ["highlight", "colors", "points"];
export const EMPHASIS_FORMS = kindsWith("emphasize");
// the shapes that take a colour for an element, and draw what is put forward in their own way
export const TINTED_FORMS = kindsWith("colors").filter(k => !EMPHASIS_FORMS.includes(k));
// les formes où la couleur porte une valeur : une couleur déclarée y ferait mentir la figure ; la mise en valeur y est un contour et un nom
export const VALUE_COLOUR_FORMS = Object.keys(OFFERS).filter(f => OFFERS[f].value);

// la couleur d'un rôle de la charte : un rôle des données (data.<rôle>), ou un rang de la palette catégorielle (palette.<n>, à partir de 1)
// a colour that belongs to the thing it names, and not to the design system: a party, a line of a metro. The author gives it as « #RRGGBB »; it is
// drawn as given, and what an eye could not tell apart is said to them, never replaced
export const OWN_COLOUR = /^#[0-9a-f]{6}$/i;
export function roleColor(T, role) {
  if (OWN_COLOUR.test(role)) return role;
  const m = /^palette\.(\d+)$/.exec(role);
  const c = m ? T.data.categorical?.[Number(m[1]) - 1] : typeof T.data[role] === "string" ? T.data[role] : null;
  return typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c : null;
}
// les couleurs que l'auteur peut choisir : celles de la palette, puis les rôles qui ont une couleur
export function roleChoices(T) {
  const pal = (T.data.categorical ?? []).map((c, i) => [`palette.${i + 1}`, c]);
  const roles = ["highlight", "accent", "muted"].map(r => [r, roleColor(T, r)]).filter(([, c]) => c);
  return [...roles, ...pal];
}
// une couleur sur le papier de la charte : son contraste, et, sous 3:1, la plus proche (en contraste) de celles qui passent
export function checkRole(T, role, where = "colors") {
  const c = roleColor(T, role);
  if (!c) throw new Error(`${where} : « ${role} » is not a colour role of the design system (${roleChoices(T).map(([r]) => r).join(", ")}): a colour is given by its role, never by its value`);
  const k = contrast(c, T.color.paper);
  if (k < 3 && !OWN_COLOUR.test(role)) {
    const ok = roleChoices(T).filter(([, x]) => contrast(x, T.color.paper) >= 3).sort((a, b) => Math.abs(contrast(a[1], c) - 1) - Math.abs(contrast(b[1], c) - 1))[0];
    throw new Error(`${where} : « ${role} » shows at ${k.toFixed(1)}:1 on the paper, under the 3:1 a mark needs${ok ? `; the nearest that passes is « ${ok[0]} » (${contrast(ok[1], T.color.paper).toFixed(1)}:1)` : ""}`);
  }
  return { color: c, contrast: k };
}

// ce qu'un élément est : { label, values: { x, y } , cls, side }
// `typo` : la typographie de la langue, que la forme applique à ses libellés ; les libellés désignés la reçoivent aussi
export function selects(sel, it, typo = x => x) {
  if (!sel) return false;
  if (sel.rows) return sel.rows.some(r => typo(r) === it.label);
  if (sel.class != null) return it.cls != null ? it.cls === sel.class : typo(sel.class) === it.label;   // where the classes are the columns (a mosaic, parts), a class goes by its name
  if (sel.range) { const v = it.values?.[sel.range.axis]; return v != null && v >= sel.range.from && v <= sel.range.to; }
  if (sel.side_of) return it.side === sel.side_of;
  return false;
}
// ce que devient chaque élément : sa couleur (ou null : celle de la forme), s'il est estompé (et à quel palier), s'il est mis en valeur ;
// `base` : la couleur que la forme lui donne
export function lookOf(E, it, base, T, typo = x => x) {
  if (!E) return { fill: base, faded: false, point: null, front: false };
  let fill = base;
  for (const c of E.colors ?? []) if (selects(c.select, it, typo)) { fill = roleColor(T, c.role) ?? fill; break; }
  const kept = !E.highlight || selects(E.highlight.select, it, typo);
  const faded = !kept;
  if (faded) fill = mix(T.color.paper, fill, E.highlight.others / 100);
  const point = E.points?.rows.some(r => typo(r) === it.label) ? E.points.style ?? "larger" : null;
  return { fill, faded, point, front: !faded && (!!E.highlight || !!point) };
}
// a colour for each class of a column of the table (`by`: [{ value, role }]; `kinds`: the class of each row, by its label): the same rules, row by row,
// and the classes that are drawn, for the legend
export function byClass(E, kinds, T, typo = x => x) {
  const { by, ...rest } = E, of = new Map(); for (const [label, k] of kinds) (of.get(k) ?? of.set(k, []).get(k)).push(label);
  const drawn = by.filter(c => of.has(c.value)), miss = [...of.keys()].filter(k => !by.some(c => c.value === k));
  if (miss.length) throw new Error(`emphasize.by : no colour for ${miss.slice(0, 6).map(m => `« ${m} »`).join(", ")}: give one to each class`);
  return { E: { ...rest, colors: [...(rest.colors ?? []), ...drawn.map(c => ({ select: { rows: of.get(c.value) }, role: c.role, classed: c.value }))] }, legend: drawn.map(c => [typo(c.value), roleColor(T, c.role)]) };
}
// la légende des deux états de la mise en valeur : [libellé, couleur] ; `kept` : la couleur gardée (la première rencontrée)
export function emphasisLegend(E, kept, T) {
  if (!E?.highlight?.label) return [];
  const out = [[E.highlight.label, kept]];
  if (E.highlight.others_label) out.push([E.highlight.others_label, mix(T.color.paper, T.color.ink_4 ?? kept, E.highlight.others / 100)]);
  return out;
}
// une marque qui tient à plusieurs lignes (une barre d'un groupe et d'une série, une part d'un ensemble) : gardée si l'une d'elles l'est ;
// la couleur déclarée de la première ligne désignée. Sans mise en valeur, la couleur de la forme, telle quelle
export function tinter(E, T, typo = x => x) {
  if (!E) return (labels, c) => c;
  return (labels, c) => {
    const looks = [].concat(labels).filter(l => l != null).map(l => lookOf(E, { label: l }, c, T, typo));
    return (looks.find(x => !x.faded && x.fill !== c) ?? looks.find(x => !x.faded) ?? looks[0] ?? { fill: c }).fill;
  };
}
// une ligne que la mise en valeur ou une couleur désigne
export const named = (E, label, typo = x => x) => !!E && ((!!E.highlight && selects(E.highlight.select, { label }, typo)) || (E.colors ?? []).some(c => selects(c.select, { label }, typo)));
