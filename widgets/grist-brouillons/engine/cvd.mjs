// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// The colours of one figure, seen by people who do not see every colour. A shape names in `colours` the colours that alone tell its marks apart
// (series side by side); marks told apart by their form, their sign or their place (a target mark, an arrow head, a signed change) are not named. Each pair is compared under the three simulations (color.mjs). Under the step the design system demands between two
// neighbours, the pair is confusable: the shape then writes what makes it readable without colour (direct labels), or the figure cannot be published.
import { dE, simulate } from "./color.mjs";
import { THRESHOLDS } from "./derive.mjs";

export const VISIONS = ["protan", "deutan", "tritan"];
const NAMES = { en: { protan: "red-blind (protan)", deutan: "green-blind (deutan)", tritan: "blue-blind (tritan)" }, fr: { protan: "sans le rouge (protan)", deutan: "sans le vert (deutan)", tritan: "sans le bleu (tritan)" } };

// [{ a, b, vision, gap }]: each pair of different colours that one vision cannot tell apart, with the vision that sees them closest
export function confusable(colours, threshold = THRESHOLDS.step_difference) {
  const list = [...new Set((colours || []).map(c => String(c).toLowerCase()))], out = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [vision, gap] = VISIONS.map(k => [k, dE(simulate(list[i], k), simulate(list[j], k))]).sort((p, q) => p[1] - q[1])[0];
    if (gap < threshold) out.push({ a: list[i], b: list[j], vision, gap: Math.round(gap * 10) / 10 });
  }
  return out;
}

// what the figure says of its confusable pairs: a warning when the shape wrote its recourse, a blocker for publication when it could not
export function cvdNotice(cvd, title, lang = "en") {
  if (!cvd?.pairs?.length) return null;
  const n = NAMES[lang] || NAMES.en, pairs = cvd.pairs.map(p => (lang === "fr" ? `${p.a} et ${p.b}, ${n[p.vision]}` : `${p.a} and ${p.b}, ${n[p.vision]}`)).join(lang === "fr" ? " ; " : "; ");
  if (cvd.fallback) return { warning: lang === "fr" ? `« ${title} » : des couleurs que tous ne distinguent pas (${pairs}) ; la figure écrit le nom de chaque série à côté de ses marques` : `« ${title} »: colours not everyone tells apart (${pairs}); the figure writes the name of each series beside its marks` };
  return { blocker: lang === "fr" ? `des couleurs que tous ne distinguent pas (${pairs}), et la forme n'a pas d'autre moyen de les dire : choisissez d'autres couleurs` : `colours not everyone tells apart (${pairs}), and the shape has no other way to say them: choose other colours` };
}
