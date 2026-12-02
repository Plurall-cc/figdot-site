// The frame of an exported figure: everything an image must carry once it
// travels without its page (P1), in the four modules of the contract (D24): the
// framing (title, explanatory subtitle), the drawing(s), the legend and the notes,
// the mentions (unit and option: variables and options; perimeter; sources and
// their dates), and the collection's credit line. Every colour, size, stroke and spacing is a
// theme token; every label comes from the collection's locale.
import { textWidth, wrapRuns, wrapText, htmlToRuns } from "./text.mjs";
import { familyFor, rolesOf } from "./theme-core.mjs";
import { readableOn } from "./color.mjs";
import { esc, n1, rect, line } from "./svg.mjs";
import { EN } from "./locale.mjs";
import { markSvg } from "./mark.mjs";

// The modules that may go with the drawing, and what each carries. The drawing always stays. The bottom of the figure
// is three separate elements, each on its own: `sources` (the block of sources and the credit line), `link` (the readable
// address of the figure's page) and `badge` (the short « See in FigDot » mention with the service's mark). Any combination.
// Without a list, the defaults of the collection's visibility: the sources always; the link and the mention as soon as the
// collection's pages exist at their address (open by link, or public), since the page is reachable only then.
export const MODULES = ["cadrage", "variables", "legende", "sources", "link", "badge"];
export const PAGE_ONLY = ["link", "badge"];
export const defaultModules = visibility => new Set(visibility !== "private" ? MODULES : MODULES.filter(m => !PAGE_ONLY.includes(m)));
export const refusalOfPageModules = (show, visibility) => {
  const asked = show ? PAGE_ONLY.filter(m => show.has(m)) : [];
  if (asked.length && visibility === "private")
    throw new Error(`« ${asked.join("\u00a0» et «\u00a0")} » demandé sur une collection privée : sa page n'est pas accessible, le lien et la mention n'auraient nulle part où mener ; ils ne se règlent que sur une collection ouverte par lien ou publique`);
};
const MENTION_MODULE = { unit: "variables", option: "variables", perimeter: "legende", sources: "sources", source: "sources" };
// l'adresse lisible d'une page : sans « https:// », sans barre finale
export const readableAddress = a => String(a).replace(/^https?:\/\//, "").replace(/\/+$/, "");
// "cadrage,sources" -> Set; "" -> the drawing alone; an unknown module is an error
export function parseModules(list) {
  if (list == null) return null;
  const ids = String(list).split(",").map(x => x.trim()).filter(Boolean);
  const bad = ids.filter(x => !MODULES.includes(x));
  if (bad.length) throw new Error(`module inconnu : ${bad.join(", ")} (modules : ${MODULES.join(", ")} ; aucun : la visualisation seule)`);
  return new Set(ids);
}

// Une adresse plus large que sa place se coupe après une barre, jamais ailleurs, et sans trait d'union ; celle qui tient n'est pas touchée.
function breakAddress(T, lines, room, fs, weight) {
  return lines.flatMap(l => {
    if (textWidth(T, l, fs, weight) <= room + 1e-6 || !l.includes("/")) return [l];
    const out = [""];
    for (const part of l.split(/(?<=\/)/)) { if (out.at(-1) && textWidth(T, out.at(-1) + part, fs, weight) > room) out.push(""); out[out.length - 1] += part; }
    return out;
  });
}

// Une source sur sa ligne : émetteur, titre, date en lettres, puis le nombre d'adresses ou de fichiers s'il y en a. Le titre ne répète
// pas l'émetteur ; un titre en minuscule initiale (« the study's records ») perd l'article « the » et prend la majuscule, rien d'autre.
export const sourceTitle = t => { const x = String(t).trim().replace(/^the\s+(?=\S)/, ""); return x.charAt(0).toUpperCase() + x.slice(1); };
const stop = x => String(x).trim().replace(/[.\s]+$/, "") + ".";
export const sourceName = s => String(s.issuer && s.title ? `${s.issuer} \u2014 ${sourceTitle(s.title)}` : s.words).trim().replace(/[.\s]+$/, "");
export function sourceLine(s, locale = EN) {
  const L = locale.labels, n = k => locale.formatNumber(k);
  const date = s.as_of ? locale.asOf(s.as_of) : s.undated === "reading" ? L.source_access_undated : L.undated;
  const addresses = s.page_links?.length ? L[s.page_links.length === 1 ? "source_links_one" : "source_links"].replace("{n}", n(s.page_links.length)) : "";
  const files = s.links?.length ? stop(L[s.links.length === 1 ? "source_files_one" : "source_files_other"].replace("{n}", n(s.links.length))) : "";
  return [stop(sourceName(s)), date, addresses, files].filter(Boolean).join(" ");
}

// The mentions under the drawing, in order: unit, option, perimeter, then either
// the sources, one line each with its own date, or the single source
// in words followed by the date sentence (`dating`), as in the first format.
export function footerMentions(result, locale = EN) {
  const L = locale.labels, ms = [];
  if (result.unit) ms.push({ key: "unit", label: L.unit, lines: [result.unit] });
  if (result.option_label) ms.push({ key: "option", label: L.option, lines: [result.option_label] });
  if (result.perimeter) ms.push({ key: "perimeter", label: L.perimeter, lines: [result.perimeter] });
  if (result.sources) ms.push({ key: "sources", label: result.sources.length > 1 ? L.sources : L.source,
    // numérotées quand un dessin y renvoie (« [2] » dans la chaîne d'étapes)
    lines: result.sources.map((s, i) => `${result.numbered_sources ? `[${i + 1}] ` : ""}${sourceLine(s, locale)}`) });
  else ms.push({ key: "source", label: L.source, lines: [`${result.source_words}. ${result.dating}`] });
  return ms;
}

// The same mentions as one line of text, for <desc> and for the R5 test. In
// English with a single source it is, character for character, the original line:
// "Unit: … Rule: … Perimeter: … Source: …. Data as of …".
export function ruleLine(result, locale = EN) {
  const ms = footerMentions(result, locale);
  return locale.typo(ms.map(m => m.label + locale.colon + m.lines.join(m.key === "sources" || m.key === "source" ? " " : locale.listSep)).join(". "));
}

function runsSvg(lines, x, y0, size, lead, fill, weights) {
  return lines.map((runs, i) => `<text x="${n1(x)}" y="${n1(y0 + i * lead)}" font-size="${size}" fill="${fill}">`
    + runs.map(r => `<tspan font-weight="${r.bold ? weights.bold : weights.regular}"${r.fill ? ` fill="${r.fill}"` : ""}>${esc(r.text)}</tspan>`).join("")
    + `</text>`).join("");
}

// L'étiquette au-dessus du titre (« Figure 3 »), quand la collection la demande (collection.json : number_above_title) : en capitales,
// dans l'accent de la charte, assombri juste ce qu'il faut pour se lire sur le papier. La même encre dans l'image et sur les pages.
export const eyebrowInk = T => readableOn(rolesOf(T).accent, T.color.paper);

// show: a Set of MODULES, or null for the four frame modules (and the link and the mention when `link` is given).
// link: the address of the full figure, for the readable link and the mention.
export function composeExport({ meta, result, drawings, theme, width, target = "internal", credit, locale = EN, show = null, link = null, legendPosition = "bottom", eyebrow = null }) {
  const has = m => !show || show.has(m);
  if (show && PAGE_ONLY.some(m => show.has(m)) && !link) throw new Error("le lien et la mention demandent l'adresse de la figure complète : donnez-la (--site)");
  const showLink = !!link && (!show || show.has("link")), showBadge = !!link && (!show || show.has("badge"));
  const T = theme, S = T.space, Z = T.type.size, W = T.type.weight, C = T.color, L = T.type.line_height;
  const X = T.frame.text, I = role => C[role];   // the inks of the frame's texts (composition.text)
  const pad = S.pad, inner = width - pad * 2;
  const typo = locale.typo;
  const title = typo(meta.title);
  const bits = [];
  let y = pad;

  const lineBlock = (lines, size, lead, fill, weights, x = pad) => {
    y += size;                                   // baseline of the first line
    bits.push(runsSvg(lines, x, y, size, lead, fill, weights));
    y += (lines.length - 1) * lead + (lead - size);
  };

  if (has("cadrage")) {
    const titleLead = Math.round(Z.title * L.title);
    if (eyebrow) {
      lineBlock([[{ text: typo(eyebrow).toLocaleUpperCase(locale.lang), bold: true }]], Z.label, Math.round(Z.label * L.text), eyebrowInk(T), W);
      y += S.inline / 4;
    }
    lineBlock(wrapRuns(T, [{ text: title, bold: true }], inner, Z.title, W), Z.title, titleLead, C.title,
      { regular: W.bold, bold: W.bold });
    y += S.inline;
    const sentLead = Math.round(Z.sentence * L.text);
    const sentence = wrapRuns(T, htmlToRuns(result.subtitle.html), inner, Z.sentence, W);
    // le soulignement d'accent de la charte, sous les nombres en gras de la phrase (derrière le texte) ; une charte qui n'en déclare pas n'en dessine pas
    const u = T.data?.accent_underline;
    if (u) sentence.forEach((runs, i) => {
      let x = pad;
      for (const r of runs) {
        const w = textWidth(T, r.text, Z.sentence, r.bold ? W.bold : W.regular);
        if (r.bold && r.text.trim()) {
          const lead = r.text.length - r.text.trimStart().length, shown = r.text.trim();
          const x0 = x + textWidth(T, r.text.slice(0, lead), Z.sentence, W.bold), w0 = textWidth(T, shown, Z.sentence, W.bold);
          const base = y + Z.sentence + i * sentLead, boxH = sentLead, centre = base - Z.sentence * 0.35;
          bits.push(rect(x0, centre - boxH / 2 + u.start * boxH, w0, (u.end - u.start) * boxH, { fill: u.color }));
        }
        x += w;
      }
    });
    lineBlock(sentence, Z.sentence, sentLead, I(X.sentence), W);
    y += S.block;
  }

  const drawAll = () => { for (const d of drawings) {
    if (d.width > inner + 0.5) throw new Error(`drawing ${d.width}px wider than the frame's ${inner}px`);
    const inside = d.svg.replace(/^<svg /, `<svg x="${n1(pad)}" y="${n1(y)}" `);
    bits.push(inside);
    y += d.height + S.block;
  } };
  // la légende au-dessus du dessin quand la figure ou sa collection le déclarent (legendPosition « top »), sinon au-dessous
  if (legendPosition !== "top") drawAll();

  // Legend entries: [label, fill, stroke?] for a swatch, or an object
  // { label, fill?, stroke?, shape: "box" | "line", width? }: a line
  // is drawn as a stroke across the swatch, for a boundary or a trace.
  const legend = drawings.flatMap(d => d.legend || [])
    .map(e => (Array.isArray(e) ? { label: e[0], fill: e[1], stroke: e[2], shape: "box" } : { shape: "box", ...e }));
  if (legend.length && has("legende")) {
    const sw = S.swatch, gapAfter = S.inline / 2, gapItem = S.block;
    let lx = pad;
    const lineH = Math.max(sw, Z.label) + S.inline;
    for (const e of legend) {
      const label = typo(e.label);
      const w = sw + gapAfter + textWidth(T, label, Z.label, W.regular);
      if (lx > pad && lx + w > pad + inner) { lx = pad; y += lineH; }
      if (e.shape === "line") {
        if (!e.stroke) throw new Error(`legend "${e.label}": a line needs a stroke colour`);
        bits.push(line(lx, y + sw / 2, lx + sw, y + sw / 2, { stroke: e.stroke, "stroke-width": e.width ?? T.stroke.strong }));
      } else {
        bits.push(rect(lx, y, sw, sw, { fill: e.fill, stroke: e.stroke || (e.fill === C.paper ? I(T.figure.text.secondary) : e.fill), "stroke-width": T.stroke.regular }));
      }
      // le soulignement de la charte (jaune « stabilo ») sous le libellé d'une entrée d'accent, derrière le texte
      if (e.underline) {
        const u = e.underline, boxH = Z.label * L.text, centre = y + sw - 1 - Z.label * 0.35, pad2 = S.inline / 4;
        bits.push(rect(lx + sw + gapAfter - pad2, centre - boxH / 2 + u.start * boxH, textWidth(T, label, Z.label, W.regular) + 2 * pad2, (u.end - u.start) * boxH, { fill: u.color }));
      }
      // un libellé qui sortirait de l'image passe à la ligne sous lui-même ; les autres s'écrivent comme avant
      const room = inner - sw - gapAfter, ls = w <= inner + pad - 1 ? [label] : wrapText(T, label, room, Z.label, W.regular), lead = Math.round(Z.label * L.text);
      ls.forEach((l, k) => bits.push(`<text x="${n1(lx + sw + gapAfter)}" y="${n1(y + sw - 1 + k * lead)}" font-size="${Z.label}" fill="${I(T.figure.text.secondary)}">${esc(l)}</text>`));
      y += (ls.length - 1) * lead;
      lx += w + gapItem;
    }
    y += lineH + S.inline;
    if (legendPosition === "top") y += S.inline;   // un peu d'air entre la légende et le dessin qui la suit
  }
  if (legendPosition === "top") drawAll();

  const smallLead = Math.round(Z.small * L.text);
  const notes = has("legende") ? result.notes || [] : [];
  for (const n of notes) {
    lineBlock(wrapText(T, typo(n), inner, Z.small, W.regular).map(t => [{ text: t }]), Z.small, smallLead, I(X.note), W);
    y += S.inline;
  }

  footer();

  if (credit && has("sources")) {
    y += S.inline / 2;
    lineBlock(wrapText(T, typo(credit), inner, Z.small, W.regular).map(t => [{ text: t }]), Z.small, smallLead, I(X.credit), W);
  }
  if (showLink || showBadge) {
    // le lien à gauche (lisible, sans https://), la mention à droite : le logo du service, puis les mots
    y += S.inline / 2;
    const markH = Math.round(Z.small * 1.25), gap = Math.round(S.inline / 2);
    const badgeText = typo(locale.labels.badge), badgeW = showBadge ? markH + gap + textWidth(T, badgeText, Z.small, W.regular) : 0;
    const linkText = typo(`${locale.labels.full_figure} ${readableAddress(link)}`);
    // côte à côte quand l'adresse tient à côté de la mention ; sinon la mention passe sous le lien, toujours alignée à droite
    const tooWide = ls => ls.some(t => textWidth(T, t, Z.small, W.regular) > (inner - badgeW - S.block) + 1e-6);
    const beside = showBadge && showLink && !tooWide(wrapText(T, linkText, inner - badgeW - S.block, Z.small, W.regular));
    const room = showBadge && showLink && beside ? inner - badgeW - S.block : inner;
    const lines = showLink ? breakAddress(T, wrapText(T, linkText, room, Z.small, W.regular), room, Z.small, W.regular) : [];
    const linkH = lines.length ? Z.small + (lines.length - 1) * smallLead : 0;
    const stacked = showBadge && showLink && !beside;
    const rowH = stacked ? linkH + S.inline / 2 + markH : Math.max(markH, linkH);
    if (showLink) bits.push(lines.map((t, i) => `<text x="${n1(pad)}" y="${n1(y + Z.small + i * smallLead)}" font-size="${Z.small}" fill="${I(X.credit)}" data-fit="${n1(room)}">${esc(t)}</text>`).join(""));
    if (showBadge) {
      const bx = pad + inner - badgeW, by = stacked ? y + rowH - markH : y + (rowH - markH) / 2;
      bits.push(`<g data-badge="figdot"><svg x="${n1(bx)}" y="${n1(by)}" width="${markH}" height="${markH}" viewBox="0 0 100 100">${markSvg(C.ink, C.paper)}</svg>`
        + `<text x="${n1(pad + inner)}" y="${n1(by + markH / 2 + Z.small * 0.35)}" font-size="${Z.small}" fill="${I(X.credit)}" text-anchor="end">${esc(badgeText)}</text></g>`);
    }
    y += rowH;
  }
  y += S.block;
  bits.push(rect(pad, y, inner, T.frame.rule_height, { fill: C.rule_bar }));
  const height = Math.ceil(y + T.frame.rule_height + pad);

  // The mentions, one per line, the label set apart from its text.
  //  "columns": labels in a column of their own, every text aligned after it;
  //             the sources one under the other in the text column.
  //  "inline":  each mention a paragraph that starts with its label in bold and
  //             wraps to the left margin; each further source on its own line.
  function footer() {
    const ms = footerMentions(result, locale).filter(m => has(MENTION_MODULE[m.key])).map(m => ({ ...m, label: typo(m.label + locale.colon.trimEnd()), lines: m.lines.map(typo) }));
    if (!ms.length) return;
    const layout = T.frame.footer || "columns";
    const labelFill = I(X.mention_label), textFill = I(X.mention_text), gapMention = Math.round(S.inline / 2);
    const labelW = Math.max(...ms.map(m => textWidth(T, m.label, Z.small, W.bold)));
    const room = inner - labelW - S.inline;
    if (layout === "columns" && room >= inner * 0.5) {
      for (const m of ms) {
        const lines = m.lines.flatMap(l => wrapText(T, l, room, Z.small, W.regular));
        const y0 = y + Z.small;
        bits.push(runsSvg([[{ text: m.label, bold: true }]], pad, y0, Z.small, smallLead, labelFill, W));
        lineBlock(lines.map(t => [{ text: t }]), Z.small, smallLead, textFill, W, pad + labelW + S.inline);
        y += gapMention;
      }
    } else if (layout === "columns" || layout === "inline") {
      for (const m of ms) {
        const [first, ...rest] = m.lines;
        const lines = wrapRuns(T, [{ text: m.label, bold: true, fill: labelFill }, { text: " " + first }], inner, Z.small, W)
          .map(l => l.map(r => (r.bold ? { ...r, fill: labelFill } : r)));
        for (const r of rest) lines.push(...wrapText(T, r, inner, Z.small, W.regular).map(t => [{ text: t }]));
        lineBlock(lines, Z.small, smallLead, textFill, W);
        y += gapMention;
      }
    } else throw new Error(`theme ${T.name}: frame.footer "${layout}" is neither "columns" nor "inline"`);
    y -= gapMention;
  }

  const desc = typo(result.subtitle.text) + " " + ruleLine(result, locale);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n1(width)}" height="${height}" `
    + `viewBox="0 0 ${n1(width)} ${height}" font-family="${esc(familyFor(T, target))}" data-target="${esc(target)}" `
    // un dessin qui expose sa structure (le tableau de texte : role="table") ne doit pas être rendu muet par role="img"
    + `role="${drawings.some(d => d.structure) ? "group" : "img"}" aria-label="${esc(title + ". " + typo(result.subtitle.text))}">`
    + `<title>${esc(title)}</title><desc>${esc(desc)}</desc>`
    + rect(0, 0, width, height, { fill: C.paper })
    + bits.join("") + `</svg>`;
}
