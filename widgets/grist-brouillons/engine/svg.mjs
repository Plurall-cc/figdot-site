// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// un signe de contrôle n'a pas de place dans un fichier SVG ou HTML : aucun lecteur ne l'ouvrirait
export const esc = s => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// The turn, in degrees, that a horizontal line of a pattern takes to be drawn as its sign says. A page counts its angles clockwise: "/" turns
// back. The PDF and the PNG read the sign (data-lines), the page reads the turn: both must say the same lines
export const HATCH_TURN = { "/": -45, "\\": 45, "-": 0, "|": 90 };

export const n1 = v => (Math.round(v * 10) / 10).toString();

export function attrs(o) {
  return Object.entries(o).filter(([, v]) => v != null && v !== false)
    .map(([k, v]) => ` ${k}="${esc(v)}"`).join("");
}

export const text = (x, y, s, a = {}) =>
  `<text${attrs({ x: n1(x), y: n1(y), ...a })}>${esc(s)}</text>`;

export const rect = (x, y, w, h, a = {}) =>
  `<rect${attrs({ x: n1(x), y: n1(y), width: n1(Math.max(0, w)), height: n1(Math.max(0, h)), ...a })}/>`;

export const line = (x1, y1, x2, y2, a = {}) =>
  `<line${attrs({ x1: n1(x1), y1: n1(y1), x2: n1(x2), y2: n1(y2), ...a })}/>`;
// the hand of a design system without a rendering style: the drawing as it is (rendering.mjs draws the others)
export const PLAIN_HAND = { plain: true, drawing: s => s, swatch: s => s, grain: () => "", ornament: () => "", cartouche: () => "", titleRule: () => "", defs: () => "" };
