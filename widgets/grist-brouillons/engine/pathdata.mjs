// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// The « d » of an SVG path, read: what a PDF, a PNG and a style of rendering need of it. Pure: no file, no Node module.
// an elliptical arc (SVG « A », endpoint form) as cubic curves, each a quarter turn at most: the centre form of the SVG specification, appendix F.6.5
function arcCurves(x0, y0, rx, ry, phi, large, sweep, x, y) {
  if (x0 === x && y0 === y) return [];
  rx = Math.abs(rx); ry = Math.abs(ry); if (!rx || !ry) return [["C", x0, y0, x, y, x, y]];
  const f = (phi * Math.PI) / 180, cf = Math.cos(f), sf = Math.sin(f), dx = (x0 - x) / 2, dy = (y0 - y) / 2, x1 = cf * dx + sf * dy, y1 = -sf * dx + cf * dy;
  const l = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry); if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1, den = rx * rx * y1 * y1 + ry * ry * x1 * x1, k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cx1 = (k * rx * y1) / ry, cy1 = (-k * ry * x1) / rx, cx = cf * cx1 - sf * cy1 + (x0 + x) / 2, cy = sf * cx1 + cf * cy1 + (y0 + y) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t0 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry); let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI; else if (sweep && dt < 0) dt += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9)), h = dt / n, kk = (4 / 3) * Math.tan(h / 4), out = [];
  const at = t => [cx + rx * Math.cos(t) * cf - ry * Math.sin(t) * sf, cy + rx * Math.cos(t) * sf + ry * Math.sin(t) * cf];
  const dir = t => [-rx * Math.sin(t) * cf - ry * Math.cos(t) * sf, -rx * Math.sin(t) * sf + ry * Math.cos(t) * cf];
  for (let i = 0; i < n; i++) {
    const a = t0 + i * h, b = a + h, [ax, ay] = at(a), [bx, by] = i === n - 1 ? [x, y] : at(b), [da, ea] = dir(a), [db, eb] = dir(b);
    out.push(["C", ax + kk * da, ay + kk * ea, bx - kk * db, by - kk * eb, bx, by]);
  }
  return out;
}
// a path's « d », in absolute M L C Z (an arc becomes curves)
export function pathOf(d) {
  const out = [], t = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? []; let i = 0, x = 0, y = 0, sx = 0, sy = 0, c = null; const num = () => Number(t[i++]);
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) c = t[i++]; const r = c === c.toLowerCase(), ox = r ? x : 0, oy = r ? y : 0;
    switch (c.toUpperCase()) {
      case "M": x = ox + num(); y = oy + num(); sx = x; sy = y; out.push(["M", x, y]); c = r ? "l" : "L"; break;
      case "L": x = ox + num(); y = oy + num(); out.push(["L", x, y]); break;
      case "H": x = ox + num(); out.push(["L", x, y]); break;
      case "V": y = oy + num(); out.push(["L", x, y]); break;
      case "C": { const p = [0, 0, 0].flatMap(() => [ox + num(), oy + num()]); out.push(["C", ...p]); x = p[4]; y = p[5]; break; }
      case "Q": { const qx = ox + num(), qy = oy + num(), ex = ox + num(), ey = oy + num(); out.push(["C", x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y), ex + 2 / 3 * (qx - ex), ey + 2 / 3 * (qy - ey), ex, ey]); x = ex; y = ey; break; }
      case "A": { const rx = num(), ry = num(), phi = num(), large = num(), sweep = num(), ex = ox + num(), ey = oy + num(); out.push(...arcCurves(x, y, rx, ry, phi, large ? 1 : 0, sweep ? 1 : 0, ex, ey)); x = ex; y = ey; break; }
      case "Z": x = sx; y = sy; out.push(["Z"]); break;
      default: throw new Error(`the path command « ${c} » is not read`);
    }
  }
  return out;
}
