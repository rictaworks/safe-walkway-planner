import { describe, expect, it } from "vitest";
import type { CriteriaSet, Defect, SiteInput } from "../../src/core/types";
import { validateSegmentInput } from "../../src/core/validation";
import { sampleCriteria, sampleSiteInput } from "../fixtures/sample-site";

function codes(defects: readonly Defect[]): string[] {
  return defects.map((defect) => defect.code);
}

function withSegment(input: SiteInput, patch: Partial<SiteInput["segment"]>): SiteInput {
  return { ...input, segment: { ...input.segment, ...patch } };
}

function withOccupancy(
  input: SiteInput,
  patch: Partial<SiteInput["occupancies"][number]>,
): SiteInput {
  const [first, ...rest] = input.occupancies;
  if (first === undefined) {
    throw new Error("fixture must contain at least one occupancy");
  }
  return { ...input, occupancies: [{ ...first, ...patch }, ...rest] };
}

function withCriteria(patch: Partial<CriteriaSet>): CriteriaSet {
  return { ...sampleCriteria(), ...patch };
}

describe("validateSegmentInput (instructions.md 6.1)", () => {
  it("returns no defects for the sample site with the sample criteria", () => {
    expect(validateSegmentInput(sampleSiteInput(), sampleCriteria())).toEqual([]);
  });

  describe("rule 1: segment length", () => {
    it.each([0, -1, 500.01, Number.NaN])("rejects length %s", (length) => {
      const defects = validateSegmentInput(
        withSegment(sampleSiteInput(), { length }),
        sampleCriteria(),
      );
      expect(codes(defects)).toContain("SEGMENT_LENGTH_INVALID");
    });

    it("accepts a length of exactly 500 m", () => {
      const defects = validateSegmentInput(
        withSegment(sampleSiteInput(), { length: 500 }),
        sampleCriteria(),
      );
      expect(codes(defects)).not.toContain("SEGMENT_LENGTH_INVALID");
    });
  });

  describe("rule 2: widths between 0.5 m and 30 m", () => {
    it.each(["sidewalkWidth", "carriagewayWidth", "outsideWidth"] as const)(
      "rejects %s below 0.5 m and above 30 m",
      (field) => {
        const low = validateSegmentInput(
          withSegment(sampleSiteInput(), { [field]: 0.49 }),
          sampleCriteria(),
        );
        const high = validateSegmentInput(
          withSegment(sampleSiteInput(), { [field]: 30.01 }),
          sampleCriteria(),
        );
        expect(codes(low)).toContain("WIDTH_INVALID");
        expect(codes(high)).toContain("WIDTH_INVALID");
      },
    );

    it("accepts the boundary values 0.5 m and 30 m", () => {
      const defects = validateSegmentInput(
        withSegment(sampleSiteInput(), { sidewalkWidth: 0.5, carriagewayWidth: 30 }),
        sampleCriteria(),
      );
      expect(codes(defects)).not.toContain("WIDTH_INVALID");
    });
  });

  describe("rule 3: occupancy shape", () => {
    it("rejects an occupancy with s1 equal to s2", () => {
      const defects = validateSegmentInput(
        withOccupancy(sampleSiteInput(), { s1: 12, s2: 12 }),
        sampleCriteria(),
      );
      expect(codes(defects)).toContain("OCCUPANCY_SHAPE_INVALID");
    });

    it("rejects an occupancy with y2 below y1", () => {
      const defects = validateSegmentInput(
        withOccupancy(sampleSiteInput(), { y1: 1.0, y2: 0.5 }),
        sampleCriteria(),
      );
      expect(codes(defects)).toContain("OCCUPANCY_SHAPE_INVALID");
    });
  });

  describe("rule 4: occupancy inside the segment", () => {
    it("rejects an occupancy that ends beyond the segment length", () => {
      const defects = validateSegmentInput(
        withOccupancy(sampleSiteInput(), { s2: 40.5 }),
        sampleCriteria(),
      );
      expect(codes(defects)).toContain("OCCUPANCY_OUT_OF_SEGMENT");
    });

    it("rejects an occupancy that starts before the building line", () => {
      const defects = validateSegmentInput(
        withOccupancy(sampleSiteInput(), { y1: -0.2 }),
        sampleCriteria(),
      );
      expect(codes(defects)).toContain("OCCUPANCY_OUT_OF_SEGMENT");
    });

    it("rejects a non-fence occupancy that extends beyond the curb", () => {
      const defects = validateSegmentInput(
        withOccupancy(sampleSiteInput(), { y2: 2.5 }),
        sampleCriteria(),
      );
      expect(codes(defects)).toContain("OCCUPANCY_OUT_OF_SEGMENT");
    });

    it("allows a carriageway fence to extend beyond the sidewalk width", () => {
      const defects = validateSegmentInput(
        withOccupancy(sampleSiteInput(), { kind: "carriageway_fence", y2: 3.0 }),
        sampleCriteria(),
      );
      expect(codes(defects)).not.toContain("OCCUPANCY_OUT_OF_SEGMENT");
    });

    it("does not shorten an occupancy that overflows; it reports the overflow", () => {
      const input = withOccupancy(sampleSiteInput(), { s2: 41 });
      const defects = validateSegmentInput(input, sampleCriteria());
      expect(codes(defects)).toContain("OCCUPANCY_OUT_OF_SEGMENT");
      expect(input.occupancies[0]?.s2).toBe(41);
    });

    it("uses the 0.001 m tolerance at the segment end", () => {
      const accepted = validateSegmentInput(
        withOccupancy(sampleSiteInput(), { s2: 40.0005 }),
        sampleCriteria(),
      );
      const rejected = validateSegmentInput(
        withOccupancy(sampleSiteInput(), { s2: 40.002 }),
        sampleCriteria(),
      );
      expect(codes(accepted)).not.toContain("OCCUPANCY_OUT_OF_SEGMENT");
      expect(codes(rejected)).toContain("OCCUPANCY_OUT_OF_SEGMENT");
    });

    it("treats a non-finite coordinate as a shape defect, not as a valid value", () => {
      const defects = validateSegmentInput(
        withOccupancy(sampleSiteInput(), { y2: Number.NaN }),
        sampleCriteria(),
      );
      expect(codes(defects)).toContain("OCCUPANCY_SHAPE_INVALID");
    });
  });

  describe("rule 5: building height", () => {
    it.each([-1, 200.01])("rejects a work height of %s m", (workHeightMax) => {
      const input = sampleSiteInput();
      const defects = validateSegmentInput(
        { ...input, overhead: { ...input.overhead, workHeightMax } },
        sampleCriteria(),
      );
      expect(codes(defects)).toContain("HEIGHT_INVALID");
    });

    it("accepts 0 m and 200 m", () => {
      const input = sampleSiteInput();
      for (const workHeightMax of [0, 200]) {
        const defects = validateSegmentInput(
          { ...input, overhead: { ...input.overhead, workHeightMax, tiers: [] } },
          sampleCriteria(),
        );
        expect(codes(defects)).not.toContain("HEIGHT_INVALID");
      }
    });
  });

  describe("rule 6: shelves above the work", () => {
    it("rejects a shelf tier higher than the work height", () => {
      const input = sampleSiteInput();
      const defects = validateSegmentInput(
        {
          ...input,
          overhead: {
            ...input.overhead,
            tiers: [{ height: 15.5, reachY: 3 }],
          },
        },
        sampleCriteria(),
      );
      expect(codes(defects)).toContain("SHELF_ABOVE_WORK");
    });

    it("accepts a shelf tier at exactly the work height", () => {
      const input = sampleSiteInput();
      const defects = validateSegmentInput(
        {
          ...input,
          overhead: { ...input.overhead, tiers: [{ height: 15, reachY: 3 }] },
        },
        sampleCriteria(),
      );
      expect(codes(defects)).not.toContain("SHELF_ABOVE_WORK");
    });
  });

  describe("rule 7: accessibility reason", () => {
    it.each(["", "   "])(
      "requires a reason when accessible use is not expected (reason %j)",
      (accessibleReason) => {
        const input = sampleSiteInput();
        const defects = validateSegmentInput(
          {
            ...input,
            pedestrian: { busy: false, accessibleExpected: false, accessibleReason },
          },
          sampleCriteria(),
        );
        expect(codes(defects)).toContain("ACCESSIBILITY_REASON_REQUIRED");
      },
    );

    it("accepts a stated reason when accessible use is not expected", () => {
      const input = sampleSiteInput();
      const defects = validateSegmentInput(
        {
          ...input,
          pedestrian: {
            busy: false,
            accessibleExpected: false,
            accessibleReason: "Night-only walkway with no wheelchair users on record",
          },
        },
        sampleCriteria(),
      );
      expect(codes(defects)).not.toContain("ACCESSIBILITY_REASON_REQUIRED");
    });
  });

  describe("rule 8: missing settings", () => {
    it.each([
      "minVehicleLaneWidth",
      "signAdvanceDistance",
      "widthTolerance",
      "inspectionDeadlineJst",
    ] as const)("reports %s when it is not set", (name) => {
      const defects = validateSegmentInput(
        sampleSiteInput(),
        withCriteria({ [name]: null }),
      );
      expect(defects).toContainEqual({ code: "SETTING_MISSING", subject: name });
    });

    it("reports maxCrossingDistance only when a detour condition is entered", () => {
      const criteria = withCriteria({ maxCrossingDistance: null });
      const withDetour = validateSegmentInput(sampleSiteInput(), criteria);
      const withoutDetour = validateSegmentInput(
        { ...sampleSiteInput(), detour: null },
        criteria,
      );
      expect(withDetour).toContainEqual({
        code: "SETTING_MISSING",
        subject: "maxCrossingDistance",
      });
      expect(withoutDetour).toEqual([]);
    });
  });

  it("returns every defect in rule order without stopping at the first one", () => {
    const input = withSegment(withOccupancy(sampleSiteInput(), { s2: 41 }), { outsideWidth: 0.2 });
    const defects = validateSegmentInput(input, withCriteria({ widthTolerance: null }));
    expect(codes(defects)).toEqual([
      "WIDTH_INVALID",
      "OCCUPANCY_OUT_OF_SEGMENT",
      "SETTING_MISSING",
    ]);
  });
});
