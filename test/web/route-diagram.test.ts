import { describe, expect, it } from "vitest";
import en from "../../src/i18n/en.json";
import { renderRouteDiagram, type RouteDiagramView } from "../../src/web/svg/route-diagram";
import { evaluateRouteB } from "../../src/core/routes";
import { sampleCriteria, sampleSiteInput } from "../fixtures/sample-site";

/** The view of the sample site (instructions.md 11.2) with a route B walkway and a few measures. */
function sampleView(overrides: Partial<RouteDiagramView> = {}): RouteDiagramView {
  const input = sampleSiteInput();
  const walkway = evaluateRouteB({
    input,
    criteria: sampleCriteria(),
    planned: [],
    temporaryWalkwayWidth: 1.5,
  }).walkway;
  return {
    title: "Sample site (fictional)",
    segment: input.segment,
    occupancies: input.occupancies,
    walkway,
    measures: [
      { kind: "vehicle_side_fence", s1: 0, s2: 40 },
      { kind: "overhead_protection", s1: 0, s2: 40 },
    ],
    protectionReach: 5,
    signs: [
      { id: "start", content: "pedestrian_route_guidance", s: -12, y: 2.2, bottomHeight: 2.5, visibleToPedestrians: true },
      { id: "note", content: "other", s: 20, y: 0.5, bottomHeight: 2.5, visibleToPedestrians: true },
    ],
    detour: { startCrossing: 30, endCrossing: 45, oppositeWidth: 2.0 },
    labels: en.diagram,
    ...overrides,
  };
}

/** The element of the given type, as the opening tag that carries its data-element attribute. */
function tagsOf(svg: string, element: string): string[] {
  const pattern = new RegExp(`<[a-z]+[^>]*data-element="${element}"[^>]*>`, "g");
  return svg.match(pattern) ?? [];
}

describe("renderRouteDiagram (instructions.md P-08 and 7)", () => {
  it("returns an SVG document with a viewBox", () => {
    const svg = renderRouteDiagram(sampleView());
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("viewBox=");
    expect(svg.trimEnd().endsWith("</svg>")).toBe(true);
  });

  it("draws the sidewalk and the building line", () => {
    const svg = renderRouteDiagram(sampleView());
    expect(tagsOf(svg, "sidewalk")).not.toHaveLength(0);
    expect(tagsOf(svg, "building-line")).toHaveLength(1);
  });

  it("draws the curb as a dashed line, so it differs from the solid building line", () => {
    const svg = renderRouteDiagram(sampleView());
    const [curb] = tagsOf(svg, "curb");
    expect(curb).toMatch(/stroke-dasharray="[^"]+"/);
    const [building] = tagsOf(svg, "building-line");
    expect(building).not.toMatch(/stroke-dasharray/);
  });

  it("draws each occupancy kind with its own hatch pattern", () => {
    const svg = renderRouteDiagram(sampleView());
    const occupancies = tagsOf(svg, "occupancy");
    expect(occupancies.length).toBe(3);
    for (const kind of ["hoarding", "block", "fixed"]) {
      expect(occupancies.some((tag) => tag.includes(`data-kind="${kind}"`))).toBe(true);
    }
    for (const tag of occupancies) {
      expect(tag).toMatch(/fill="url\(#pattern-[a-z]+\)"/);
    }
  });

  it("draws the temporary walkway as a filled band with arrows along its centre", () => {
    const svg = renderRouteDiagram(sampleView());
    expect(tagsOf(svg, "walkway")).toHaveLength(1);
    const [arrows] = tagsOf(svg, "walkway-direction");
    expect(arrows).toMatch(/marker-end="url\(#route-arrow\)"/);
  });

  it("draws the vehicle-side fence as a line with cross symbols", () => {
    const svg = renderRouteDiagram(sampleView());
    const [fence] = tagsOf(svg, "fence");
    expect(fence).toMatch(/stroke-width="3"/);
    expect(svg).toMatch(/data-element="fence-symbol" data-symbol="cross"/);
  });

  it("draws the overhead protection range as a dash-dot line with bracket ends", () => {
    const svg = renderRouteDiagram(sampleView());
    const [overhead] = tagsOf(svg, "overhead-protection");
    expect(overhead).toMatch(/stroke-dasharray="[^"]+"/);
    expect(svg).toMatch(/data-element="overhead-protection-symbol" data-symbol="bracket"/);
  });

  it("draws the falling-object protection zone with a dashed outline, from the building line to its reach", () => {
    const svg = renderRouteDiagram(sampleView());
    const [zone] = tagsOf(svg, "protection-range");
    expect(zone).toMatch(/stroke-dasharray="[^"]+"/);
    expect(zone).toMatch(/fill="none"/);
  });

  it("draws guidance signs as triangles and other signs as squares", () => {
    const svg = renderRouteDiagram(sampleView());
    expect(svg).toMatch(/data-element="sign" data-symbol="triangle"/);
    expect(svg).toMatch(/data-element="sign" data-symbol="square"/);
  });

  it("draws the detour path as a dashed arrow that crosses to the opposite side", () => {
    const svg = renderRouteDiagram(sampleView());
    const [detour] = tagsOf(svg, "detour");
    expect(detour).toMatch(/stroke-dasharray="[^"]+"/);
    expect(detour).toMatch(/marker-end="url\(#route-arrow\)"/);
  });

  it("omits the detour path when the site has no detour condition", () => {
    const svg = renderRouteDiagram(sampleView({ detour: null }));
    expect(tagsOf(svg, "detour")).toHaveLength(0);
  });

  it("escapes the site label, so HTML in it is shown as text", () => {
    const svg = renderRouteDiagram(sampleView({ title: `<img src=x onerror="runPayload()"> & "Site" 'A'` }));
    expect(svg).not.toContain("<img");
    expect(svg).toContain("&lt;img");
    expect(svg).toContain("&amp;");
    expect(svg).toContain("&quot;Site&quot;");
    expect(svg).toContain("&#39;A&#39;");
  });

  it("reads every text label from the labels it is given, so no label is written in the code", () => {
    const labels = { ...en.diagram, sidewalk: "LABEL-FROM-TEST-SIDEWALK", buildingLine: "LABEL-FROM-TEST-BUILDING" };
    const svg = renderRouteDiagram(sampleView({ labels }));
    expect(svg).toContain("LABEL-FROM-TEST-SIDEWALK");
    expect(svg).toContain("LABEL-FROM-TEST-BUILDING");
  });

  it("gives the same output for the same view", () => {
    expect(renderRouteDiagram(sampleView())).toBe(renderRouteDiagram(sampleView()));
  });
});

describe("src/i18n/en.json (diagram labels)", () => {
  const keys = [
    "sidewalk",
    "parking",
    "carriageway",
    "outside",
    "buildingLine",
    "curb",
    "walkway",
    "fence",
    "overheadProtection",
    "protectionRange",
    "signGuidance",
    "signOther",
    "detour",
    "legend",
    "start",
    "finish",
  ];
  const occupancyKeys = ["hoarding", "block", "material", "scaffold", "fixed", "carriageway_fence"];

  it("has a non-empty label for every diagram element and every occupancy kind", () => {
    for (const key of keys) {
      expect(en.diagram[key as keyof typeof en.diagram], key).toMatch(/\S/);
    }
    for (const key of occupancyKeys) {
      expect(en.diagram.occupancy[key as keyof typeof en.diagram.occupancy], key).toMatch(/\S/);
    }
  });

  it("uses no emoji and no exclamation marks in the labels", () => {
    const text = JSON.stringify(en);
    expect(text).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    expect(text).not.toContain("!");
  });
});
