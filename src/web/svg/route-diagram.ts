import type { PlannedMeasure, WalkwayStation } from "../../core/routes";
import type { Occupancy, OccupancyKind, Segment, Sign } from "../../core/types";

/** The text of the diagram. It comes from src/i18n/en.json; the renderer writes no label itself. */
export interface DiagramLabels {
  readonly sidewalk: string;
  readonly parking: string;
  readonly carriageway: string;
  readonly outside: string;
  readonly buildingLine: string;
  readonly curb: string;
  readonly walkway: string;
  readonly fence: string;
  readonly overheadProtection: string;
  readonly protectionRange: string;
  readonly signGuidance: string;
  readonly signOther: string;
  readonly detour: string;
  readonly occupancy: Readonly<Record<OccupancyKind, string>>;
  readonly legend: string;
  readonly start: string;
  readonly finish: string;
}

/** The detour condition that the diagram draws (6.10). */
export interface DetourView {
  readonly startCrossing: number;
  readonly endCrossing: number;
  readonly oppositeWidth: number;
}

/**
 * Everything the plan view shows. The caller builds it from the site input, the walkway of the
 * chosen route, and the planned measures. The renderer only draws it.
 */
export interface RouteDiagramView {
  /** The site label (user text). It is escaped. */
  readonly title: string;
  readonly segment: Segment;
  readonly occupancies: readonly Occupancy[];
  readonly walkway: readonly WalkwayStation[];
  readonly measures: readonly PlannedMeasure[];
  /** Horizontal reach of the falling-object protection zone from the building line (m), or null. */
  readonly protectionReach: number | null;
  readonly signs: readonly Sign[];
  readonly detour: DetourView | null;
  readonly labels: DiagramLabels;
}

const WIDTH = 800;
/** The column for the band labels, at the left of the drawing. */
const LEFT = 150;
const RIGHT = 24;
const TOP = 36;
const LEGEND_ROW = 18;
const LEGEND_COLUMN = 260;
const TEXT_STYLE = 'font-family="sans-serif" font-size="12" fill="#111"';
const WALKWAY_COLOUR = "#1f5fa8";

/**
 * Draws the plan view of a site segment as SVG (instructions.md P-08 and 7). The x-axis runs
 * along the segment, the y-axis runs from the building line toward the carriageway. The drawing
 * is to scale across the cross-section and along the segment; a detour crossing beyond the frame
 * is drawn at the frame edge. Each element type has its own line style or symbol, so the types
 * differ without colour. Every text value is escaped, and the output has no script.
 */
export function renderRouteDiagram(view: RouteDiagramView): string {
  const frame = frameOf(view);
  const parts = [
    `<title>${escapeText(view.title)}</title>`,
    defsMarkup(),
    bandsMarkup(view, frame),
    buildingLineMarkup(view, frame),
    curbMarkup(frame),
    occupanciesMarkup(view, frame),
    walkwayMarkup(view, frame),
    fenceMarkup(view, frame),
    overheadMarkup(view, frame),
    protectionMarkup(view, frame),
    detourMarkup(view, frame),
    signsMarkup(view, frame),
    axisMarkup(view, frame),
    legendMarkup(view, frame),
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${num(frame.width)} ${num(frame.height)}" role="img">${parts.join("")}</svg>`;
}

/** The depths of the cross-section (m, from the building line). */
interface Bands {
  readonly curb: number;
  readonly parkingEnd: number;
  readonly carriagewayEnd: number;
  readonly outsideEnd: number;
}

interface Frame {
  readonly xMin: number;
  readonly xMax: number;
  readonly yMin: number;
  readonly yMax: number;
  readonly width: number;
  readonly height: number;
  readonly bands: Bands;
  /** The x of a position along the segment (m), in pixels. */
  readonly x: (s: number) => number;
  /** The x of a detour crossing: positions beyond the frame are drawn at its edge. */
  readonly xClamped: (s: number) => number;
  /** The y of a depth from the building line (m), in pixels. */
  readonly y: (depth: number) => number;
  readonly scale: number;
}

function frameOf(view: RouteDiagramView): Frame {
  const { segment } = view;
  const bands: Bands = {
    curb: segment.sidewalkWidth,
    parkingEnd: segment.sidewalkWidth + segment.parkingWidth,
    carriagewayEnd: segment.sidewalkWidth + segment.parkingWidth + segment.carriagewayWidth,
    outsideEnd: segment.sidewalkWidth + segment.parkingWidth + segment.carriagewayWidth + segment.outsideWidth,
  };
  const signsS = view.signs.map((sign) => sign.s);
  const xMin = Math.min(0, ...signsS) - 2;
  const xMax = Math.max(segment.length, ...signsS) + 2;
  const yMin = -1.5;
  const yMax = bands.outsideEnd + 0.5;
  const scale = (WIDTH - LEFT - RIGHT) / (xMax - xMin);
  const legendRows = legendEntries(view).length;
  const legendRowCount = Math.ceil(legendRows / 3);
  return {
    xMin,
    xMax,
    yMin,
    yMax,
    width: WIDTH,
    height: (yMax - yMin) * scale + TOP + 60 + legendRowCount * LEGEND_ROW,
    bands,
    scale,
    x: (s) => LEFT + (s - xMin) * scale,
    xClamped: (s) => LEFT + (Math.min(Math.max(s, xMin + 1), xMax - 1) - xMin) * scale,
    y: (depth) => TOP + (depth - yMin) * scale,
  };
}

function defsMarkup(): string {
  return [
    "<defs>",
    `<marker id="route-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="${WALKWAY_COLOUR}"/></marker>`,
    '<pattern id="pattern-diagonal" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#333" stroke-width="2"/></pattern>',
    '<pattern id="pattern-cross" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0,0 L6,6 M0,6 L6,0" stroke="#333" stroke-width="1.5"/></pattern>',
    '<pattern id="pattern-dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.2" fill="#333"/></pattern>',
    '<pattern id="pattern-ticks" width="6" height="6" patternUnits="userSpaceOnUse"><line x1="3" y1="0" x2="3" y2="6" stroke="#333" stroke-width="2"/></pattern>',
    '<pattern id="pattern-solid" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#444"/></pattern>',
    "</defs>",
  ].join("");
}

/** The four bands of the cross-section: sidewalk, parking lane, carriageway, and the opposite side. */
function bandsMarkup(view: RouteDiagramView, frame: Frame): string {
  const { bands, labels } = { bands: frame.bands, labels: view.labels };
  const band = (name: string, from: number, to: number, fill: string, element: string, label: string): string => {
    const top = frame.y(from);
    return (
      `<rect data-element="${element}" data-band="${name}" x="${num(frame.x(frame.xMin))}" y="${num(top)}" ` +
      `width="${num(frame.x(frame.xMax) - frame.x(frame.xMin))}" height="${num(frame.y(to) - top)}" fill="${fill}" stroke="#333" stroke-width="1"/>` +
      `<text x="8" y="${num(top + 16)}" ${TEXT_STYLE}>${escapeText(label)}</text>`
    );
  };
  return [
    band("sidewalk", 0, bands.curb, "#ffffff", "sidewalk", labels.sidewalk),
    band("parking", bands.curb, bands.parkingEnd, "#e9e9e9", "band", labels.parking),
    band("carriageway", bands.parkingEnd, bands.carriagewayEnd, "#d6d6d6", "band", labels.carriageway),
    band("outside", bands.carriagewayEnd, bands.outsideEnd, "#f4f4f4", "band", labels.outside),
  ].join("");
}

/** The building line: a thick solid line at the building edge. */
function buildingLineMarkup(view: RouteDiagramView, frame: Frame): string {
  const y = frame.y(0);
  return (
    `<line data-element="building-line" x1="${num(frame.x(frame.xMin))}" y1="${num(y)}" x2="${num(frame.x(frame.xMax))}" y2="${num(y)}" ` +
    `stroke="#000" stroke-width="4"/>` +
    `<text x="8" y="${num(y - 4)}" ${TEXT_STYLE}>${escapeText(view.labels.buildingLine)}</text>`
  );
}

/** The curb: a dashed line between the sidewalk and the parking lane. */
function curbMarkup(frame: Frame): string {
  const y = frame.y(frame.bands.curb);
  return `<line data-element="curb" x1="${num(frame.x(frame.xMin))}" y1="${num(y)}" x2="${num(frame.x(frame.xMax))}" y2="${num(y)}" stroke="#000" stroke-width="2" stroke-dasharray="6 4"/>`;
}

/** Occupancies: each kind has its own hatch pattern, and carriageway fences are also dashed. Labels are in the legend. */
function occupanciesMarkup(view: RouteDiagramView, frame: Frame): string {
  return view.occupancies
    .map((occupancy) => {
      const dash = occupancy.kind === "carriageway_fence" ? ' stroke-dasharray="4 3"' : "";
      return (
        `<rect data-element="occupancy" data-kind="${occupancy.kind}" x="${num(frame.x(occupancy.s1))}" y="${num(frame.y(occupancy.y1))}" ` +
        `width="${num((occupancy.s2 - occupancy.s1) * frame.scale)}" height="${num((occupancy.y2 - occupancy.y1) * frame.scale)}" ` +
        `fill="url(#pattern-${patternOf(occupancy.kind)})" stroke="#333" stroke-width="1"${dash}/>`
      );
    })
    .join("");
}

function patternOf(kind: OccupancyKind): string {
  switch (kind) {
    case "hoarding":
    case "carriageway_fence":
      return "diagonal";
    case "block":
      return "cross";
    case "material":
      return "dots";
    case "scaffold":
      return "ticks";
    case "fixed":
      return "solid";
  }
}

/** The walkway band, with arrows along its centre to show the direction of travel. */
function walkwayMarkup(view: RouteDiagramView, frame: Frame): string {
  if (view.walkway.length === 0) {
    return "";
  }
  const top = view.walkway.map((station) => `${num(frame.x(station.s))},${num(frame.y(station.ya))}`);
  const bottom = [...view.walkway].reverse().map((station) => `${num(frame.x(station.s))},${num(frame.y(station.yb))}`);
  const centre = view.walkway.map((station) => `${num(frame.x(station.s))},${num(frame.y((station.ya + station.yb) / 2))}`);
  return (
    `<polygon data-element="walkway" points="${[...top, ...bottom].join(" ")}" fill="#cfe8ff" stroke="${WALKWAY_COLOUR}" stroke-width="2"/>` +
    `<polyline data-element="walkway-direction" points="${centre.join(" ")}" fill="none" stroke="${WALKWAY_COLOUR}" stroke-width="3" marker-end="url(#route-arrow)"/>`
  );
}

/** Vehicle-side fences: a thick solid line, with a cross on each 2 m. */
function fenceMarkup(view: RouteDiagramView, frame: Frame): string {
  const walkwayEdge = view.walkway.length > 0 ? Math.max(...view.walkway.map((station) => station.yb)) : view.segment.sidewalkWidth;
  return view.measures
    .filter((measure) => measure.kind === "vehicle_side_fence")
    .map((measure) => {
      const y = frame.y(walkwayEdge);
      const crosses: string[] = [];
      for (let s = measure.s1; s <= measure.s2 + 1e-9; s += 2) {
        const cx = frame.x(s);
        crosses.push(`M${num(cx - 3)},${num(y - 3)} L${num(cx + 3)},${num(y + 3)} M${num(cx - 3)},${num(y + 3)} L${num(cx + 3)},${num(y - 3)}`);
      }
      return (
        `<line data-element="fence" x1="${num(frame.x(measure.s1))}" y1="${num(y)}" x2="${num(frame.x(measure.s2))}" y2="${num(y)}" stroke="#000" stroke-width="3"/>` +
        `<path data-element="fence-symbol" data-symbol="cross" d="${crosses.join(" ")}" stroke="#000" stroke-width="1.5" fill="none"/>`
      );
    })
    .join("");
}

/** Overhead protection: a dash-dot line above the walkway, with brackets at both ends. */
function overheadMarkup(view: RouteDiagramView, frame: Frame): string {
  return view.measures
    .filter((measure) => measure.kind === "overhead_protection")
    .map((measure) => {
      const y = frame.y(-0.8);
      const ends = [measure.s1, measure.s2].map((s) => `M${num(frame.x(s))},${num(y)} L${num(frame.x(s))},${num(y + 8)}`).join(" ");
      return (
        `<line data-element="overhead-protection" x1="${num(frame.x(measure.s1))}" y1="${num(y)}" x2="${num(frame.x(measure.s2))}" y2="${num(y)}" ` +
        `stroke="#6b4f00" stroke-width="2" stroke-dasharray="2 2 8 2"/>` +
        `<path data-element="overhead-protection-symbol" data-symbol="bracket" d="${ends}" stroke="#6b4f00" stroke-width="2" fill="none"/>`
      );
    })
    .join("");
}

/** The falling-object protection zone: a dashed outline from the building line out to its reach. */
function protectionMarkup(view: RouteDiagramView, frame: Frame): string {
  if (view.protectionReach === null) {
    return "";
  }
  const top = frame.y(0);
  const bottom = frame.y(view.protectionReach);
  return (
    `<rect data-element="protection-range" x="${num(frame.x(0))}" y="${num(top)}" width="${num(view.segment.length * frame.scale)}" ` +
    `height="${num(bottom - top)}" fill="none" stroke="#7a1fa2" stroke-width="2" stroke-dasharray="10 3 2 3"/>`
  );
}

/**
 * The detour: a dashed arrow that leaves the walkway, crosses to the opposite side, and returns.
 * Its crossings are drawn at the edge of the frame when they lie beyond it.
 */
function detourMarkup(view: RouteDiagramView, frame: Frame): string {
  if (view.detour === null) {
    return "";
  }
  const pedestrianDepth = view.segment.sidewalkWidth / 2;
  const oppositeDepth = frame.bands.carriagewayEnd + view.segment.outsideWidth / 2;
  const { length } = view.segment;
  const startX = -view.detour.startCrossing;
  const endX = length + view.detour.endCrossing;
  const points = [
    `${num(frame.x(0))},${num(frame.y(pedestrianDepth))}`,
    `${num(frame.xClamped(startX))},${num(frame.y(pedestrianDepth))}`,
    `${num(frame.xClamped(startX))},${num(frame.y(oppositeDepth))}`,
    `${num(frame.xClamped(endX))},${num(frame.y(oppositeDepth))}`,
    `${num(frame.xClamped(endX))},${num(frame.y(pedestrianDepth))}`,
    `${num(frame.x(length))},${num(frame.y(pedestrianDepth))}`,
  ];
  return `<polyline data-element="detour" points="${points.join(" ")}" fill="none" stroke="#c0392b" stroke-width="2.5" stroke-dasharray="8 4" marker-end="url(#route-arrow)"/>`;
}

/** Signs: a triangle for the pedestrian route guidance, and a square for any other sign. */
function signsMarkup(view: RouteDiagramView, frame: Frame): string {
  return view.signs
    .map((sign) => {
      const cx = frame.x(sign.s);
      const cy = frame.y(sign.y);
      const guidance = sign.content === "pedestrian_route_guidance";
      const shape = guidance
        ? `<polygon data-element="sign" data-symbol="triangle" points="${num(cx)},${num(cy - 7)} ${num(cx + 7)},${num(cy + 6)} ${num(cx - 7)},${num(cy + 6)}" fill="#ffd60a" stroke="#000" stroke-width="1.5"/>`
        : `<rect data-element="sign" data-symbol="square" x="${num(cx - 5)}" y="${num(cy - 5)}" width="10" height="10" fill="#ffffff" stroke="#000" stroke-width="1.5"/>`;
      const label = guidance ? view.labels.signGuidance : view.labels.signOther;
      return `${shape}<text x="${num(cx + 9)}" y="${num(cy + 4)}" ${TEXT_STYLE}>${escapeText(label)}</text>`;
    })
    .join("");
}

/** The start and the finish of the segment, under the plan. */
function axisMarkup(view: RouteDiagramView, frame: Frame): string {
  const baseline = frame.y(frame.bands.outsideEnd + 0.5) + 16;
  return (
    `<text x="${num(frame.x(0))}" y="${num(baseline)}" ${TEXT_STYLE}>${escapeText(view.labels.start)}</text>` +
    `<text x="${num(frame.x(view.segment.length))}" y="${num(baseline)}" text-anchor="end" ${TEXT_STYLE}>${escapeText(view.labels.finish)}</text>`
  );
}

/** The legend: the names of the element types in the view, in three columns. */
function legendMarkup(view: RouteDiagramView, frame: Frame): string {
  const top = frame.y(frame.bands.outsideEnd + 0.5) + 44;
  const entries = legendEntries(view);
  const heading = `<text x="8" y="${num(top)}" ${TEXT_STYLE} font-weight="bold">${escapeText(view.labels.legend)}</text>`;
  const rows = entries.map((entry, index) => {
    const column = index % 3;
    const row = Math.floor(index / 3);
    return `<text x="${num(8 + column * LEGEND_COLUMN)}" y="${num(top + LEGEND_ROW * (row + 1))}" ${TEXT_STYLE}>${escapeText(entry)}</text>`;
  });
  return heading + rows.join("");
}

/** The legend entries for the element types that the view draws, in the order of the drawing. */
function legendEntries(view: RouteDiagramView): string[] {
  const { labels } = view;
  const entries: string[] = [];
  if (view.walkway.length > 0) {
    entries.push(labels.walkway);
  }
  if (view.measures.some((measure) => measure.kind === "vehicle_side_fence")) {
    entries.push(labels.fence);
  }
  if (view.measures.some((measure) => measure.kind === "overhead_protection")) {
    entries.push(labels.overheadProtection);
  }
  if (view.protectionReach !== null) {
    entries.push(labels.protectionRange);
  }
  for (const kind of new Set(view.occupancies.map((occupancy) => occupancy.kind))) {
    entries.push(labels.occupancy[kind]);
  }
  if (view.signs.some((sign) => sign.content === "pedestrian_route_guidance")) {
    entries.push(labels.signGuidance);
  }
  if (view.signs.some((sign) => sign.content !== "pedestrian_route_guidance")) {
    entries.push(labels.signOther);
  }
  if (view.detour !== null) {
    entries.push(labels.detour);
  }
  return entries;
}

/** A number as an attribute value with two decimals (metres or pixels). */
function num(value: number): string {
  return value.toFixed(2);
}

/** Escapes the characters that are special in HTML and in attribute values. */
export function escapeText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
