import type { CriteriaSet, SiteInput } from "../../src/core/types";
import criteriaJson from "../../src/samples/criteria.json";

/** The demo criteria set: the 1.3 table with fictional sample values (11.2). */
export function sampleCriteria(): CriteriaSet {
  const criteria: CriteriaSet = criteriaJson;
  return { ...criteria };
}

/** The sample site of instructions.md 11.2. All numbers are fictional. */
export function sampleSiteInput(): SiteInput {
  return {
    segment: {
      length: 40,
      sidewalkWidth: 2.4,
      curbStep: true,
      carriagewayWidth: 7.0,
      parkingWidth: 2.0,
      outsideWidth: 2.4,
    },
    occupancies: [
      { id: "hoarding", kind: "hoarding", s1: 0, s2: 40, y1: 0, y2: 1.4 },
      { id: "blocks", kind: "block", s1: 10, s2: 30, y1: 1.4, y2: 1.7 },
      { id: "street-tree", kind: "fixed", s1: 34, s2: 35, y1: 1.8, y2: 2.4 },
    ],
    overhead: {
      workHeightMax: 15,
      facadeDeteriorated: true,
      scaffoldHeadroom: null,
      coveredWalkway: false,
      roofHeadroom: null,
      tiers: [],
    },
    pedestrian: {
      busy: true,
      accessibleExpected: true,
      accessibleReason: "",
    },
    detour: {
      startCrossing: 30,
      endCrossing: 45,
      crossingKind: "signalized",
      oppositeWidth: 2.0,
      stepFree: true,
    },
  };
}
