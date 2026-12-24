// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// Ce que le validateur contrôle de la nuit d'une charte (déclarée, déduite, ou son papier s'il est déjà sombre), en plus des contrastes du jour :
// - les encres des textes sur le papier de nuit (4,5:1) et la mise en avant (3:1) ;
// - les filets et grilles : visibles sans crier ; une grille presque blanche sur un fond sombre (une charte qui garde ses filets clairs) passe
//   devant les données (au-delà de 3:1, le seuil d'une marque) ;
// - les rampes ordonnées et divergentes : deux marches voisines restent distinctes la nuit (écart d'au moins 10, sous les quatre visions) ;
// - les séries : deux couleurs de séries que l'on distingue de jour (écart d'au moins 10, sous les quatre visions) restent distinctes la nuit.
// Rend [{ level: "error" | "warning", code, say }]. Les erreurs ne bloquent qu'au passage en « publié » (profile-check.mjs, verdict).
import { contrast, dE, simulate, toOklab, fromOklab } from "./color.mjs";
import { THRESHOLDS } from "./derive.mjs";
import { darkOf } from "./output/tone.mjs";

export const GRID = { max: 3, min: 1.1 };
const VISIONS = ["normal", "protan", "deutan", "tritan"];
const gap = (a, b) => Math.min(...VISIONS.map(k => dE(simulate(a, k), simulate(b, k))));
const r2 = x => (Math.round(x * 100) / 100).toString();
// [server only
const SAY = {
  en: {
    text: p => `At night, the ink ${p.role} (${p.hex}) reads at ${p.c}:1 on the paper ${p.paper}; text needs 4.5:1.`,
    highlight: p => `At night, the highlight ${p.hex} stands at ${p.c}:1 on the paper ${p.paper}; a mark needs 3:1.`,
    grid: p => `At night, the ${p.role === "line" ? "grid and rules" : "light rules"} (${p.hex}) stand at ${p.c}:1 on the paper ${p.paper}: nearly white on a dark ground, they come before the data. Keep them under ${GRID.max}:1 (style.dark.color.${p.role}).`,
    faint: p => `At night, the ${p.role === "line" ? "grid and rules" : "light rules"} (${p.hex}) can hardly be seen on the paper ${p.paper} (${p.c}:1).`,
    series: p => `At night, the series colours ${p.a} and ${p.b} (${p.da} and ${p.db} by day) can no longer be told apart (difference ${p.g}, by day ${p.gd}; 10 is needed).`,
    ramp: p => `At night, two neighbouring steps of the ${p.of} palette, ${p.a} and ${p.b}, look the same (difference ${p.g}; 10 is needed).`,
  },
  fr: {
    text: p => `La nuit, l'encre ${p.role} (${p.hex}) se lit à ${p.c}:1 sur le papier ${p.paper} ; un texte demande 4,5:1.`,
    highlight: p => `La nuit, la mise en avant ${p.hex} est à ${p.c}:1 sur le papier ${p.paper} ; une marque demande 3:1.`,
    grid: p => `La nuit, ${p.role === "line" ? "la grille et les filets" : "les filets légers"} (${p.hex}) sont à ${p.c}:1 sur le papier ${p.paper} : presque blancs sur un fond sombre, ils passent devant les données. Les garder sous ${GRID.max}:1 (style.dark.color.${p.role}).`,
    faint: p => `La nuit, ${p.role === "line" ? "la grille et les filets" : "les filets légers"} (${p.hex}) se voient à peine sur le papier ${p.paper} (${p.c}:1).`,
    series: p => `La nuit, les couleurs de séries ${p.a} et ${p.b} (${p.da} et ${p.db} de jour) ne se distinguent plus (écart ${p.g}, de jour ${p.gd} ; il faut 10).`,
    ramp: p => `La nuit, deux marches voisines de la palette ${p.of === "diverging" ? "divergente" : "séquentielle"}, ${p.a} et ${p.b}, se confondent (écart ${p.g} ; il faut 10).`,
  },
};
export function nightChecks(T, { lang = "en" } = {}) {
  const S = SAY[lang] ?? SAY.en, d = darkOf(T), N = d.theme, C = N.color, out = [], paper = C.paper;
  const add = (level, code, p) => out.push({ level, code, ...p, say: S[code](p) });
  for (const role of ["ink", "ink_2", "ink_3", "title"]) if (C[role]) { const c = contrast(C[role], paper); if (c < THRESHOLDS.text) add("error", "text", { role, hex: C[role], paper, c: r2(c) }); }
  const h = contrast(N.data.highlight, paper); if (h < THRESHOLDS.graphic) add("error", "highlight", { hex: N.data.highlight, paper, c: r2(h) });
  for (const role of ["line", "line_soft"]) if (C[role]) {
    const c = contrast(C[role], paper);
    if (c > GRID.max) add("error", "grid", { role, hex: C[role], paper, c: r2(c) });
    else if (c < GRID.min) add("warning", "faint", { role, hex: C[role], paper, c: r2(c) });
  }
  const day = T.data.categorical ?? [], night = N.data.categorical ?? [];
  for (let i = 0; i < Math.min(day.length, night.length); i++) for (let j = i + 1; j < Math.min(day.length, night.length); j++) {
    const gd = gap(day[i], day[j]), g = gap(night[i], night[j]);
    if (gd >= THRESHOLDS.step_difference && g < THRESHOLDS.step_difference) add("error", "series", { a: night[i], b: night[j], da: day[i], db: day[j], g: r2(g), gd: r2(gd) });
  }
  for (const of of ["sequential", "diverging"]) (N.data[of] ?? []).forEach((c, i, l) => { if (!i) return; const g = gap(l[i - 1], c); if (g < THRESHOLDS.step_difference) add("warning", "ramp", { of, a: l[i - 1], b: c, g: r2(g) }); });
  return out;
}

// A correction to offer when series can no longer be told apart at night: each colour that clashes with one before it moves the least it
// needs (lighter or darker, then round the hue), until every pair is told apart again and stays readable on the night paper. Returns the
// night palette proposed, or null when nothing near enough passes.
export function proposeNight(T) {
  const N = darkOf(T).theme, paper = N.color.paper, day = T.data.categorical ?? [], night = [...(N.data.categorical ?? [])];
  const must = (i, j) => gap(day[i], day[j]) >= THRESHOLDS.step_difference;
  const fine = (c, j) => contrast(c, paper) >= THRESHOLDS.graphic && night.slice(0, j).every((x, i) => !must(i, j) || gap(x, c) >= THRESHOLDS.step_difference);
  let changed = false;
  for (let j = 1; j < Math.min(day.length, night.length); j++) {
    if (fine(night[j], j)) continue;
    const [l, a, b] = toOklab(night[j]), C = Math.hypot(a, b), h = Math.atan2(b, a), tries = [];
    for (const dl of [0, 0.04, -0.04, 0.08, -0.08, 0.12, -0.12, 0.16, -0.16]) for (const dh of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.9, -0.9]) for (const k of [1, 1.2, 0.8]) tries.push([Math.abs(dl) * 4 + Math.abs(dh) + Math.abs(k - 1), [l + dl, C * k * Math.cos(h + dh), C * k * Math.sin(h + dh)]]);
    const hit = tries.sort((p, q) => p[0] - q[0]).map(([, o]) => fromOklab(o)).find(c => /^#[0-9A-F]{6}$/i.test(c) && fine(c, j));
    if (!hit) return null;
    night[j] = hit.toUpperCase(); changed = true;
  }
  return changed ? night : null;
}
// server only]
