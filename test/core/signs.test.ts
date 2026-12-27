import { describe, expect, it } from "vitest";
import { checkSigns } from "../../src/core/signs";
import type { RouteEvaluation, WalkwayStation } from "../../src/core/routes";
import type { Sign } from "../../src/core/types";
import { sampleCriteria, sampleSiteInput } from "../fixtures/sample-site";

const segment = sampleSiteInput().segment;

/** The walkway of route B on the sample site: the temporary walkway, 1.5 m wide. */
const temporaryWalkway: WalkwayStation[] = [
  { s: 0, ya: 2.4, yb: 3.9 },
  { s: 40, ya: 2.4, yb: 3.9 },
];

function selectedWith(walkway: WalkwayStation[]): RouteEvaluation {
  return {
    route: "B",
    verdict: "pending",
    failCode: null,
    shortfall: null,
    walkway,
    requiredMeasures: [],
    extraWalkDistance: null,
  };
}

/** A pedestrian route guidance sign, on the curb side of the sidewalk and above the headroom. */
function guidance(id: string, s: number): Sign {
  return {
    id,
    content: "pedestrian_route_guidance",
    s,
    y: 2.2,
    bottomHeight: 2.5,
    visibleToPedestrians: true,
  };
}

/** The "avoid to the carriageway" sign of the sample site (11.2). */
function avoid(id: string, s: number, visibleToPedestrians = true): Sign {
  return {
    id,
    content: "carriageway_avoidance",
    s,
    y: 2.2,
    bottomHeight: 2.5,
    visibleToPedestrians,
  };
}

describe("checkSigns (instructions.md 6.12)", () => {
  const criteria = sampleCriteria();

  it("accepts guidance signs at both ends, set back by the advance distance", () => {
    // The advance distance is 10 m. The start sign is exactly 10 m before the segment.
    const signs = [guidance("start", -10), guidance("finish", 50)];
    expect(checkSigns(signs, selectedWith(temporaryWalkway), segment, criteria)).toEqual([]);
  });

  it("reports the start end when no guidance sign is set back far enough", () => {
    const signs = [guidance("start", -5), guidance("finish", 50)];
    expect(checkSigns(signs, selectedWith(temporaryWalkway), segment, criteria)).toEqual([
      { code: "PEDESTRIAN_SIGN_MISSING", subject: "start" },
    ]);
  });

  it("reports the finish end when no guidance sign is set back past the segment", () => {
    const signs = [guidance("start", -10)];
    expect(checkSigns(signs, selectedWith(temporaryWalkway), segment, criteria)).toEqual([
      { code: "PEDESTRIAN_SIGN_MISSING", subject: "finish" },
    ]);
  });

  it("reports both ends and the avoid sign on the sample site as it is entered", () => {
    const signs = [avoid("avoid", 2)];
    expect(checkSigns(signs, selectedWith(temporaryWalkway), segment, criteria)).toEqual([
      { code: "PEDESTRIAN_SIGN_MISSING", subject: "start" },
      { code: "PEDESTRIAN_SIGN_MISSING", subject: "finish" },
      { code: "SIGN_DIRECTS_TO_CARRIAGEWAY", subject: "avoid" },
    ]);
  });

  it("reports the avoid sign only when it faces pedestrians", () => {
    const hidden = [guidance("start", -10), guidance("finish", 50), avoid("avoid", 2, false)];
    expect(checkSigns(hidden, selectedWith(temporaryWalkway), segment, criteria)).toEqual([]);
  });

  it("reports a sign whose lower edge is below the headroom inside the walkway band", () => {
    const low: Sign = {
      id: "low",
      content: "other",
      s: 20,
      y: 3.0,
      bottomHeight: 1.5,
      visibleToPedestrians: false,
    };
    const signs = [guidance("start", -10), guidance("finish", 50), low];
    expect(checkSigns(signs, selectedWith(temporaryWalkway), segment, criteria)).toEqual([
      { code: "SIGN_IN_WALKWAY", subject: "low" },
    ]);
  });

  it("accepts a sign above the required headroom even inside the walkway band", () => {
    const high: Sign = {
      id: "high",
      content: "other",
      s: 20,
      y: 3.0,
      bottomHeight: 2.5,
      visibleToPedestrians: false,
    };
    const signs = [guidance("start", -10), guidance("finish", 50), high];
    expect(checkSigns(signs, selectedWith(temporaryWalkway), segment, criteria)).toEqual([]);
  });

  it("does not check the walkway band when the selected route has no walkway", () => {
    const low: Sign = {
      id: "low",
      content: "other",
      s: 20,
      y: 3.0,
      bottomHeight: 1.5,
      visibleToPedestrians: false,
    };
    const signs = [guidance("start", -10), guidance("finish", 50), low];
    expect(checkSigns(signs, selectedWith([]), segment, criteria)).toEqual([]);
  });

  it("reports the missing advance distance setting instead of guessing", () => {
    const unset = { ...criteria, signAdvanceDistance: null };
    const signs = [guidance("start", -10), guidance("finish", 50)];
    expect(checkSigns(signs, selectedWith(temporaryWalkway), segment, unset)).toEqual([
      { code: "SETTING_MISSING", subject: "signAdvanceDistance" },
    ]);
  });
});
