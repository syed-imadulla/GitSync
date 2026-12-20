import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHealth } from "./api";
import { App } from "../App";

describe("frontend foundation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fetchHealth returns validated response on 200 OK", async () => {
    const payload = {
      status: "ok",
      mode: "simulation",
      dockerConnected: false,
      gitConnected: false,
      uptimeSec: 4,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => payload,
      })
    );

    await expect(fetchHealth()).resolves.toEqual(payload);
  });

  it("fetchHealth throws on non-200 HTTP response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
      })
    );

    await expect(fetchHealth()).rejects.toThrow("HTTP 503");
  });

  it("fetchHealth rejects malformed payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: "bad" }),
      })
    );

    await expect(fetchHealth()).rejects.toThrow("Invalid health response payload");
  });

  it("App renders Phase 1 smoke check markup cleanly", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain("GitSync");
    expect(html).toContain("Backend Health");
    expect(html).toContain("Design tokens loaded");
  });
});
