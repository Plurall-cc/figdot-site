// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// Formatting only: no function here counts, filters or divides.
//
// Every function is bound to a locale (locale.mjs). The functions exported by
// name are the English ones, unchanged since the first version; a collection receives the
// ones bound to its own locale through `figdot` (helpers.mjs).
//
// fmtN(v)                 1234 -> "1,234" (fr: "1 234"); a string is returned as is; null -> "—"
// fmtN(v, { decimals })   exactly that many decimals: fmtN(12.345, { decimals: 1 }) -> "12.3" (fr: "12,3")
import { EN } from "./locale.mjs";

export function makeFormat(locale = EN) {
  const fmtN = (v, { decimals } = {}) => (v == null ? "—" : typeof v === "string" ? v
    : locale.formatNumber(v, { decimals }));

  // "{key}" -> value; "{key:.N}" -> the number with exactly N decimals. With
  // { bold: true }, every number (whatever its decimals) is set in <b>; a string
  // value is inserted as is. A placeholder left unfilled is an error, never a
  // sentence with a hole in it.
  // "{key:@measure}" -> the number at the display precision the figure declares for that measure
  // (figure.json "precision": { "<measure>": decimals }, passed as { precision }). A measure the figure does
  // not declare is an error, never a guess.
  function fillTemplate(tpl, vals, { bold = false, precision = null } = {}) {
    const out = String(tpl ?? "").replace(/\{(\w+)(?::(?:\.(\d{1,2})|@(\w+)))?\}/g, (m, k, dec, measure) => {
      if (!(k in vals)) return m;
      const v = vals[k];
      if (measure != null) {
        if (!precision || !Number.isInteger(precision[measure])) throw new Error(`{${k}:@${measure}} : la figure ne déclare pas de précision pour la mesure « ${measure} » (figure.json : "precision": { "${measure}": <décimales> })`);
        if (typeof v !== "number") throw new Error(`{${k}:@${measure}} needs a number, got ${JSON.stringify(v)}`);
        dec = String(precision[measure]);
      }
      if (dec != null && typeof v !== "number") throw new Error(`{${k}:.${dec}} needs a number, got ${JSON.stringify(v)}`);
      const s = fmtN(v, { decimals: dec == null ? undefined : Number(dec) });
      return bold && typeof v !== "string" ? `<b>${s}</b>` : s;
    });
    if (/\{\w+(?::(?:\.\d{1,2}|@\w+))?\}/.test(out)) throw new Error(`a placeholder was not filled in: ${tpl}`);
    return out;
  }

  const joinAnd = xs => (xs || []).length <= 1 ? (xs || []).join("")
    : xs.slice(0, -1).join(", ") + ` ${locale.labels.and} ` + xs[xs.length - 1];

  const dataAsOf = (stamp, someUndated) => !stamp ? locale.labels.undated
    : locale.asOf(stamp) + (someUndated ? " " + locale.labels.some_undated : "");

  return { fmtN, fillTemplate, joinAnd, stripTags, dataAsOf, formatDate: locale.formatDate, typo: locale.typo };
}

export const stripTags = html => String(html).replace(/<[^>]+>/g, "");

export const { fmtN, fillTemplate, joinAnd, dataAsOf } = makeFormat(EN);
