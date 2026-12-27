// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// The language of a collection. A collection declares its locale in
// collection.json ("locale": "fr", or { "lang": "fr", "labels": { ... } }); the
// engine then writes every frame label, every number and every date in it.
// Without a declared locale nothing changes: English labels, en-US numbers, ISO
// dates, exactly as in the first version.
//
// One function writes every number the engine prints (formatNumber): the
// helpers fmtN and fillTemplate, the values at the end of bars, the values in
// matrix cells. Formatting only: nothing here counts, filters or divides.


export const LABELS = {
  en: {
    unit: "Unit", option: "Option", perimeter: "Perimeter", source: "Source", sources: "Sources",
    as_of: "Data as of {date}.", undated: "Date of the data not recorded.",
    some_undated: "Some of what is shown is not dated.", source_undated: "date not recorded",
    not_measured: "not measured", and: "and",
    rise: "Rise", fall: "Fall", same_scale: "Same scale, {min} to {max}, in every panel", own_scale: "Each panel has its own scale: compare their shapes, not their heights.",
    more_rows: "{n} more rows in the data file.", target_source: "Target: {source}.",
    n_of: "{label}, n = {n}", n_only: "n = {n}", median: "median", quartiles: "quartiles", box_whiskers: "Whiskers: 1.5 × interquartile range; rings: values beyond", violin_method: "Gaussian kernel, Silverman bandwidth; stroke: median", bars_fold: "A full line is worth {n}; beyond it, the bar folds. The pale links stand for nothing.", class_width: ", classes of {w}", per_unit: ", count per unit", at_or_below: "Share at or below each value", density_method: "Gaussian kernel, Silverman bandwidth; each curve stops at its lowest and its highest value. The higher the curve, the more values there are.", stroke_median: "Stroke: median.", cumulative_method: "At each value, the share of the group at or below it; no smoothing.", quantile_method: "{n} dots stand for all the possible results: each one is {share}% of the chances.", dots_beyond: "{k} in {n}", classes_made: "Classes of equal width, by the Freedman-Diaconis rule.", box_points: "Whisker: 1.5 × interquartile range; each dot: one value", points_hidden: "{share}% of the {n} points lie on others. Make them see-through, or draw each measure as density curves.", box_humps: "{names}: the values gather in two places or more, and a box hides it. Show the values on the boxes, or draw violins or a ridgeline.", trend_note: "Linear fit (least squares), {n} points, no extrapolation beyond the data.", worked_names: "Average|Median|Trend|Moving average", mean_note: "{label}: mean of the {n} values shown, each counting the same; worked out by FigDot.", median_note: "{label}: median of the {n} values shown; worked out by FigDot.", moving_note: "{label}: mean of each value and the {k} before it; worked out by FigDot.", worked_gap: "None where a date has no value.", trend_line_note: "{label}: straight line through the {n} values shown (least squares), not drawn beyond them; worked out by FigDot.", trend_slope: "slope {s}", band_of: "{label}: {method}", waffle_note: "One square per hundredth; shares rounded by the largest remainder, so that they make 100.", not_written: "Not written for lack of room: {list}.", bump_note: "A rank hides the gap: a close second is drawn as far as a distant one.", cal_missing: "Not measured", cal_hatch: "Hatched days were not measured.", tile_note: "A tile map: each area is one square of the same size; positions are approximate.", tile_grid: "Grid: {title}, from {source}, made on {date}.", dorling_note: "Circles are moved to avoid overlap: positions are approximate.",
    unlabelled_one: "{n} label not shown", unlabelled_other: "{n} labels not shown",
    thin_links_one: "{n} link too thin to draw to scale, drawn as a fine line", thin_links_other: "{n} links too thin to draw to scale, drawn as fine lines",
    radar_axis: "{axis}: from {min} (centre) to {max} (edge)", radar_axis_reversed: "{axis}: from {min} (edge) to {max} (centre), reversed", radar_log: ", logarithmic scale",
    licence: "Licence", licence_unknown: "not recorded",
    stacked_moved_one: "{n} segment too narrow for its label: {list}.", stacked_moved_other: "{n} segments too narrow for their label: {list}.",
    py_scale: "Both sides have the same scale.", py_missing: "{n} values are not known: their bar is missing.", mosaic_unit: "share of each row, in %", mosaic_note: "The height of a row is its share of the whole; the width of a colour, its share of the row.",
    dot_one: "One dot: {n}", dot_note: "Dots are placed at random inside each area: they do not say where.", dot_small: "Areas with too few to make one dot: {n}.",
    dv_sides: "Left of the line: {left}. Right of it: {right}.", dv_middle: "“{name}” lies across the middle line: it counts on neither side.", dv_apart: "“{name}” is set apart at the right, on the same scale: it counts on neither side.",
    stacked_rounded: "Shares are rounded: those of a bar may not add up to exactly 100%.",
    chain_empty: "no public source",
    source_covers: "Columns: {columns}", source_files_one: "{n} file", source_files_other: "{n} files", definitions: "Definitions", details: "Details", source_addresses_one: "{n} address", source_addresses_other: "{n} addresses", source_reading_undated: "reading date not recorded",
    stacked_band: "The last bar shares out the same total, {total}, by {criterion}; it is drawn at its own scale, not at the scale of the bars above.",
    source_access_undated: "Date of access not recorded.", no_public_address: "no public address", source_links: "Links: {n} addresses, listed on the figure page.", source_links_one: "Links: {n} address, listed on the figure page.",
    per_class: "{what} in each class", per_area: "Areas in each class", per_day: "Days in each class", per_cell: "Cells in each class",
    full_figure: "Full figure, data and sources:", badge: "See in FigDot", figure_number: "Figure {n}",
    frozen: "Retrieved", frozen_on: "Retrieved {date}.",
    total: "Total", seats_total: "seats", sm_overlap: "{n} circles overlap a larger one: the smaller circles are drawn on top, each with an edge in the background colour.", sm_overlap_one: "One circle overlaps a larger one: the smaller is drawn on top, with an edge in the background colour.", sm_area: "{what} (area of the circle)", wf_level: "Level", wf_up: "Rise", wf_down: "Fall", ts_missing: "No value for {list}.", ts_missing_of: "{label}: no value for {list}.", ts_missing_stack: "No stack for {list}: a part was not measured.", ts_more: "{n} more",
    title_key_said: "In the title, “{words}” stands for the series {series}.", annotation_note: "{n}. {text}", annotation_said: "Note on {anchor}: {text}.", mark_said: "Mark: {label} ({at}).", band_said: "Band: {label} (from {from} to {to}).", box_said: "Box drawn by the author: {label}.", circle_said: "Circled by the author: {row}.", circle_grid_note: "The area of each circle is proportional to its value.", st_note: "On the page, a click on a heading sorts the rows.", st_up: "Above zero", st_down: "Below zero", st_sort_up: "Sort up", st_sort_down: "Sort down", st_sort_az: "Sort A to Z", st_sort_za: "Sort Z to A", st_help: "Click a heading to sort: A to Z, smallest first, largest first. Works without script.",
    ts_g_lines: "The lines", ts_g_areas: "The areas", ts_g_marks: "The marks", ts_dotted: "Dotted: between two records", ts_above: "{name} above", ts_above_by: "{what}, by {date} at the latest",
    ts_gap_band: "Grey band: no record between {a} and {b}; a crossing that no source dates is not drawn", ts_cross: "The two lines cross between {a} and {b} (drawn in a straight line between the two dates).",
    ts_cross_gap: "Crossing somewhere between {a} and {b}", ts_cross_gap_note: "The order of the two lines changes between {a} and {b}, with no record in between: the crossing is not drawn.", ts_records: "Records: {list} only.",
    loc_flow: "Flow, from origin to destination", loc_flow_value: "Flow of {value}",
    loc_route: "Highlighted road", loc_exit: "To {place}", loc_zoom: "{name}, magnified ×{k}", loc_zoom_bare: "Magnified ×{k}", loc_marks: "Key places", loc_outline: "Buildings",
    signs: "Known line|Approximate line|Presumed line|Established|Partial|Claimed, not verified|Symbols", loc_zone: "{name} ({source}, as of {date})", loc_zone_said: "{name}: {source}, as of {date}", loc_zones_said: "Zones and their sources: {list}.", loc_zones_named: "Zone, named on the map", loc_traced: "author's tracing", loc_zone_note: "Zones are data: they go with the download, with their source and date.", loc_zone_traced: "{name}: author's tracing, reviewed like data.", loc_zone_no_source: "the zone « {name} » has no source: a zone is data, it says where it comes from", loc_zone_no_date: "the zone « {name} » has no date: a zone says when it was true",
    loc_where: "Where is it?", tile_grid_auto: "Grid computed from the figure’s own outlines: each area takes the free square nearest its centre.", carto_legend: "Area in proportion to the value", carto_none: "No value: drawn at the mean density", boundaries: "Boundaries", boundaries_since: "since {date}", squares_note: "One square per area, its surface in proportion to the value; positions are approximate.", squares_zero: "Not drawn, value of zero: {n}.", carto_note: "Each area is redrawn in proportion to its value, its neighbours kept (cartogram); {error} % of the surface is still out of place.", loc_block_zones: "Zones", loc_block_moves: "Movements", loc_block_places: "Places", loc_block_base: "Base map", loc_close: "Close", loc_open: "Where is it? {area}, enlarged", loc_inset: "Inset: {source}.", loc_osm: "Background and places: © OpenStreetMap contributors, ODbL, data of {date}.", loc_ign: "Background: IGN, BD TOPO (Géoplateforme, Licence Ouverte 2.0), extract of {date}.", loc_official: "Outlines: {source}.", loc_mainroad: "Main road", loc_equator: "Equator", loc_track_main: "Main track", loc_track: "Track", loc_contours50: "Contour line, every 50 m", loc_lake_name: "Lake {name}", loc_contours: "Contour line, every 10 m (every 50 m, bolder)", loc_contours_step: "Contour line, every {step} m", loc_relief: "Rough ground (relief)", loc_peak: "Summit, with its height", loc_tree_row: "Row of trees", loc_tracks_said: "The tracks and their sources: {list}.", loc_icon_entrance: "Entrance", loc_icon_lodge: "Lodge", loc_icon_camp: "Camp", loc_icon_viewpoint: "Viewpoint", loc_smooth: "Outlines simplified and smoothed for legibility: the shapes are not exact.", loc_renamed: "Town names updated: {names}.",
    loc_main: "Main road", loc_street: "Street", loc_minor: "Lane or track", loc_path: "Path", loc_rail: "Railway", loc_building: "Buildings", loc_mass: "Built-up area", loc_green: "Fields and meadows", loc_forest: "Woods", loc_lake: "Water", loc_water: "River or stream",
    loc_simplified: "Simplified map: buildings merged into built-up areas, minor roads and paths left out.", loc_no_paths: "At this scale, paths are left out.", loc_closed: "Closed", loc_thinned: "At this size, only the main lines of the ground are drawn.", loc_moved: "{n} symbols were moved slightly so as not to overlap.", loc_moved_one: "One symbol was moved slightly so as not to overlap another.",
    ts_column_day: "One column per day.", ts_column_month: "One column per month.", ts_column_quarter: "One column per quarter.", ts_column_year: "One column per year.",
  },
  fr: {
    unit: "Unité", option: "Option", perimeter: "Périmètre", source: "Source", sources: "Sources",
    as_of: "Données au {date}.", as_of_period: "Données de {date}.", undated: "Date des données non relevée.",
    some_undated: "Une partie de ce qui est montré n’est pas datée.", source_undated: "date non relevée",
    not_measured: "non mesuré", and: "et",
    rise: "Hausse", fall: "Baisse", same_scale: "Même échelle, de {min} à {max}, dans chaque panneau", own_scale: "Chaque panneau a sa propre échelle : comparez leurs formes, pas leurs hauteurs.",
    more_rows: "{n} lignes de plus dans le fichier des données.", target_source: "Cible : {source}.",
    n_of: "{label}, n = {n}", n_only: "n = {n}", median: "médiane", quartiles: "quartiles", box_whiskers: "Moustaches : 1,5 × écart interquartile ; anneaux : valeurs au-delà", violin_method: "Noyau gaussien, fenêtre de Silverman ; trait : médiane", bars_fold: "Une ligne pleine vaut {n} ; au-delà, la barre se replie. Les raccords clairs ne comptent pas.", class_width: ", classes de {w}", per_unit: ", effectif par unité", at_or_below: "Part à cette valeur ou en dessous", density_method: "Noyau gaussien, fenêtre de Silverman ; chaque courbe s'arrête à sa plus petite et à sa plus grande valeur. Plus la courbe est haute, plus il y a de valeurs.", stroke_median: "Trait : médiane.", cumulative_method: "À chaque valeur, la part du groupe à cette valeur ou en dessous ; sans lissage.", quantile_method: "{n} points résument tous les résultats possibles : chacun vaut {share} % des chances.", dots_beyond: "{k} sur {n}", classes_made: "Classes de même largeur, par la règle de Freedman-Diaconis.", box_points: "Moustache : 1,5 × écart interquartile ; chaque point : une valeur", points_hidden: "{share} % des {n} points en recouvrent d'autres. Rendez-les transparents, ou dessinez chaque mesure en courbes de densité.", box_humps: "{names} : les valeurs se rassemblent en deux endroits ou plus, et une boîte le cache. Montrez les valeurs sur les boîtes, ou dessinez des violons ou des crêtes.", trend_note: "Droite des moindres carrés, {n} points, aucun prolongement au-delà des données.", worked_names: "Moyenne|Médiane|Tendance|Moyenne mobile", mean_note: "{label} : moyenne des {n} valeurs montrées, chacune comptant autant ; calcul de FigDot.", median_note: "{label} : médiane des {n} valeurs montrées ; calcul de FigDot.", moving_note: "{label} : moyenne de chaque valeur et des {k} précédentes ; calcul de FigDot.", worked_gap: "Aucune là où une date n’a pas de valeur.", trend_line_note: "{label} : droite passant par les {n} valeurs montrées (moindres carrés), sans prolongement ; calcul de FigDot.", trend_slope: "pente {s}", band_of: "{label} : {method}", waffle_note: "Un carré par centième ; parts arrondies au plus fort reste, pour faire 100.", not_written: "Non écrits faute de place : {list}.", bump_note: "Un rang cache l'écart : un second de près est dessiné aussi loin qu'un second de loin.", cal_missing: "Non mesuré", cal_hatch: "Les jours hachurés n'ont pas été mesurés.", tile_note: "Carte en tuiles : chaque aire est un carré de même taille ; les positions sont approchées.", tile_grid: "Grille : {title}, d'après {source}, faite le {date}.", dorling_note: "Les cercles sont écartés pour ne pas se chevaucher : les positions sont approchées.",
    unlabelled_one: "{n} étiquette non affichée", unlabelled_other: "{n} étiquettes non affichées",
    thin_links_one: "{n} lien trop fin pour être dessiné à l’échelle, tracé au trait fin", thin_links_other: "{n} liens trop fins pour être dessinés à l’échelle, tracés au trait fin",
    radar_axis: "{axis} : de {min} (centre) à {max} (bord)", radar_axis_reversed: "{axis} : de {min} (bord) à {max} (centre), sens inversé", radar_log: ", échelle logarithmique",
    licence: "Licence", licence_unknown: "non relevée",
    stacked_moved_one: "{n} segment trop étroit pour son étiquette : {list}.", stacked_moved_other: "{n} segments trop étroits pour leur étiquette : {list}.",
    py_scale: "Les deux côtés ont la même échelle.", py_missing: "{n} valeurs ne sont pas connues : leur barre manque.", mosaic_unit: "part de chaque rangée, en %", mosaic_note: "La hauteur d'une rangée est sa part du tout ; la largeur d'une couleur, sa part de la rangée.",
    dot_one: "Un point : {n}", dot_note: "Les points sont placés au hasard dans chaque zone : ils ne disent pas où exactement.", dot_small: "Zones trop peu fournies pour un point : {n}.",
    dv_sides: "À gauche du trait : {left}. À droite : {right}.", dv_middle: "« {name} » est à cheval sur le trait du milieu : compté d'aucun côté.", dv_apart: "« {name} » est mis à part, à droite, à la même échelle : compté d'aucun côté.",
    stacked_rounded: "Les parts sont arrondies : celles d'une barre peuvent ne pas faire exactement 100 %.",
    chain_empty: "aucune source publique",
    source_covers: "Colonnes : {columns}", source_files_one: "{n} fichier", source_files_other: "{n} fichiers", definitions: "Définitions", details: "Détails", source_addresses_one: "{n} adresse", source_addresses_other: "{n} adresses", source_reading_undated: "date de lecture non relevée",
    stacked_band: "La dernière barre répartit le même total, {total}, selon {criterion} ; elle est dessinée à sa propre échelle, pas à celle des barres du dessus.",
    source_access_undated: "Date de consultation non conservée.", no_public_address: "sans adresse publique", source_links: "Liens : {n} adresses, listées sur la page de la figure.", source_links_one: "Liens : {n} adresse, listée sur la page de la figure.",
    per_class: "{what} par classe", per_area: "Zones par classe", per_day: "Jours par classe", per_cell: "Cases par classe",
    full_figure: "Figure complète, données et sources :", badge: "Voir dans FigDot", figure_number: "Figure {n}",
    frozen: "Consultées le", frozen_single: "Consultée le", frozen_on: "Consultée le {date}.",
    total: "Total", seats_total: "sièges", sm_overlap: "{n} cercles en chevauchent un plus grand : les plus petits sont tracés par-dessus, cernés du fond.", sm_overlap_one: "Un cercle en chevauche un plus grand : le plus petit est tracé par-dessus, cerné du fond.", sm_area: "{what} (surface du cercle)", wf_level: "Niveau", wf_up: "Hausse", wf_down: "Baisse", ts_missing: "Pas de valeur pour {list}.", ts_missing_of: "{label} : pas de valeur pour {list}.", ts_missing_stack: "Pas de pile pour {list} : une part n’a pas été mesurée.", ts_more: "{n} de plus",
    title_key_said: "Dans le titre, « {words} » désigne la série {series}.", annotation_note: "{n}. {text}", annotation_said: "Note sur {anchor} : {text}.", mark_said: "Repère : {label} ({at}).", box_said: "Encadré de l’auteur : {label}.", circle_said: "Entouré par l’auteur : {row}.", circle_grid_note: "L’aire de chaque cercle est proportionnelle à sa valeur.", st_note: "Sur la page, un clic sur un en-tête trie les lignes.", st_up: "Au-dessus de zéro", st_down: "Au-dessous de zéro", st_sort_up: "Trier par ordre croissant", st_sort_down: "Trier par ordre décroissant", st_sort_az: "Trier de A à Z", st_sort_za: "Trier de Z à A", st_help: "Un clic sur un en-tête trie : de A à Z, du plus petit au plus grand, du plus grand au plus petit. Sans script.", band_said: "Plage : {label} (de {from} à {to}).",
    ts_g_lines: "Les courbes", ts_g_areas: "Les aires", ts_g_marks: "Les repères", ts_dotted: "Pointillé : entre deux relevés", ts_above: "{name} au-dessus", ts_above_by: "{what}, au plus tard en {date}",
    ts_gap_band: "Zone grise : aucun relevé entre {a} et {b} ; un croisement qu’aucune source ne date n’est pas dessiné", ts_cross: "Les deux courbes se croisent entre {a} et {b} (tracé en ligne droite entre les deux dates).",
    ts_cross_gap: "Croisement quelque part entre {a} et {b}", ts_cross_gap_note: "L’ordre des deux courbes change entre {a} et {b}, sans relevé entre les deux : le croisement n’est pas dessiné.", ts_records: "Relevés : {list} seulement.",
    loc_flow: "Flux, de l’origine à la destination", loc_flow_value: "Flux de {value}",
    loc_route: "Route mise en valeur", loc_exit: "Vers {place}", loc_zoom: "{name}, agrandi ×{k}", loc_zoom_bare: "Agrandi ×{k}", loc_marks: "Repères", loc_outline: "Bâtiments",
    signs: "Tracé connu|Tracé approximatif|Tracé présumé|Établi|Partiel|Revendiqué, non vérifié|Symboles", loc_zone: "{name} ({source}, situation au {date})", loc_zone_said: "{name} : {source}, situation au {date}", loc_zones_said: "Les zones et leurs sources : {list}.", loc_zones_named: "Zone, nommée sur la carte", loc_traced: "tracé de l’auteur", loc_zone_note: "Les zones sont des données : elles partent avec le téléchargement, avec leur source et leur date.", loc_zone_traced: "{name} : tracé de l’auteur, relu comme une donnée.", loc_zone_no_source: "la zone « {name} » n’a pas de source : une zone est une donnée, elle dit d’où elle vient", loc_zone_no_date: "la zone « {name} » n’a pas de date : une zone dit quand elle était vraie",
    loc_where: "Où est-ce ?", tile_grid_auto: "Grille calculée sur les contours de la figure : chaque aire prend la case libre la plus proche de son centre.", carto_legend: "Surface à la mesure de la valeur", carto_none: "Sans valeur : dessinée à la densité moyenne", boundaries: "Limites", boundaries_since: "depuis {date}", squares_note: "Un carré par aire, sa surface à la mesure de la valeur ; les positions sont approchées.", squares_zero: "Non dessinées, valeur nulle : {n}.", carto_note: "Chaque aire est redessinée à la mesure de sa valeur, ses voisines gardées (anamorphose) ; {error} % de la surface reste mal placée.", loc_block_zones: "Zones", loc_block_moves: "Déplacements", loc_block_places: "Lieux", loc_block_base: "Fond de carte", loc_close: "Fermer", loc_open: "Où est-ce ? {area}, agrandi", loc_inset: "Encart : {source}.", loc_osm: "Fond et lieux : © les contributeurs d’OpenStreetMap, ODbL, données du {date}.", loc_ign: "Fond : IGN, BD TOPO (Géoplateforme, Licence Ouverte 2.0), extrait du {date}.", loc_official: "Contours : {source}.", loc_mainroad: "Route principale", loc_equator: "Équateur", loc_track_main: "Piste principale", loc_track: "Piste", loc_contours50: "Courbe de niveau, tous les 50 m", loc_lake_name: "Lac {name}", loc_contours: "Courbe de niveau, tous les 10 m (tous les 50 m, plus marquée)", loc_contours_step: "Courbe de niveau, tous les {step} m", loc_relief: "Terrain accidenté (relief)", loc_peak: "Sommet, et son altitude", loc_tree_row: "Alignement d’arbres", loc_tracks_said: "Les pistes et leurs sources : {list}.", loc_icon_entrance: "Entrée", loc_icon_lodge: "Hébergement", loc_icon_camp: "Camp", loc_icon_viewpoint: "Point de vue", loc_smooth: "Contours simplifiés et adoucis pour la lecture : les formes ne sont pas exactes.", loc_renamed: "Noms de villes mis à jour : {names}.",
    loc_main: "Route principale", loc_street: "Rue", loc_minor: "Chemin carrossable", loc_path: "Sentier", loc_rail: "Voie ferrée", loc_building: "Bâtiments", loc_mass: "Zone bâtie", loc_green: "Prés et cultures", loc_forest: "Bois", loc_lake: "Plan d’eau", loc_water: "Rivière ou ruisseau",
    loc_simplified: "Carte simplifiée : le bâti fondu en zones, les petites routes et les sentiers omis.", loc_no_paths: "À cette échelle, les sentiers sont omis.", loc_closed: "Fermé", loc_thinned: "À cette taille, seules les grandes lignes du fond sont dessinées.", loc_moved: "{n} pictogrammes ont été un peu écartés pour ne pas se chevaucher.", loc_moved_one: "Un pictogramme a été un peu écarté pour ne pas en chevaucher un autre.",
    ts_column_day: "Une colonne par jour.", ts_column_month: "Une colonne par mois.", ts_column_quarter: "Une colonne par trimestre.", ts_column_year: "Une colonne par année.",
  },
};
const NUMBERS = { en: "en-US", fr: "fr-FR" };
const MONTHS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
  "septembre", "octobre", "novembre", "décembre"];

const NBSP = " ", NNBSP = " ";

// French typography, applied to every visible text of a "fr" collection: a
// no-break space before the colon, a narrow no-break space before ; ! ? % and
// inside « », a typographic apostrophe. Only spaces already written are made
// unbreakable: "14:30" or a URL are left alone.
const typoFr = s => String(s)
  .replace(/'/g, "’")
  .replace(/[   ]+:/g, NBSP + ":")
  .replace(/[   ]+([;!?%])/g, NNBSP + "$1")
  .replace(/(\d)%(?![\w%])/g, "$1" + NNBSP + "%")
  .replace(/«[   ]*/g, "«" + NNBSP)
  .replace(/[   ]*»/g, NNBSP + "»");

// Capitals, the same in every browser: Greek loses its accents (« ζώνες », « ΖΩΝΕΣ »), but for the one-letter word « ή », and a second vowel
// that the accent kept apart takes a diaeresis (« ρολόι », « ΡΟΛΟΪ »); Lithuanian drops the dot kept above an accented i.
const upperEl = s => s.normalize("NFD").replace(/(?<![\p{L}\p{M}])([ηΗ])\u0301(?![\p{L}\p{M}])/gu, "\u0001").replace(/([αεοηωιυΑΕΟΗΩΙΥ])[\u0300\u0301\u0342]([ιυΙΥ])(?!\u0308)/g, "$1$2\u0308").replace(/(?<=[\u0370-\u03ff\u0308])[\u0300\u0301\u0304\u0306\u0313\u0314\u0342]+/g, "").toUpperCase().normalize("NFC").replace(/\u0001/g, "Ή");
export const upper = (s, lang) => (lang === "el" ? upperEl(String(s)) : lang === "lt" ? String(s).replace(/([ijį])\u0307/g, "$1").toUpperCase() : String(s).toUpperCase());

// A date as written in a frame. "YYYY-MM-DD", "YYYY-MM" or "YYYY".
function dateFr(stamp) {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(String(stamp));
  if (!m) throw new Error(`date not understood: ${stamp}`);
  const [, y, mo, d] = m;
  if (!mo) return y;
  const month = MONTHS_FR[Number(mo) - 1];
  if (!d) return `${month} ${y}`;
  const day = Number(d);
  return `${day === 1 ? "1er" : day} ${month} ${y}`;
}
// la date courte d'une ligne compacte, ses espaces insécables : « 2 déc. 2026 », « 2 Dec 2026 » ; elle passe à la ligne entière, jamais coupée
const SHORT_FR = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."], SHORT_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function dateShort(stamp, months) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(stamp));
  if (!m) throw new Error(`date not understood: ${stamp}`);
  return [Number(m[3]), months[Number(m[2]) - 1], m[1]].join(NBSP);
}
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// "2026-10-22" -> "22 October 2026" ; "2026-10" -> "October 2026" ; "2026" -> "2026"
function dateEn(stamp) {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(String(stamp));
  if (!m) throw new Error(`date not understood: ${stamp}`);
  const [, y, mo, d] = m;
  if (!mo) return y;
  return d ? `${Number(d)} ${MONTHS_EN[Number(mo) - 1]} ${y}` : `${MONTHS_EN[Number(mo) - 1]} ${y}`;
}

// The other languages of the register: their labels from the engine's catalogues (engine/lib/i18n/labels/<tag>.json), a label they lack in
// English (counted by labelFallbacks). Their numbers and dates are written in engine/lib/i18n/formats/<tag>.json (tools/formats.mjs): a browser
// does not carry every language, and two of them need not write a date the same way.
const fallbackCount = new Map();
export const labelFallbacks = () => Object.fromEntries(fallbackCount);
// a language's labels, given by its catalogue (engine/lib/i18n/labels.mjs reads them in Node; the widget gives none)
// formats: how the language writes a number and a date; format: the ICU formatter (engine/lib/i18n/icu.mjs), for the labels that count in languages with more plural forms than two
let icuFormat = null;
export function addLabels(tag, cat, { format, formats } = {}) {
  if (tag === "en" || tag === "fr") throw new Error(`labels: English and French are written in this file`);
  if (format) icuFormat = format;
  if (formats) FORMATS[tag] = formats; else if (!FORMATS[tag]) throw new Error(`labels ${tag}: how the language writes a number and a date is missing (engine/lib/i18n/formats/${tag}.json)`);
  const out = {}; let gone = 0;
  for (const k of Object.keys(LABELS.en)) { if (typeof cat[k] === "string" && cat[k].trim()) out[k] = cat[k]; else { out[k] = LABELS.en[k]; gone++; } }
  if (gone) fallbackCount.set(tag, gone); else fallbackCount.delete(tag);
  LABELS[tag] = out;
}
const FORMATS = { en: { decimal: ".", group: ",", group_from: 4 }, fr: { decimal: ",", group: NNBSP, group_from: 4 } };
const NAMED = { "en-US": "en", "fr-FR": "fr" };
const fill = (shape, y, d) => shape.replace("{y}", y).replace("{dd}", String(d).padStart(2, "0")).replace("{d}", d);
function dateOf(F) {
  return stamp => {
    const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(String(stamp));
    if (!m) throw new Error(`date not understood: ${stamp}`);
    const [, y, mo, d] = m;
    return !mo ? y : d ? fill(F.day[mo - 1], y, Number(d)) : fill(F.month[mo - 1], y);
  };
}
// a number in words of digits: rounded half away from zero on its shortest decimal writing, as ICU does (1.005 with two decimals is 1.01)
function numberIn({ decimal, group, group_from }, v, least, most) {
  const [, sign, whole, part = "", e = "0"] = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(Object.is(v, -0) ? "-0" : String(v)), at = whole.length + Number(e);
  const all = (whole + part).padStart(whole.length + Math.max(0, -Number(e)) + part.length, "0"), cut = all.length - (whole + part).length + at;
  const long = all.padEnd(cut + most + 1, "0"); let n = long.slice(0, cut + most);
  if (long[cut + most] >= "5") n = (BigInt(n) + 1n).toString().padStart(n.length, "0");
  const int = (most ? n.slice(0, -most) : n).replace(/^0+(?=\d)/, ""); let dec = most ? n.slice(-most) : "";
  while (dec.length > least && dec.endsWith("0")) dec = dec.slice(0, -1);
  return `${sign}${int.length >= group_from ? int.replace(/\B(?=(\d{3})+$)/g, group) : int}${dec ? decimal + dec : ""}`;
}

// conf: undefined | "en" | "fr" | { lang, numbers?, labels? }. A language the
// engine does not ship must give every label and its number format.
export function makeLocale(conf) {
  const c = conf == null ? { lang: "en" } : typeof conf === "string" ? { lang: conf } : conf;
  const lang = c.lang;
  if (!lang) throw new Error("locale: no lang");
  const base = LABELS[lang];
  const labels = { ...(base || {}), ...(c.labels || {}) };
  const missing = Object.keys(LABELS.en).filter(k => !labels[k] || !String(labels[k]).trim());
  if (missing.length) throw new Error(`locale ${lang}: missing labels ${missing.join(", ")}`);
  const numbers = c.numbers || NUMBERS[lang] || (LABELS[lang] ? lang : null);
  if (!numbers) throw new Error(`locale ${lang}: no number format (give "numbers", for example "de-DE")`);
  // a format given by the collection in another tag (« de-CH ») is that of the runtime
  const own = FORMATS[NAMED[numbers] ?? numbers], given = new Map();
  const byRuntime = (v, d) => { if (!given.has(d)) given.set(d, new Intl.NumberFormat(numbers, d == null ? {} : { minimumFractionDigits: d, maximumFractionDigits: d })); return given.get(d).format(v); };
  // un nombre négatif s'écrit avec le signe moins (U+2212), en français comme en anglais, pas avec le trait d'union
  const minus = s => s.replace(/^-(?=\d)/, "\u2212");
  const formatNumber = (v, { decimals } = {}) => minus(own && Number.isFinite(Number(v)) ? numberIn(own, Number(v), decimals ?? 0, decimals ?? 3) : byRuntime(Number(v), decimals));
  const fr = lang === "fr", other = lang !== "en" && !fr && !!LABELS[lang], F = other ? FORMATS[lang] : null, dateOther = other ? dateOf(F) : null;
  // la phrase de date d'une source ; une année ou un mois seuls ont leur propre tournure quand la langue en a une (« Données de 2025. »,
  // jamais « Données au 2025. »)
  const dateLong = fr ? dateFr : other ? dateOther : dateEn;
  const asOf = stamp => (labels.as_of_period && !/^\d{4}-\d{2}-\d{2}/.test(String(stamp)) ? labels.as_of_period : labels.as_of).replace("{date}", dateLong(stamp));
  // a label that counts: « {n} file » / « {n} files » in English and French ; in the other languages the « _other » label may be an ICU
  // plural message ({n, plural, one {…} few {…} other {…}}), chosen by the CLDR rules of the language
  const countLabel = (base, n, extra = {}) => {
    const one = labels[`${base}_one`], many = labels[`${base}_other`] ?? labels[base];
    if (other && icuFormat && /\{n, *plural,/.test(many)) return icuFormat(many, { ...extra, n }, { lang, num: formatNumber });
    return (n === 1 && one ? one : many).replace("{n}", formatNumber(n));
  };
  return Object.freeze({
    asOf,
    lang, numbers, labels: Object.freeze(labels),
    formatNumber,
    formatDate: dateLong,
    countLabel,
    formatDateShort: other ? (stamp => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(stamp)); if (!m) throw new Error(`date not understood: ${stamp}`); return fill(F.short[m[2] - 1], m[1], Number(m[3])).replace(/ /g, NBSP); }) : stamp => dateShort(stamp, fr ? SHORT_FR : SHORT_EN),
    // les mois et les jours abrégés, du lundi au dimanche : les têtes d'un calendrier
    monthsShort: Object.freeze(other ? F.months : fr ? SHORT_FR : SHORT_EN),
    weekdaysShort: Object.freeze(other ? F.weekdays : fr ? ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]),
    typo: fr ? typoFr : s => String(s),
    // "Unit: x" / "Unité : x"
    colon: fr ? NBSP + ": " : ": ",
    listSep: fr ? NNBSP + "; " : "; ",
  });
}

export const EN = makeLocale();
