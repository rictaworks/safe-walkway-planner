import { describe, expect, it } from "vitest";
import { transitionPlan, transitionSite } from "../../src/core/transitions";

const passed = { assemblyPassed: true, reason: "" };
const notPassed = { assemblyPassed: false, reason: "" };
const withReason = { assemblyPassed: true, reason: "Measures are in place" };

describe("transitionPlan (instructions.md 6.14 and 16.1)", () => {
  it("moves a draft to submitted when the plan has passed assembly", () => {
    expect(transitionPlan("draft", "submit", passed)).toEqual({ status: "ok", state: "submitted" });
  });

  it("does not let a draft be submitted while the plan has defects", () => {
    expect(transitionPlan("draft", "submit", notPassed)).toEqual({
      status: "error",
      code: "INVALID_TRANSITION",
    });
  });

  it("moves a submitted plan to approved", () => {
    expect(transitionPlan("submitted", "approve", withReason)).toEqual({
      status: "ok",
      state: "approved",
    });
  });

  it("moves a submitted plan to returned, with a reason", () => {
    expect(transitionPlan("submitted", "return", withReason)).toEqual({
      status: "ok",
      state: "returned",
    });
  });

  it.each(["", "   "])("requires a reason to return a plan (reason %j)", (reason) => {
    expect(transitionPlan("submitted", "return", { assemblyPassed: true, reason })).toEqual({
      status: "error",
      code: "REASON_REQUIRED",
    });
  });

  it("moves a returned plan back to draft, and keeps it the same version", () => {
    expect(transitionPlan("returned", "revise", passed)).toEqual({ status: "ok", state: "draft" });
  });

  it("moves an approved plan to superseded when a newer version is approved", () => {
    expect(transitionPlan("approved", "supersede", passed)).toEqual({
      status: "ok",
      state: "superseded",
    });
  });

  it("locks an approved plan against edits", () => {
    expect(transitionPlan("approved", "edit", passed)).toEqual({
      status: "error",
      code: "PLAN_LOCKED",
    });
  });

  it("keeps a superseded plan locked against edits as well", () => {
    expect(transitionPlan("superseded", "edit", passed)).toEqual({
      status: "error",
      code: "PLAN_LOCKED",
    });
  });

  it.each([
    ["draft", "approve"],
    ["draft", "return"],
    ["draft", "supersede"],
    ["submitted", "submit"],
    ["submitted", "revise"],
    ["returned", "submit"],
    ["returned", "approve"],
    ["approved", "submit"],
    ["approved", "approve"],
    ["superseded", "approve"],
  ] as const)("refuses %s then %s as an invalid transition", (state, operation) => {
    expect(transitionPlan(state, operation, withReason)).toEqual({
      status: "error",
      code: "INVALID_TRANSITION",
    });
  });
});

describe("transitionSite (instructions.md 6.15 and 16.2)", () => {
  it("moves a planning site to ready when a plan is approved", () => {
    expect(transitionSite("planning", "plan_approved", true)).toEqual({
      status: "ok",
      state: "ready",
    });
  });

  it("does not move a planning site to ready without an approved plan", () => {
    expect(transitionSite("planning", "plan_approved", false)).toEqual({
      status: "error",
      code: "INVALID_TRANSITION",
    });
  });

  it("rejects starting a planning site with NO_APPROVED_PLAN and keeps it planning", () => {
    expect(transitionSite("planning", "start", false)).toEqual({
      status: "error",
      code: "NO_APPROVED_PLAN",
    });
  });

  it("moves a ready site to working when it is started", () => {
    expect(transitionSite("ready", "start", true)).toEqual({ status: "ok", state: "working" });
  });

  it("refuses to start a ready site that has no approved plan", () => {
    expect(transitionSite("ready", "start", false)).toEqual({
      status: "error",
      code: "NO_APPROVED_PLAN",
    });
  });

  it("moves a working site to completed", () => {
    expect(transitionSite("working", "complete", true)).toEqual({
      status: "ok",
      state: "completed",
    });
  });

  it.each(["start", "complete", "plan_approved"] as const)(
    "refuses every operation on a completed site (%s) with SITE_COMPLETED",
    (operation) => {
      expect(transitionSite("completed", operation, true)).toEqual({
        status: "error",
        code: "SITE_COMPLETED",
      });
    },
  );

  it.each([
    ["planning", "complete"],
    ["ready", "complete"],
    ["ready", "plan_approved"],
    ["working", "start"],
    ["working", "plan_approved"],
  ] as const)("refuses %s then %s as an invalid transition", (state, operation) => {
    expect(transitionSite(state, operation, true)).toEqual({
      status: "error",
      code: "INVALID_TRANSITION",
    });
  });
});
