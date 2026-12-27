// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// The contract of the layers. A shape says what it offers, once, here; a layer (a note, a threshold, a ring, a legend…) says what it needs. What a
// shape takes is worked out from the two: the reader of a figure, the engine, the editor and the assistants all ask here, and no list of shapes is
// written by hand anywhere else. Why a layer is refused, and which shape would take it, is told by layers-why.mjs.
//
// What a shape offers:
// - axis   : « length » (a measure read as a length: it starts at zero and has no logarithm), « value », « xy » (two measures), « map »;
//            absent when the drawing has no continuous axis that a mark can hold to;
// - anchor : a note can hold to a datum that the shape places;
// - each   : each mark of the drawing is one row of the table (a ring goes round it);
// - fade   : rows can be put forward, the others fading;
// - measures: its values are individual ones, in one unit, along one axis: a mean, a median (and, along dates, a moving average) can be worked out;
// - points : single points can be drawn larger or ringed;
// - value  : the colour carries the measure, so an author cannot give one; study: the colour of a group belongs to the study, for the same reason;
// - places : its places stay where they are, and no circle says an amount yet: circles can be laid over it, their area an amount;
// - scale  : « ordered » (classes from low to high), « sizes » (an area says an amount), « names » (one colour, one name), « pair » (a
//            colour says two measures): what its legend explains.
const on = (...k) => Object.fromEntries(k.map(x => (x.includes("=") ? x.split("=") : [x, true])));
export const OFFERS = {
  bars: on("rows", "axis=length", "measures", "anchor", "each", "fade", "scale=names"), stacked_share: on("axis=length", "anchor", "each", "fade", "ends", "scale=names"), stacked_absolute: on("axis=length", "anchor", "each", "fade", "ends", "scale=names"),
  dots: on("rows", "axis=value", "measures", "anchor", "each", "fade", "points"),
  diverging: on("anchor", "each", "fade", "value", "scale=names"),
  swarm: on("rows", "axis=value", "anchor", "tint", "scale=names"), table: {}, tiles: {}, slope: on("rows", "axis=value", "anchor", "each", "fade", "points"), scatter: on("rows", "axis=xy", "measures", "anchor", "each", "fade", "points", "scale=names"),
  bubble: on("rows", "axis=xy", "anchor", "each", "fade", "scale=sizes"), connected: on("axis=xy", "anchor", "each", "fade", "points"),
  range: on("rows", "axis=value", "anchor", "each", "fade"), timeline: on("anchor"), flow: on("rows", "anchor", "tint"), radar: on("anchor", "scale=names"), chain: {}, matrix: on("anchor", "value", "ends", "scale=ordered"),
  map: on("axis=map", "anchor", "each", "fade", "value", "ends", "places", "scale=ordered"), symbol_map: on("rows", "axis=map", "anchor", "each", "fade", "scale=sizes"), timeseries: on("axis=value", "measures", "anchor", "each", "fade", "scale=names"),
  pie: on("anchor", "each", "fade"), seats: on("anchor", "fade", "study"), waterfall: on("axis=length", "anchor", "value", "scale=names"), dual_axis: on("axis=value", "anchor"), grouped_bars: on("axis=length", "anchor", "each", "fade", "scale=names"),
  bullet: on("rows", "axis=length", "anchor", "each", "fade", "scale=names"), arrow: on("rows", "axis=value", "anchor", "each", "fade", "scale=names"), multiples: on("anchor", "fade", "scale=names"), number_table: on("scale=names"), interval: on("rows", "axis=value", "anchor", "each", "fade"),
  histogram: on("axis=value", "measures", "value"), box_plot: on("axis=value", "anchor", "each", "fade"), violin: on("axis=value", "anchor", "each", "fade"), 
  density: on("axis=value", "anchor", "fade", "scale=names"), ridgeline: on("axis=value", "anchor", "fade"), cumulative: on("axis=value", "anchor", "fade", "scale=names"), quantile_dots: on("axis=value", "anchor", "fade"),
  pyramid: on("anchor", "each", "fade"), mosaic: on("anchor", "each", "fade", "scale=names"), bivariate_map: on("axis=map", "anchor", "each", "fade", "value", "scale=pair"), dot_map: on("axis=map", "anchor", "scale=names"),
  waffle: on("anchor", "each", "fade", "scale=names"), treemap: on("rows", "anchor", "each", "fade"), sunburst: on("anchor", "fade", "scale=names"),
  bump: on("anchor", "tint"), calendar: on("anchor", "each", "value", "scale=ordered"), tile_map: on("anchor", "each", "value", "scale=ordered"), dorling: on("rows", "anchor", "each", "fade", "scale=sizes"), circle_grid: on("rows", "anchor", "each", "fade", "scale=names"),
  sort_table: on("scale=names"), locator_map: on("anchor", "places"), flow_map: {}, cartogram: on("rows", "anchor"), squares_map: on("rows", "anchor", "fade", "scale=ordered"),
};
// the names of the engine, where they are not those of the figure
const KIND = { grouped_bars: "grouped", stacked_share: "stacked", stacked_absolute: "stacked", box_plot: "box", number_table: "numbers" };
export const LAYERS = {
  annotations: o => !!o.anchor, marks: o => !!o.axis, average: o => !!o.measures, scale_ends: o => !!o.ends, circles: o => !!o.each, emphasize: o => !!o.fade, points: o => !!o.points,
  amounts: o => !!o.places, colors: o => (!!o.fade || !!o.tint) && !o.value && !o.study, color_by: o => !!o.rows, legend: o => !!o.scale, log: o => o.axis === "xy",
};
export const takes = (form, layer) => !!OFFERS[form] && !!LAYERS[layer]?.(OFFERS[form]);
export const formsWith = layer => Object.keys(OFFERS).filter(f => takes(f, layer));
export const kindsWith = layer => [...new Set(formsWith(layer).map(f => KIND[f] ?? f))];
// the column that the colour of a map by class says: the measure its classes are made from
export const colourMeasure = facts => (facts?.form !== "map" ? null : (facts.columns ?? []).filter(c => c.role == null && !c.spare && c.unit !== "identifier" && c.name !== facts.drawing?.amounts?.column && c.name !== facts.drawing?.amounts?.color_by?.column).filter((c, i, l) => c.unit != null || l.length === 1 || i === l.length - 1).at(-1)?.name ?? null);
