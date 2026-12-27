import { describe, expect, it } from "vitest";
import { createApp } from "../src/worker/app";

describe("GET /health", () => {
  it("responds 200 with a JSON body that has a stable English status", async () => {
    const app = createApp();

    const response = await app.request("/health");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/application\/json/);
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });
});
