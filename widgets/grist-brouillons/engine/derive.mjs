// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// Compléter une charte par dérivation tracée. Une charte faite pour des documents n'a pas
// toujours de quoi rendre une carte ou une matrice : une rampe séquentielle trop courte, une première marche
// invisible sur le papier, pas de gris intermédiaire. Plutôt que de refuser la figure, FigDot dérive ce qui
// manque DES COULEURS DE LA CHARTE, par un calcul déterministe, et le dit : chaque valeur dérivée porte sa
// provenance (« dérivé par FigDot : … ») et sort en avertissement. Les couleurs de la charte sont gardées
// telles quelles ; seules s'ajoutent des marches intercalées, ou la première marche est assombrie, ou le gris
// est (re)calculé. Pur : aucun module de Node, le widget l'exécute aussi.
import { contrast, dE, mix } from "./color.mjs";
import { msg, fmtNum } from "./messages.mjs";

// Les seuils de la charte (docs/chart-family-profile.md, section 6). Ils vivent ici, le validateur les reprend.
export const THRESHOLDS = {
  ramp_steps: 5,          // une forme classée (matrice, carte) demande cinq marches d'une rampe séquentielle
  first_step: 1.5,        // sa première marche visible sur le papier
  grey: [3, 4.5],         // un gris intermédiaire : visible comme un trait (3:1), plus discret qu'un texte (4,5:1)
  text: 4.5,
  graphic: 3,
  step_difference: 10,
};
const LIGHT_FIRST = 3;     // une première marche visible jusqu'à 3:1 est « claire » : on la garde pour commencer la rampe
const GREY_TARGET = 3.6;  // visé quand on dérive : au milieu de l'intervalle, loin de ses deux bords
const fmt = (x, lang = "fr") => fmtNum(x, lang);

// Le point du chemin from -> to (en OKLab) où le contraste avec le papier atteint juste `target`.
const pointAt = (from, to, paper, target) => {
  let lo = 0, hi = 1;
  for (let k = 0; k < 24; k++) { const t = (lo + hi) / 2; if (contrast(mix(from, to, t), paper) >= target) hi = t; else lo = t; }
  return mix(from, to, hi);
};

// La rampe, rendue visible puis étendue à `n` marches. Les marches de la charte qui comptent sont gardées telles
// quelles. (1) Les marches de tête invisibles sur le papier (moins de `firstStep`:1) sont remplacées par UNE
// première marche, prise sur le chemin des couleurs de la charte à `firstStep`:1. (2) On intercale ensuite le milieu
// (OKLab) de la paire de marches voisines la plus éloignée, jusqu'à `n`.
export function deriveRamp(ramp, paper, ink, n = THRESHOLDS.ramp_steps, firstStep = THRESHOLDS.first_step, lang = "fr") {
  const f = x => fmt(x, lang);
  const vis = h => contrast(h, paper) >= firstStep;
  let steps = ramp.map(hex => ({ hex, own: true }));
  const notes = [];
  const v = steps.findIndex(x => vis(x.hex));
  if (v < 0) {
    const first = pointAt(steps[steps.length - 1].hex, ink, paper, firstStep);
    notes.push(msg(lang, "derive.ramp_none_visible", { list: ramp.map(h => `${h} ${f(contrast(h, paper))}:1`).join(", "), first, ratio: f(contrast(first, paper)) }));
    steps = [{ hex: first, own: false, lead: true }];
  } else if (v > 0) {
    const dropped = steps.slice(0, v).map(x => `${x.hex} (${f(contrast(x.hex, paper))}:1)`);
    const sub = msg(lang, "derive.ramp_step_hidden", { n: v, list: dropped.join(", "), need: f(firstStep) });
    if (contrast(steps[v].hex, paper) <= LIGHT_FIRST) {
      // la première marche visible de la charte est assez claire pour commencer la rampe : on écarte seulement les invisibles
      notes.push(msg(lang, "derive.ramp_dropped", { sub, n: v, start: steps[v].hex, ratio: f(contrast(steps[v].hex, paper)) }));
      steps = steps.slice(v);
    } else {
      const first = pointAt(steps[v - 1].hex, steps[v].hex, paper, firstStep);
      notes.push(msg(lang, "derive.ramp_replaced", { sub, n: v, first, ratio: f(contrast(first, paper)) }));
      steps = [{ hex: first, own: false, lead: true }, ...steps.slice(v)];
    }
  } else if (steps.length === 1) steps = [{ hex: pointAt(paper, steps[0].hex, paper, firstStep), own: false }, ...steps];
  while (steps.length < n) {
    if (steps.length === 1) { steps.push({ hex: mix(steps[0].hex, ink, 0.6), own: false }); continue; }
    let at = 0, best = -1;
    for (let k = 0; k < steps.length - 1; k++) { const d = dE(steps[k].hex, steps[k + 1].hex); if (d > best) { best = d; at = k; } }
    steps.splice(at + 1, 0, { hex: mix(steps[at].hex, steps[at + 1].hex, 0.5), own: false });
  }
  const added = steps.map((x, k) => [x, k + 1]).filter(([x]) => !x.own && !x.lead);
  if (added.length) {
    const list = added.map(([x, k]) => `${k} (${x.hex})`);
    notes.unshift(msg(lang, "derive.ramp_added", { total: steps.length, own: ramp.length, count: list.length, list: list.join(", ") }));
  }
  return { colors: steps.map(x => x.hex), derived: notes.length > 0, notes, from: msg(lang, "derive.from_ramp") };
}

// Un gris intermédiaire entre le papier et l'encre, à GREY_TARGET:1 sur le papier.
export function deriveGrey(ink, paper, target = GREY_TARGET, lang = "fr") {
  let lo = 0, hi = 1;
  for (let k = 0; k < 24; k++) { const t = (lo + hi) / 2; if (contrast(mix(paper, ink, t), paper) >= target) hi = t; else lo = t; }
  const hex = mix(paper, ink, hi);
  return { hex, ratio: contrast(hex, paper), from: msg(lang, "derive.from_grey", { ink, ratio: fmt(contrast(hex, paper), lang) }) };
}

// La charte telle qu'une figure de cette capacité la voit : complétée de ce qu'on sait dériver.
// Rend { theme, derived: [phrase] } ; `theme` est la même charte, sans copie profonde, quand rien n'est dérivé.
// Les formes classées (matrice, carte) demandent la rampe et le gris ; les formes à traits du catalogue
// (pentes, étendue, nuage, frise) ne demandent que le gris intermédiaire, pour leurs traits secondaires.
export const CLASSED = ["matrice", "carte"], GREY_ONLY = ["pentes", "étendue", "nuage", "frise", "essaim", "flux", "radar", "chaîne", "série temporelle", "camembert", "hémicycle", "cascade", "double axe", "carte à symboles"];
export function completeTheme(theme, capability, lang = "fr") {
  if (!CLASSED.includes(capability) && !GREY_ONLY.includes(capability)) return { theme, derived: [] };
  const C = theme.color, D = theme.data, paper = C.paper, th = THRESHOLDS;
  let out = theme, derived = [];
  const own = (k, v) => (out === theme ? (out = { ...theme, color: { ...theme.color }, data: { ...theme.data }, provenance: { ...theme.provenance } }) : out, k(out, v));
  const ramp = CLASSED.includes(capability) ? deriveRamp(D.sequential, paper, C.ink, THRESHOLDS.ramp_steps, THRESHOLDS.first_step, lang) : { derived: false };
  if (ramp.derived) {
    // une marche gardée de la charte garde SA provenance, où qu'elle soit passée ; les autres sont dites dérivées
    own((t, v) => { t.data.sequential = v.colors; v.colors.forEach((c, i) => { const was = D.sequential.indexOf(c); t.provenance[`data.sequential.${i}`] = was >= 0 ? theme.provenance?.[`data.sequential.${was}`] : v.from; }); }, ramp);
    derived.push(...ramp.notes);
  }
  const g = C.ink_4 ? contrast(C.ink_4, paper) : null;
  if (g == null || g < th.grey[0] || g >= th.grey[1]) {
    const grey = deriveGrey(C.ink, paper, GREY_TARGET, lang);
    own((t, v) => { t.color.ink_4 = v.hex; t.provenance["color.ink_4"] = v.from; }, grey);
    derived.push(g == null ? msg(lang, "derive.grey_missing", { hex: grey.hex, ratio: fmt(grey.ratio, lang) })
      : msg(lang, "derive.grey_replaced", { ink4: C.ink_4, was: fmt(g, lang), lo: th.grey[0], hi: fmtNum(th.grey[1], lang, 1).replace(/\.0$|,0$/, ""), hex: grey.hex, ratio: fmt(grey.ratio, lang) }));
  }
  return { theme: out, derived };
}
