import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHealth } from "./api";

describe("fetchHealth API client", () => {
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
});
