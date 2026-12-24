// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// La nuit d'une charte, sur les pages : celle que la charte déclare (style.dark) ; sinon celle que FigDot déduit (darkOf), seulement si l'auteur
// l'a vue et validée pour cette charte telle qu'elle est ; sinon aucune, et la figure garde son papier clair la nuit.
// La validation est une empreinte (nightPrint) de ce dont la nuit déduite dépend : quand la charte change, l'empreinte change, la validation tombe.
// Une charte de fichiers la garde à côté d'elle (night.json : { "validated": "<empreinte>" }), une charte de l'application dans sa version.
import { darkOf } from "./output/tone.mjs";

export const NIGHT_FILE = "night.json";
// une empreinte de 64 chiffres hexadécimaux, sans module de Node (le module sert aussi dans un navigateur, au widget de Grist) : quatre passes de
// cyrb53, chacune avec sa graine. Ce n'est pas une signature : elle dit seulement si la charte est encore celle qu'on a vue
const cyrb = (str, seed) => { let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0"); };
export const nightPrint = T => { const s = JSON.stringify([T.color, T.data, T.title ?? null, T.dark ?? null]); return [1, 2, 3, 4].map(k => cyrb(s, k)).join(""); };
// how : « declared » (style.dark), « worked out » (déduite), « already » (le papier est déjà sombre : la charte est sa propre nuit)
// served : la nuit est servie sur les pages ; validated : pour une nuit déduite, l'auteur l'a validée telle qu'elle est
export function nightState(T, validated = T?.night_validated ?? null) {
  const d = darkOf(T), how = d.how === "charter" ? "declared" : d.how;
  const ok = how === "worked out" ? validated === nightPrint(T) : true;
  return { how, validated: how === "worked out" ? ok : null, served: how !== "already" && ok, theme: d.theme, print: nightPrint(T), stale: how === "worked out" && !!validated && !ok };
}
// le thème de nuit servi, ou null
export const servedNight = T => { const s = nightState(T); return s.served ? s.theme : null; };
// la nuit d'une figure : celle de sa charte, sauf quand son auteur l'a désactivée ("night": false dans figure.json) ; elle reste alors de jour partout
export const nightOff = meta => meta?.night === false;
export const figureNight = (meta, T) => (nightOff(meta) ? null : servedNight(T));
// [server only
// en mots, pour le connecteur et l'application
export const nightWords = s => (s.how === "already" ? "The design system's paper is already dark: it is its own night."
  : s.how === "declared" ? "Night: declared by the design system (style.dark). Figures on pages follow the reader's mode."
  : s.validated ? "Night: worked out by FigDot and validated for this version. Figures on pages follow the reader's mode."
  : s.stale ? "Night: worked out by FigDot; the validation was given to an earlier version and fell when the design system changed. Until it is validated again, figures stay on their light paper at night."
  : "Night: worked out by FigDot, not validated. Until it is, figures stay on their light paper at night, with a hairline.");
// server only]
