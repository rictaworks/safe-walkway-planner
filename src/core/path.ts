import { LENGTH_TOLERANCE_M } from "./tolerance";
import type { Gap, SubIntervalGaps } from "./gaps";

/** One free band used by the chosen walkway path, in one sub-interval. */
export interface PathBand {
  readonly subIntervalIndex: number;
  readonly s1: number;
  readonly s2: number;
  readonly ya: number;
  readonly yb: number;
  readonly width: number;
}

/** The result of the search: a path, or "blocked" when no walkway can get through. */
export type WidestPath =
  | { readonly status: "blocked" }
  | {
      readonly status: "found";
      readonly bands: readonly PathBand[];
      /** Narrowest width along the path (m). */
      readonly bottleneckWidth: number;
      /** Position along the segment where the narrowest point first occurs (m). */
      readonly bottleneckS: number;
    };

/** A possible move from a band in one sub-interval to a band in the next one. */
interface Edge {
  readonly from: number;
  readonly to: number;
  readonly width: number;
}

/** Best partial path ending at one band. Lower cost is better; on equal cost, higher centre sum is better. */
interface Cell {
  readonly cost: number;
  readonly centreSum: number;
  readonly previous: number | null;
}

/**
 * Finds the walkway through all sub-intervals with the widest narrowest point (instructions.md 6.4).
 *
 * Two phases:
 * 1. The largest bottleneck B is found by trying candidate widths from the widest down. A width
 *    is feasible when a chain of bands, each at least that wide and joined by overlaps at least
 *    that wide, reaches the last sub-interval.
 * 2. Among the chains that use only bands and overlaps of at least B, a dynamic programme picks
 *    the one with the smallest total change in centre position, then the largest total centre
 *    position (farther from the building). Phase 1 must come first: a single lexicographic
 *    programme on (bottleneck, cost) is not optimal, because the cost of a prefix can be worse
 *    while its extension is better.
 */
export function widestSidewalkPath(layers: readonly SubIntervalGaps[]): WidestPath {
  if (layers.length === 0 || layers.some((layer) => layer.gaps.length === 0)) {
    return { status: "blocked" };
  }
  const edges = layers.slice(1).map((_, index) => overlapEdges(layers, index));
  const candidates = uniqueDescending([
    ...layers.flatMap((layer) => layer.gaps.map((gap) => gap.width)),
    ...edges.flatMap((list) => list.map((edge) => edge.width)),
  ]);
  const bottleneck = candidates.find((width) => isConnected(layers, edges, width));
  if (bottleneck === undefined) {
    return { status: "blocked" };
  }
  const chosen = bestChain(layers, edges, bottleneck);
  if (chosen === null) {
    return { status: "blocked" };
  }
  return describeChain(layers, chosen);
}

function overlapEdges(layers: readonly SubIntervalGaps[], index: number): Edge[] {
  const from = layers[index]?.gaps ?? [];
  const to = layers[index + 1]?.gaps ?? [];
  const edges: Edge[] = [];
  from.forEach((lower, fromIndex) => {
    to.forEach((upper, toIndex) => {
      const width = overlapWidth(lower, upper);
      if (width > LENGTH_TOLERANCE_M) {
        edges.push({ from: fromIndex, to: toIndex, width });
      }
    });
  });
  return edges;
}

function overlapWidth(first: Gap, second: Gap): number {
  return Math.min(first.yb, second.yb) - Math.max(first.ya, second.ya);
}

function uniqueDescending(values: readonly number[]): number[] {
  return [...new Set(values)].sort((a, b) => b - a);
}

/** True when a chain of bands at least `width` wide reaches the last sub-interval. */
function isConnected(
  layers: readonly SubIntervalGaps[],
  edges: readonly Edge[][],
  width: number,
): boolean {
  const ok = (value: number): boolean => value >= width - LENGTH_TOLERANCE_M;
  let reachable: boolean[] = (layers[0]?.gaps ?? []).map((gap) => ok(gap.width));
  for (let index = 0; index < edges.length; index += 1) {
    const upper = layers[index + 1]?.gaps ?? [];
    const next: boolean[] = upper.map(() => false);
    for (const edge of edges[index] ?? []) {
      const target = upper[edge.to];
      if (reachable[edge.from] === true && ok(edge.width) && target !== undefined && ok(target.width)) {
        next[edge.to] = true;
      }
    }
    reachable = next;
  }
  return reachable.some((value) => value);
}

/** Dynamic programme over sub-intervals; only bands and overlaps at least `width` wide are used. */
function bestChain(
  layers: readonly SubIntervalGaps[],
  edges: readonly Edge[][],
  width: number,
): number[] | null {
  const ok = (value: number): boolean => value >= width - LENGTH_TOLERANCE_M;
  const centre = (gap: Gap): number => (gap.ya + gap.yb) / 2;

  let cells: (Cell | null)[] = (layers[0]?.gaps ?? []).map((gap) =>
    ok(gap.width) ? { cost: 0, centreSum: centre(gap), previous: null } : null,
  );
  const history: (Cell | null)[][] = [cells];

  for (let index = 0; index < edges.length; index += 1) {
    const lowerGaps = layers[index]?.gaps ?? [];
    const upperGaps = layers[index + 1]?.gaps ?? [];
    const next: (Cell | null)[] = upperGaps.map((gap, toIndex) => {
      if (!ok(gap.width)) {
        return null;
      }
      let best: Cell | null = null;
      for (const edge of edges[index] ?? []) {
        if (edge.to !== toIndex || !ok(edge.width)) {
          continue;
        }
        const previous = cells[edge.from] ?? null;
        const lower = lowerGaps[edge.from];
        if (previous === null || lower === undefined) {
          continue;
        }
        const candidate: Cell = {
          cost: previous.cost + Math.abs(centre(gap) - centre(lower)),
          centreSum: previous.centreSum + centre(gap),
          previous: edge.from,
        };
        if (best === null || isBetter(candidate, best)) {
          best = candidate;
        }
      }
      return best;
    });
    cells = next;
    history.push(next);
  }

  let endIndex: number | null = null;
  let endCell: Cell | null = null;
  cells.forEach((cell, index) => {
    if (cell !== null && (endCell === null || isBetter(cell, endCell))) {
      endCell = cell;
      endIndex = index;
    }
  });
  if (endIndex === null) {
    return null;
  }

  const chosen: number[] = [];
  let index: number | null = endIndex;
  for (let layer = history.length - 1; layer >= 0 && index !== null; layer -= 1) {
    chosen.unshift(index);
    index = history[layer]?.[index]?.previous ?? null;
  }
  return chosen;
}

/** Lower cost wins. Costs within the tolerance are equal, and then the higher centre sum wins. */
function isBetter(candidate: Cell, current: Cell): boolean {
  if (Math.abs(candidate.cost - current.cost) > LENGTH_TOLERANCE_M) {
    return candidate.cost < current.cost;
  }
  return candidate.centreSum > current.centreSum;
}

/** Builds the result for the chosen band indices, one per sub-interval. */
function describeChain(layers: readonly SubIntervalGaps[], chosen: readonly number[]): WidestPath {
  const bands: PathBand[] = [];
  let bottleneckWidth = Number.POSITIVE_INFINITY;
  let bottleneckS = 0;

  chosen.forEach((bandIndex, layerIndex) => {
    const layer = layers[layerIndex];
    const gap = layer?.gaps[bandIndex];
    if (layer === undefined || gap === undefined) {
      throw new Error("widestSidewalkPath: chain refers to a missing band");
    }
    bands.push({
      subIntervalIndex: layer.index,
      s1: layer.s1,
      s2: layer.s2,
      ya: gap.ya,
      yb: gap.yb,
      width: gap.width,
    });

    if (layerIndex > 0) {
      const previousLayer = layers[layerIndex - 1];
      const previousGap = previousLayer?.gaps[chosen[layerIndex - 1] ?? -1];
      if (previousGap !== undefined) {
        const overlap = overlapWidth(previousGap, gap);
        if (overlap < bottleneckWidth) {
          bottleneckWidth = overlap;
          bottleneckS = layer.s1;
        }
      }
    }
    if (gap.width < bottleneckWidth) {
      bottleneckWidth = gap.width;
      bottleneckS = layer.s1;
    }
  });

  return { status: "found", bands, bottleneckWidth, bottleneckS };
}
