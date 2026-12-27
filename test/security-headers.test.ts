import { describe, expect, it } from "vitest";
import { createApp } from "../src/worker/app";

describe("security response headers", () => {
  it("sets nosniff, a transport policy and a referrer policy on every response, including errors", async () => {
    const app = createApp();

    for (const path of ["/health", "/about", "/no-such-page"]) {
      const response = await app.request(path);

      expect(response.headers.get("x-content-type-options"), path).toBe("nosniff");
      expect(response.headers.get("strict-transport-security"), path).toBe("max-age=31536000");
      expect(response.headers.get("referrer-policy"), path).toBe("no-referrer");
    }
  });
});
