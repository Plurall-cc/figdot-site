// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// The validator of a chart-family profile, pure: it takes the files
// already read and returns a report. Three parts:
//   1. each profile.json against the published schema (engine/schema/), and the
//      keys a composition may never set, named in clear;
//   2. each tokens.json against the rules of the Design Tokens format (2025.10);
//   3. a capability report: for each form the engine knows of (bars, matrix, map,
//      figure of its own), what the charter can carry, and if not, why.
// Thresholds are the engine's (docs/chart-family-profile.md, §5), not a collection's.
import { tokenTable, resolveRef, isRef, colorHex, FIGDOT_EXT, DRAWING_ROLES } from "./theme-core.mjs";
import { contrast, dE, simulate, lab } from "./color.mjs";
import { THRESHOLDS, completeTheme } from "./derive.mjs";
import { BASE } from "./shapes/registry.mjs";
import { msg, fmtNum } from "./messages.mjs";
import { nightState } from "./night-state.mjs";
import { nightChecks } from "./night-check.mjs";

// ---------- 1. a small JSON Schema evaluator (the keywords the schema uses) ----------
export function schemaErrors(schema, value, root = schema, path = "") {
  const errs = [];
  const at = path || "(root)";
  if (schema.$ref) {
    const target = schema.$ref.replace(/^#\//, "").split("/").reduce((o, k) => o[k], root);
    return schemaErrors(target, value, root, path);
  }
  const typeOf = v => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? "number" : typeof v);
  if (schema.anyOf) {
    if (!schema.anyOf.some(s => !schemaErrors(s, value, root, path).length)) errs.push(`${at}: ${JSON.stringify(value).slice(0, 60)} is not an accepted value (${schema.anyOfMessage ?? "a {token} reference, { value, from }, or a value of the right kind"})`);
    return errs;
  }
  if ("const" in schema && value !== schema.const) errs.push(`${at}: must be ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) errs.push(`${at}: ${JSON.stringify(value)} is not one of ${schema.enum.join(", ")}`);
  if (schema.type) {
    const types = [].concat(schema.type);
    if (!types.includes(typeOf(value))) { errs.push(`${at}: expected ${types.join(" or ")}, got ${typeOf(value)}`); return errs; }
  }
  if (typeof value === "string") {
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errs.push(`${at}: "${value}" does not match ${schema.pattern}`);
    if (schema.minLength && value.length < schema.minLength) errs.push(`${at}: empty`);
  }
  if (typeof value === "number") {
    if (schema.minimum != null && value < schema.minimum) errs.push(`${at}: ${value} is below ${schema.minimum}`);
    if (schema.maximum != null && value > schema.maximum) errs.push(`${at}: ${value} is above ${schema.maximum}`);
    if (schema.exclusiveMinimum != null && value <= schema.exclusiveMinimum) errs.push(`${at}: ${value} must be above ${schema.exclusiveMinimum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems && value.length < schema.minItems) errs.push(`${at}: at least ${schema.minItems} item(s)`);
    if (schema.items) value.forEach((v, i) => errs.push(...schemaErrors(schema.items, v, root, `${path}[${i}]`)));
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const k of schema.required || []) if (!(k in value)) errs.push(`${at}: ${k} is required`);
    for (const [k, v] of Object.entries(value)) {
      const sub = schema.properties?.[k];
      if (sub) errs.push(...schemaErrors(sub, v, root, path ? `${path}.${k}` : k));
      else if (schema.additionalProperties === false) errs.push(`${path ? `${path}.` : ""}${k}: not a key of the ${schema.keysOf ?? "profile"}`);
      // un schéma pour les clés libres n'est lu que par un schéma qui le demande (root.strictAdditional : celui des étapes) ;
      // les formes qui en écrivent un font leurs propres contrôles, avec leurs messages
      else if (root.strictAdditional === true && schema.additionalProperties && typeof schema.additionalProperties === "object") errs.push(...schemaErrors(schema.additionalProperties, v, root, path ? `${path}.${k}` : k));
    }
  }
  return errs;
}

// What a composition may never touch: said in words, not only as an unknown key.
export const NEVER = ["sentence", "numbers", "rule", "rules", "perimeter", "unit", "sources", "source", "notes", "table", "order", "title_text", "credit_text", "dating"];
export function profileErrors(schema, profile, file = "profile.json") {
  const errs = [];
  for (const k of Object.keys(profile.composition || {})) if (NEVER.includes(k))
    errs.push(`${file}: composition.${k}: a charter never sets the ${k} of a figure: the sentence, numbers, rule, perimeter, unit, sources, notes and table do not depend on the charter`);
  return errs.concat(schemaErrors(schema, profile).map(e => `${file}: ${e}`));
}

// ---------- 2. Design Tokens, format module 2025.10 ----------
const TYPES = ["color", "dimension", "fontFamily", "fontWeight", "duration", "cubicBezier", "number", "strokeStyle", "border", "transition", "shadow", "gradient", "typography"];
const WEIGHT_NAMES = ["thin", "hairline", "extra-light", "ultra-light", "light", "normal", "regular", "book", "medium", "semi-bold", "demi-bold", "bold", "extra-bold", "ultra-bold", "black", "heavy", "extra-black", "ultra-black"];
export function tokenErrors(doc, file = "tokens.json", { warn = [] } = {}) {
  const errs = [];
  const walk = (node, path, type) => {
    if (!node || typeof node !== "object" || Array.isArray(node)) { errs.push(`${file}: ${path}: a group or token must be an object`); return; }
    const isToken = "$value" in node;
    const t = node.$type ?? type;
    if (node.$type && !TYPES.includes(node.$type)) errs.push(`${file}: ${path || "(root)"}: $type "${node.$type}" is not a type of the format (§8, §9)`);
    for (const k of Object.keys(node)) {
      if (k.startsWith("$")) {
        if (!["$value", "$type", "$description", "$extensions", "$deprecated", "$root", "$extends"].includes(k)) errs.push(`${file}: ${path}.${k}: unknown property`);
        continue;
      }
      if (/[{}.]/.test(k)) errs.push(`${file}: ${path ? path + "." : ""}${k}: a name may not contain { } or . (§5.1.1)`);
      if (isToken) { errs.push(`${file}: ${path}: a token cannot have children (§6.1)`); continue; }
      walk(node[k], path ? `${path}.${k}` : k, t);
    }
    if (!isToken) return;
    const v = node.$value;
    if (isRef(v)) return;                                    // checked once all names are known
    if (!t) { errs.push(`${file}: ${path}: no $type on the token or a parent group (§5.2.2)`); return; }
    if (t === "color") {
      if (typeof v === "string") warn.push(`${file}: ${path}: a colour written "${v}" is not the form of the format (an object with colorSpace and components, §8.1); FigDot reads it, other tools may not`);
      else if (!v || v.colorSpace == null || !Array.isArray(v.components)) errs.push(`${file}: ${path}: a colour is { colorSpace, components, alpha?, hex? } (§8.1)`);
      else {
        if (v.components.some(c => typeof c !== "number" || c < 0 || c > 1) && v.colorSpace === "srgb") errs.push(`${file}: ${path}: srgb components are numbers from 0 to 1`);
        if (v.hex != null && !/^#[0-9a-fA-F]{6}$/.test(v.hex)) errs.push(`${file}: ${path}: hex "${v.hex}" is not #rrggbb`);
        if (v.colorSpace === "srgb" && v.hex) {
          const back = "#" + v.components.map(c => Math.round(c * 255).toString(16).padStart(2, "0")).join("");
          if (back.toLowerCase() !== v.hex.toLowerCase()) errs.push(`${file}: ${path}: components give ${back}, hex says ${v.hex}`);
        }
        if (v.colorSpace !== "srgb" && !v.hex) warn.push(`${file}: ${path}: colorSpace ${v.colorSpace} without hex: FigDot reads sRGB only`);
      }
    } else if (t === "dimension") {
      if (!v || typeof v.value !== "number" || !["px", "rem"].includes(v.unit)) errs.push(`${file}: ${path}: a dimension is { value, unit: "px" | "rem" } (§8.2)`);
    } else if (t === "fontFamily") {
      if (!(typeof v === "string" || (Array.isArray(v) && v.length && v.every(x => typeof x === "string")))) errs.push(`${file}: ${path}: a font family is a string or a list of strings (§8.3)`);
      const css = node.$extensions?.[FIGDOT_EXT]?.css;
      if (css && Array.isArray(v)) {
        const names = css.split(",").map(s => s.trim().replace(/^["']|["']$/g, ""));
        if (JSON.stringify(names) !== JSON.stringify(v)) errs.push(`${file}: ${path}: the CSS stack kept in $extensions names other families than $value`);
      }
    } else if (t === "fontWeight") {
      if (!((typeof v === "number" && v >= 1 && v <= 1000) || WEIGHT_NAMES.includes(v))) errs.push(`${file}: ${path}: a font weight is a number from 1 to 1000 or a name (§8.4)`);
    } else if (t === "number") {
      if (typeof v !== "number") errs.push(`${file}: ${path}: a number (§8.7)`);
    }
  };
  walk(doc, "", undefined);
  // references resolve, and do not loop (§7.1.1, §7.2.3)
  const table = tokenTable(doc);
  for (const [p, tok] of table) if (isRef(tok.value)) {
    try { resolveRef(table, `{${p}}`); } catch (e) { errs.push(`${file}: ${p}: ${e.message}`); }
  }
  return errs;
}

// Every reference of a profile names a token of the (merged) tokens.
export function referenceErrors(profile, tokens, file = "profile.json") {
  const table = tokenTable(tokens), errs = [];
  const walk = (v, path) => {
    if (isRef(v)) { try { resolveRef(table, v); } catch (e) { errs.push(`${file}: ${path}: ${e.message}`); } return; }
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k);
  };
  walk({ style: profile.style, composition: profile.composition }, "");
  return errs;
}

// ---------- 3. capabilities ----------
export { THRESHOLDS } from "./derive.mjs";
const VISIONS = ["normal", "protan", "deutan", "tritan"];
const r2 = (x, lang = "fr") => fmtNum(x, lang);
const d1 = (x, lang) => fmtNum(x, lang, 1).replace(/[.,]0$/, "");   // un seuil : 4,5 ou 3

// Ce que les formes classées (matrice, carte) demandent à la rampe et au gris, mesuré sur une charte donnée.
function classedChecks(T, tokens, lang = "fr") {
  const r = x => r2(x, lang);
  const C = T.color, D = T.data, paper = C.paper, th = THRESHOLDS;
  const ramp = D.sequential;
  const rampL = ramp.map(c => lab(c)[0]);
  const falls = L => L.every((v, i) => i === 0 || v < L[i - 1]), monotone = falls(rampL) || (lab(paper)[0] < 50 && falls([...rampL].reverse()));   // on a dark ground the scale goes from dark to light
  const first = contrast(ramp[0], paper);
  const neighbours = [], close = [];
  for (let i = 1; i < ramp.length; i++) {
    const worst = Math.min(...VISIONS.map(k => dE(simulate(ramp[i - 1], k), simulate(ramp[i], k))));
    if (worst < th.step_difference) { close.push([i, i + 1]); neighbours.push(msg(lang, "check.neighbours_item", { i, j: i + 1, a: ramp[i - 1], b: ramp[i], gap: fmtNum(worst, lang, 1) })); }
  }
  const g = C.ink_4 ? contrast(C.ink_4, paper) : null;
  const greyOk = g != null && g >= th.grey[0] && g < th.grey[1];
  const greys = [];
  if (tokens) for (const [p, tok] of tokenTable(tokens)) if (tok.type === "color" && !isRef(tok.value)) {
    try { const h = colorHex(tok.value); const [, a, b] = lab(h); const c = contrast(h, paper);
      if (Math.hypot(a, b) < 8 && c >= th.grey[0] && c < th.grey[1]) greys.push(`${p} (${h}, ${r(c)}:1)`); } catch {}
  }
  const lo = th.grey[0], hi = d1(th.grey[1], lang);
  const greyWhy = greyOk ? null
    : g == null ? msg(lang, "check.grey_none", { lo, hi })
    : msg(lang, "check.grey_off", { ink4: C.ink_4, ratio: r(g), lo, hi })
      + (C.ink_3 ? msg(lang, "check.grey_ink3", { ink3: C.ink_3, ratio: r(contrast(C.ink_3, paper)) }) : "")
      + (tokens ? (greys.length ? msg(lang, "check.grey_tokens", { list: greys.join(", ") }) : msg(lang, "check.grey_no_tokens")) : "");
  const rampWhy = [];
  if (ramp.length < th.ramp_steps) rampWhy.push(msg(lang, "check.ramp_short", { n: ramp.length, need: th.ramp_steps }));
  if (!monotone) rampWhy.push(msg(lang, "check.ramp_unordered", { lum: rampL.map(v => v.toFixed(0)).join(", ") }));
  if (first < th.first_step) rampWhy.push(msg(lang, "check.ramp_first", { hex: ramp[0], ratio: r(first), need: d1(th.first_step, lang) }));
  const causes = [...(ramp.length < th.ramp_steps ? [{ code: "ramp_short" }] : []), ...(monotone ? [] : [{ code: "ramp_order", ramp }]), ...(first < th.first_step ? [{ code: "ramp_first" }] : []), ...(greyOk ? [] : [{ code: "grey" }])];
  return { ramp, monotone, first, g, causes, close, why: [...rampWhy, ...(greyWhy ? [greyWhy] : [])],
    warnings: neighbours.length ? [msg(lang, "check.neighbours", { list: neighbours.join(msg(lang, "derive.list_sep")) })] : [] };
}

// Le rapport de capacités d'une charte. Pour les formes classées (matrice, carte), la charte est d'abord COMPLÉTÉE de ce
// que FigDot sait dériver : rampe trop courte ou à première marche invisible, gris intermédiaire absent ou hors
// intervalle. La forme ne « ne se construit pas » que pour ce qui ne se dérive pas (rampe non ordonnée du clair au foncé).
// Chaque forme porte aussi ses causes en données (`causes`, une par phrase de `why`), ce que FigDot a complété (`completed`) et les marches trop
// proches (`close`) : de quoi regrouper les formes par cause sans relire les phrases.
export function capabilities(theme, { tokens, lang = "fr" } = {}) {
  const r2l = x => r2(x, lang), S = (k, p) => msg(lang, k, p);
  const T = theme, C = T.color, D = T.data, paper = C.paper, th = THRESHOLDS;
  const facts = [];
  const own = classedChecks(T, tokens, lang);
  const ramp = own.ramp, first = own.first, g = own.g, monotone = own.monotone;

  const text = Object.entries(T.figure.text).map(([k, role]) => [k, role, contrast(C[role], paper)]).filter(([, , c]) => c < th.text);
  const hi = contrast(D.highlight, paper);
  const barsWhy = [], barsCauses = [];
  if (hi < th.graphic) { barsWhy.push(S("check.highlight", { hex: D.highlight, ratio: r2l(hi), need: th.graphic })); barsCauses.push({ code: "highlight", hex: D.highlight, ratio: hi, need: th.graphic }); }
  const kindLabel = k => S(k === "label" ? "check.kind_label" : k === "value" ? "check.kind_value" : "check.kind_small");
  const textLine = ([k, role, c]) => S("check.text_ink", { kind: kindLabel(k), role, ratio: r2l(c), need: d1(th.text, lang) });
  const textWhy = text.map(textLine);
  for (const t of text) barsWhy.push(textLine(t));
  const textCauses = text.map(([kind, role, ratio]) => ({ code: "text", kind, role, hex: C[role], ratio, need: th.text }));
  barsCauses.push(...textCauses);

  const status = (why, warn = [], derived = []) => S(why.length ? "check.status_blocked" : warn.length || derived.length ? "check.status_warn" : "check.status_builds");
  const classed = form => {
    const done = completeTheme(T, form, lang), c = classedChecks(done.theme, tokens, lang);
    for (const x of c.causes) if (x.code === "ramp_order") Object.assign(x, { ramp: D.sequential, hidden: monotone });
    return { classed: c, derived: done.derived, theme: done.theme };
  };
  // ce que la charte complétée a de plus que la charte : le gris intermédiaire, la rampe
  const completed = t => [...(t.color.ink_4 !== C.ink_4 ? [{ code: "grey", hex: t.color.ink_4 }] : []), ...(t.data.sequential.join() !== D.sequential.join() ? [{ code: "ramp", colors: t.data.sequential }] : [])];
  const mat = classed("matrice"), car = classed("carte");
  // les formes à traits du catalogue (pentes, étendue, nuage, frise). Elles demandent ce que demandent les
  // barres (mise en avant, encres) et un gris intermédiaire pour leurs traits secondaires, que FigDot dérive.
  const traced = (form, key) => {
    const carries = S(key);
    const done = completeTheme(T, form, lang), g2 = done.theme.color.ink_4 ? contrast(done.theme.color.ink_4, paper) : null;
    const why = [...barsWhy, ...(g2 == null || g2 < th.grey[0] || g2 >= th.grey[1] ? [S("check.grey_missing_short")] : [])];
    return { form, engine: true, status: status(why, [], done.derived), why, causes: [...barsCauses, ...(why.length > barsWhy.length ? [{ code: "grey" }] : [])], derived: done.derived, completed: completed(done.theme), carries, cannot: [] };
  };
  const forms = [
    { form: "barres", engine: true, status: status(barsWhy), why: barsWhy, causes: barsCauses, carries: S("carries.bars"), cannot: S("cannot.bars") },
    { form: "matrice", engine: true, status: status(mat.classed.why, mat.classed.warnings, mat.derived), why: mat.classed.why, causes: mat.classed.causes, close: mat.classed.close, completed: completed(mat.theme), warnings: mat.classed.warnings, derived: mat.derived,
      carries: S("carries.matrix", { n: mat.theme.data.sequential.length, derived: mat.derived.length > 0, div: D.diverging.length }), cannot: [] },
    { form: "carte", engine: true, status: status(car.classed.why, car.classed.warnings, car.derived), why: car.classed.why, causes: car.classed.causes, close: car.classed.close, completed: completed(car.theme), warnings: car.classed.warnings, derived: car.derived,
      carries: S("carries.map", { n: car.theme.data.sequential.length, derived: car.derived.length > 0 }), cannot: S("cannot.map") },
    traced("pentes", "carries.slopes"),
    traced("étendue", "carries.range"),
    traced("nuage", "carries.scatter"),
    traced("frise", "carries.timeline"),
    traced("essaim", "carries.swarm"),
    traced("radar", "carries.radar"),
    traced("chaîne", "carries.chain"),
    traced("série temporelle", "carries.timeseries"),
    traced("camembert", "carries.pie"),
    traced("hémicycle", "carries.seats"),
    traced("cascade", "carries.waterfall"),
    traced("double axe", "carries.dual_axis"),
    traced("carte à symboles", "carries.symbol_map"),
    traced("flux", "carries.flow"),
    // les barres empilées demandent ce que demandent les barres ; la classe inconnue prend le style « non mesuré » de la charte
    { form: "barres empilées", engine: true, status: status(barsWhy), why: barsWhy, causes: barsCauses, carries: S("carries.stacked"), cannot: S("cannot.stacked") },
    // le tableau de texte ne demande que les encres des textes
    { form: "tableau", engine: true, status: status(textWhy), why: textWhy, causes: textCauses, carries: S("carries.table"), cannot: S("cannot.table") },
    { form: "figure sur mesure", engine: false, status: S("check.status_builds"), why: [], carries: S("carries.custom"), cannot: S("cannot.custom") },
  ];
  facts.push(S("check.fact_ramp", { n: ramp.length, first: r2l(first), unordered: monotone ? "" : S("check.fact_unordered") }));
  facts.push(S("check.fact_grey", { value: g == null ? S("check.fact_grey_absent") : S("check.fact_grey_value", { hex: C.ink_4, ratio: r2l(g) }) }));
  facts.push(S("check.fact_palette", { cat: D.categorical.length, div: D.diverging.length }));
  // les rôles de couleur du bloc « drawing » d'un export (barres, barres empilées, essaim), déclarés par la charte (style.data.roles) ;
  // un rôle complété par FigDot est un avertissement de dérivation, dit ici
  const rolesDerived = T.roles_derived || [];
  facts.push(rolesDerived.length
    ? S("check.fact_roles_derived", { n: DRAWING_ROLES.length - rolesDerived.length, total: DRAWING_ROLES.length, list: rolesDerived.join(S("derive.list_sep")) })
    : S("check.fact_roles_declared", { total: DRAWING_ROLES.length, list: DRAWING_ROLES.map(r => `${r} ${r === "hollow" ? `${D.roles.hollow.fill}/${D.roles.hollow.stroke}` : D.roles[r]}`).join(", ") }));
  return { forms, facts, paper, thresholds: th, roles_derived: rolesDerived };
}

// ---------- une figure ne se publie pas sous une charte qui ne peut pas la porter ----------
// Une figure déclarative a la capacité de sa forme (barres, matrice) ; une figure sur mesure la
// déclare, si elle veut être contrôlée, par `"capability"` dans figure.json (« carte », « figure sur
// mesure »…). Sans déclaration, le moteur n'en sait rien : la figure reste refusée par son propre
// dessin quand la charte lui manque (palette trop courte), jamais par ce verdict.
export const CAPABILITIES = ["barres", "matrice", "carte", "pentes", "étendue", "nuage", "frise", "essaim", "flux", "radar", "barres empilées", "tableau", "chaîne", "série temporelle", "camembert", "hémicycle", "cascade", "double axe", "carte à symboles", "figure sur mesure"];

// La capacité que demande une forme déclarative, d'après son spec. Une matrice peint ses classes avec la rampe
// séquentielle de la charte, sauf si son spec nomme la palette divergente : elle ne dépend alors pas de la rampe.
// chaque forme du registre déclare la sienne (shapes/registry.mjs).
export const capabilityOfSpec = (spec, shapes = BASE) => shapes[spec?.kind]?.capability(spec) ?? null;

export function capabilityNeeded(meta, spec, shapes = BASE, lang = "fr") {
  const c = meta?.capability ?? capabilityOfSpec(spec, shapes);
  if (c != null && !CAPABILITIES.includes(c)) throw new Error(msg(lang, "verdict.unknown_capability", { cap: c, list: CAPABILITIES.join(", ") }));
  return c;
}

// Le verdict d'une charte pour une capacité, d'après le rapport de capacités (mêmes seuils). `state` est
// l'état de revue de la figure : publiée, elle est refusée ; sinon (brouillon) elle se construit, avec l'avertissement.
export function verdict(theme, capability, { state = "draft", title = null, tokens, lang = "fr" } = {}) {
  if (!capability) return { refuse: false, warnings: [], why: [] };
  const S = (k, p) => msg(lang, k, p);
  const form = capabilities(theme, { tokens, lang }).forms.find(f => f.form === capability);
  const what = title ? S("verdict.what_titled", { title, cap: capability }) : S("verdict.what_plain", { cap: capability });
  // la nuit servie sur les pages (déclarée, déduite et validée, ou le papier déjà sombre) : ses contrôles s'ajoutent (night-check.mjs)
  const ns = nightState(theme), nights = ns.served || ns.how === "already" ? nightChecks(theme, { lang }) : [];
  const why = [...form.why, ...nights.filter(c => c.level === "error").map(c => c.say)], notes = [...(form.warnings || []), ...nights.filter(c => c.level === "warning").map(c => c.say)], derived = form.derived || [];
  const blocked = why.length > 0;   // « ne se construit pas » : au moins une raison
  const head = S("verdict.head", { name: theme.name, what });
  const sep = S("derive.list_sep"), joined = why.join(sep);
  const refuse = blocked && state === "published";
  return {
    capability, why, refuse,
    message: blocked ? S("verdict.blocked", { head, why: joined }) : null,
    warnings: [
      ...(blocked && !refuse ? [S("verdict.blocked_draft", { head, why: joined })] : []),
      // ce que FigDot a dérivé pour que la forme se construise, dit à chaque fois
      ...(derived.length ? [S("verdict.completed", { name: theme.name, what, list: derived.join(sep) })] : []),
      ...(notes.length ? [S("verdict.notes", { name: theme.name, list: notes.join(sep) })] : []),
    ],
  };
}
