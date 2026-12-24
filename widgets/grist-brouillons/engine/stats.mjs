// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// The few statistics the shapes and the named calculations need, written and read once. Each takes finite numbers (a value not measured is
// left out by the caller, and said) and gives the same result on every machine: no chance, no clock.
//   quantile   method 7 (linear between order statistics), the one spreadsheets use
//   fdBins     Freedman-Diaconis classes, bounded from 5 to 40, their width rounded to a readable step (1, 2, 2.5 or 5 times a power of ten)
//   kde        a Gaussian kernel density, its bandwidth by Silverman's rule
//   linearFit  ordinary least squares
//   rolling    a centred moving mean over an odd window
//   interpolate  linear interpolation between two measured values, never at the edges

const sorted = xs => [...xs].sort((a, b) => a - b);
export const finite = xs => xs.every(Number.isFinite);

export function quantile(xs, p) {
  if (!xs.length) throw new Error("quantile: no value");
  const s = sorted(xs), h = (s.length - 1) * p, lo = Math.floor(h);
  return lo + 1 < s.length ? s[lo] + (h - lo) * (s[lo + 1] - s[lo]) : s[lo];
}

// median, quartiles, whiskers at 1.5 times the interquartile range (the furthest values inside), and the values beyond
export function boxOf(xs) {
  const s = sorted(xs), q1 = quantile(s, 0.25), med = quantile(s, 0.5), q3 = quantile(s, 0.75), iqr = q3 - q1;
  const inside = s.filter(v => v >= q1 - 1.5 * iqr && v <= q3 + 1.5 * iqr);
  return { n: s.length, q1, median: med, q3, low: inside[0], high: inside.at(-1), outliers: s.filter(v => v < inside[0] || v > inside.at(-1)) };
}

const STEPS = [1, 2, 2.5, 5, 10];
export const niceStep = raw => { const p = 10 ** Math.floor(Math.log10(raw)), m = raw / p; return STEPS.find(s => s >= m - 1e-9) * p; };

// classes of equal width: { width, bins: [{ from, to, count }] }; the edges are multiples of the width
export function fdBins(xs, { min = 5, max = 40 } = {}) {
  const s = sorted(xs), lo = s[0], hi = s.at(-1);
  if (!(hi > lo)) throw new Error("histogram: every value is the same; there is no distribution to draw");
  const iqr = quantile(s, 0.75) - quantile(s, 0.25), fd = iqr > 0 ? 2 * iqr / Math.cbrt(s.length) : (hi - lo) / min;
  let width = niceStep(Math.min(Math.max(fd, (hi - lo) / max), (hi - lo) / min));
  // a readable step may give one class too many or too few: step to the next readable width until the count is inside the bounds
  for (let k = 0; classIndex(lo, hi, width).n > max && k < 20; k++) width = niceStep(width * 1.01);
  for (let k = 0; classIndex(lo, hi, width).n < min && k < 20; k++) width = niceStep(width / 2.01);
  return { width, bins: binsOf(s, width) };
}
const round = v => Math.round(v * 1e9) / 1e9;
// the class of a value, as a whole number, the same for the count and for each value: v / width rounded before its floor, so that 0.6 / 0.2
// is class 3 and not 2.999…; the highest value on an edge closes the last class, it does not open one of its own
function classIndex(lo, hi, width) {
  const k = v => Math.floor(round(v / width)), first = k(lo), q = round(hi / width);
  const last = Math.max(first, Number.isInteger(q) && hi > lo ? q - 1 : k(hi));
  return { k: v => Math.min(k(v), last) - first, first, n: last - first + 1 };
}
// classes of the given width, touching, their edges multiples of the width: [{ from, to, count }]
export function binsOf(xs, width) {
  const lo = Math.min(...xs), hi = Math.max(...xs), c = classIndex(lo, hi, width);
  const bins = Array.from({ length: c.n }, (_, i) => ({ from: round((c.first + i) * width), to: round((c.first + i + 1) * width), count: 0 }));
  for (const v of xs) bins[c.k(v)].count++;
  return bins;
}

// Silverman's rule: 0.9 × min(sd, IQR / 1.34) × n^-1/5
export function silverman(xs) {
  const n = xs.length, mean = xs.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(xs.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1));
  const iqr = quantile(xs, 0.75) - quantile(xs, 0.25), spread = Math.min(sd, iqr / 1.34) || sd;
  return 0.9 * spread * n ** -0.2;
}
// the density at each of `at`
export function kde(xs, at, h = silverman(xs)) {
  const k = 1 / (xs.length * h * Math.sqrt(2 * Math.PI));
  return at.map(x => k * xs.reduce((a, v) => a + Math.exp(-0.5 * ((x - v) / h) ** 2), 0));
}

// { slope, intercept, n, from, to }: the line of least squares, and the extent of x it is drawn over
export function linearFit(points) {
  const n = points.length, mx = points.reduce((a, p) => a + p.x, 0) / n, my = points.reduce((a, p) => a + p.y, 0) / n;
  const sxx = points.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  if (!(sxx > 0)) throw new Error("trend: every point has the same x; there is no slope");
  const slope = points.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / sxx, xs = points.map(p => p.x);
  return { slope, intercept: my - slope * mx, n, from: Math.min(...xs), to: Math.max(...xs) };
}

// a centred moving mean; the first and last (window - 1) / 2 values, and any window holding a value not measured, have none
export function rolling(values, window) {
  if (!Number.isInteger(window) || window < 3 || window % 2 === 0) throw new Error("window: an odd whole number, 3 or more");
  const half = (window - 1) / 2;
  return values.map((_, i) => { if (i < half || i + half >= values.length) return null; const w = values.slice(i - half, i + half + 1); return w.some(v => v == null) ? null : w.reduce((a, b) => a + b, 0) / window; });
}

// [value, imputed?]: a value not measured between two measured ones takes the straight line between them; at the edges it stays absent
export function interpolate(values) {
  return values.map((v, i) => {
    if (v != null) return [v, false];
    let a = i - 1, b = i + 1;
    while (a >= 0 && values[a] == null) a--;
    while (b < values.length && values[b] == null) b++;
    if (a < 0 || b >= values.length) return [null, false];
    return [values[a] + ((values[b] - values[a]) * (i - a)) / (b - a), true];
  });
}
