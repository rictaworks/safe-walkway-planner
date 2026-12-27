import { describe, expect, it } from "vitest";
import { SAMPLE_SITE } from "../../src/worker/sample-site";
import { sampleSiteInput } from "../fixtures/sample-site";

describe("sample site template (instructions.md 11.2)", () => {
  it("matches the sample site that the Domain Core tests use", () => {
    const input = sampleSiteInput();
    expect(SAMPLE_SITE.segment).toEqual(input.segment);
    expect(SAMPLE_SITE.occupancies).toEqual(input.occupancies);
    expect(SAMPLE_SITE.overhead).toEqual(input.overhead);
    expect(SAMPLE_SITE.pedestrian).toEqual(input.pedestrian);
    expect(SAMPLE_SITE.detour).toEqual(input.detour);
  });

  it("is labelled as fictional and has a construction period", () => {
    expect(SAMPLE_SITE.label).toContain("fictional");
    expect(SAMPLE_SITE.period.from <= SAMPLE_SITE.period.to).toBe(true);
  });
});
