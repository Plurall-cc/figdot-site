// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// What FigDot works out from the values that a figure draws, and draws over them: their mean or their median, a moving average, a straight line through
// them. The author asks for it (a mark of type « average »); FigDot never adds one, and says under the figure how it was worked out.
// - a moving average is the mean of each value and of those before it: it says how many. Where a date has no value, it has none, and says so;
// - a straight line stops at the first and at the last value: nothing is drawn beyond the data;
// - nothing is worked out on ranks, on the parts of a pile, or on two measures at once: a shape says that it can be averaged (layers.mjs).
import { linearFit, quantile } from "./stats.mjs";

export const WORKED = ["mean", "median", "trend"], OVER = [2, 120];
// the marks as the drawing takes them (annotate.mjs): a mean becomes a line at its value, a moving average or a trend a curve in pixels; the others stay
export function workOut(drawing, encoded, spec, marks, { locale, name = "figure" }) {
  const notes = [], fine = [], say = (k, m, v) => (m.said === false ? fine : notes).push(locale.typo(locale.labels[k].replace("{label}", () => m.label).replace(/\{([nk])\}/g, (_, x) => locale.formatNumber(v[x])) + (v.gap ? ` ${locale.labels.worked_gap}` : "")));
  const out = marks.map(m => {
    if (m.type !== "average") return m;
    const bad = why => { throw new Error(`${name}: « ${m.label} » cannot be worked out: ${why}`); }, A = drawing.axes, S = encoded?.series;
    const base = { type: "line", label: m.label, style: "solid", worked: true, ...(m.color ? { color: m.color } : {}) }, mean = l => l.reduce((a, b) => a + b, 0) / l.length;
    const flat = (axis, values) => { const l = values.filter(Number.isFinite); if (l.length < 2) bad("it takes two values at least"); say(m.of === "median" ? "median_note" : "mean_note", m, { n: l.length }); return { ...base, axis, at: m.of === "median" ? quantile(l, 0.5) : mean(l) }; };
    if (spec.kind !== "timeseries") {
      if (m.of === "trend" || m.over) bad("a moving average or a trend goes along dates");
      if (spec.kind === "scatter") { const axis = m.axis ?? "y"; return flat(axis, encoded.points.map(p => p[axis])); }
      return flat("x", encoded.values ?? (encoded.rows ?? []).filter(r => r.label !== m.skip).map(r => r.value) ?? bad("the individual values are not in the figure"));
    }
    if (spec.stacked) bad("the parts of a pile do not start at zero");
    const s = m.column == null && S.length === 1 ? S[0] : S.find(x => x.label === m.column) ?? bad(`say of which series (${S.map(x => x.label).join(", ")})`);
    if (m.of !== "trend" && !m.over) return flat("y", s.values);
    const at = new Map(encoded.dates.map((d, i) => [A.x.read(d), s.values[i]]).filter(([i, v]) => i != null && v != null)), l = [...at.keys()].sort((a, b) => a - b), px = (i, v) => [A.x.at(i), A.y.at(v)];
    if (m.of === "trend") {
      if (l.length < 3) bad("a trend takes three values at least");
      const f = linearFit(l.map(i => ({ x: i, y: at.get(i) }))), end = i => px(i, Math.min(Math.max(f.intercept + f.slope * i, A.y.domain[0]), A.y.domain[1]));
      say("trend_line_note", m, { n: l.length }); return { ...base, type: "curve", runs: [[end(f.from), end(f.to)]] };
    }
    const runs = [], n = m.over; let run = [], gap = false;
    for (let i = l[0] + n - 1; i <= l.at(-1); i++) {
      const w = Array.from({ length: n }, (_, k) => at.get(i - k));
      if (w.some(v => v == null)) { gap = true; if (run.length) runs.push(run); run = []; } else run.push(px(i, mean(w)));
    }
    if (run.length) runs.push(run);
    if (!runs.some(r => r.length > 1)) bad(`the figure has no ${n + 1} values in a row`);
    say("moving_note", m, { k: n - 1, gap }); return { ...base, type: "curve", runs };
  });
  return [out, { ...drawing, notes: [...(drawing.notes ?? []), ...notes, ...fine], essential: [...(drawing.essential ?? []), ...notes] }];
}
