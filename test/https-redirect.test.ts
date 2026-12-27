import { describe, expect, it } from "vitest";
import { createApp } from "../src/worker/app";

describe("plain HTTP requests", () => {
  it("are redirected to the same address over HTTPS when the edge reports the http scheme", async () => {
    const app = createApp();

    const response = await app.request("/plan/site?step=2", {
      headers: { "cf-visitor": '{"scheme":"http"}' },
    });

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://localhost/plan/site?step=2");
  });

  it("are served as they are when the edge reports the https scheme, and for local requests without the header", async () => {
    const app = createApp();

    const secure = await app.request("/health", { headers: { "cf-visitor": '{"scheme":"https"}' } });
    const local = await app.request("/health");

    expect(secure.status).toBe(200);
    expect(local.status).toBe(200);
  });
});
