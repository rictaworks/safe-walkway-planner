import type {
  DatePeriod,
  DetourCondition,
  Occupancy,
  Overhead,
  PedestrianSituation,
  Segment,
} from "../core/types";
import siteJson from "../samples/site.json";

/** The sample site template of instructions.md 11.2. It is static and is never reset. */
export interface SampleSite {
  readonly label: string;
  readonly period: DatePeriod;
  readonly nightOpen: boolean;
  readonly segment: Segment;
  readonly occupancies: readonly Occupancy[];
  readonly overhead: Overhead;
  readonly pedestrian: PedestrianSituation;
  readonly detour: DetourCondition;
}

/**
 * TypeScript cannot check the string literals of an imported JSON file against the union types,
 * so the cast is checked by test/worker/sample-site.test.ts, which compares the values with the
 * Domain Core fixture.
 */
export const SAMPLE_SITE: SampleSite = siteJson as SampleSite;
