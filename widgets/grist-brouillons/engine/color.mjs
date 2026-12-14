// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// Colour measures, pure (no Node module): WCAG 2.x contrast, CIE76 colour
// difference in CIELAB, and colour-vision simulation (Machado, Oliveira and
// Fernandes 2009, severity 1.0). Moved from tools/theme-report.mjs, for
// the profile validator (capabilities.mjs).
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const unlin = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const L = h => { const [r, g, b] = hexRgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const M = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
};
export const simulate = (h, kind) => {
  if (kind === "normal") return h;
  const c = hexRgb(h).map(lin);
  const o = M[kind].map(row => Math.min(1, Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2])));
  return "#" + o.map(v => Math.round(unlin(v) * 255).toString(16).padStart(2, "0")).join("");
};
export const lab = h => {
  const [r, g, b] = hexRgb(h).map(lin);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b,
        Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
};
export const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };


// ---------- OKLab (Björn Ottosson, 2020), pour dériver des couleurs ----------
// Un mélange en OKLab garde une teinte et une clarté qui varient régulièrement : c'est ce qu'il faut pour
// intercaler une marche dans une rampe ou un gris entre l'encre et le papier.
export const toOklab = h => {
  const [r, g, b] = hexRgb(h).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
export const fromOklab = ([L_, a, b]) => {
  const l = (L_ + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L_ - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L_ - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return "#" + rgb.map(v => Math.round(Math.min(1, Math.max(0, unlin(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
};
// t = 0 : a ; t = 1 : b
export const BLACK = fromOklab([0, 0, 0]), WHITE = fromOklab([1, 0, 0]);
export const mix = (a, b, t) => { const p = toOklab(a), q = toOklab(b); return fromOklab(p.map((v, i) => v + (q[i] - v) * t)); };

// La couleur la plus proche (OKLab) qui atteint `target` sur un fond, dans la même teinte : on change la clarté d'abord, la saturation si cela rapproche.
export function nearestAt(hex, bg, target) {
  if (contrast(hex, bg) >= target) return hex.toUpperCase();
  const p = toOklab(hex), far = q => Math.hypot(...toOklab(q).map((v, i) => v - p[i]));
  let best = null;
  for (const end of [0, 1]) for (let s = 1; s >= 0; s -= 0.05) {
    const at = l => fromOklab([l, p[1] * s, p[2] * s]);
    if (contrast(at(end), bg) < target) continue;
    let lo = p[0], hi = end;
    for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (contrast(at(m), bg) >= target) hi = m; else lo = m; }
    const c = at(hi), d = far(c);
    if (contrast(c, bg) >= target && (!best || d < best.d)) best = { c, d };
  }
  const black = BLACK, white = WHITE;
  return best?.c ?? (contrast(black, bg) > contrast(white, bg) ? black : white);
}

// Une encre lisible sur un fond : la couleur elle-même si elle atteint `target` ; sinon assombrie (ou éclaircie, sur un fond sombre) juste assez
// pour l'atteindre, en OKLab, sans changer de teinte : un accent reste de sa couleur. Déterminée, rien n'est écrit en dur.
export function readableOn(hex, bg, target = 4.5) {
  if (contrast(hex, bg) >= target) return hex;
  const [l, a, b] = toOklab(hex), at = (t, end) => fromOklab([l + (end - l) * t, a * (1 - t), b * (1 - t)]);
  const end = contrast(at(1, 1), bg) > contrast(at(1, 0), bg) ? 1 : 0;
  let lo = 0, hi = 1;
  for (let k = 0; k < 24; k++) { const t = (lo + hi) / 2; if (contrast(at(t, end), bg) >= target) hi = t; else lo = t; }
  return at(hi, end);
}
// un papier sombre (la nuit d'une charte) : le logo n'y va pas
export const darkPaper = T => toOklab(T.color.paper)[0] < 0.5;
