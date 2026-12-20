import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAppContext, type AppContext } from "../app.js";

describe("GET /api/health", () => {
  let ctx: AppContext;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    ctx = createAppContext({ stateFilePath: null, stepDelayMs: 0, enablePolling: false });
    await new Promise<void>((resolve) => {
      server = ctx.app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    ctx.dispose();
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("returns truthful ok health payload matching API_CONTRACT", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");

    const data = (await res.json()) as Record<string, unknown>;
    expect(data.status).toBe("ok");
    expect(data.mode).toBe("simulation");
    expect(data.dockerConnected).toBe(false);
    expect(data.gitConnected).toBe(false);
    expect(typeof data.uptimeSec).toBe("number");
    expect(data.uptimeSec as number).toBeGreaterThanOrEqual(0);
  });

  it("returns structured 404 JSON for unknown /api routes", async () => {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    expect(res.status).toBe(404);

    const data = (await res.json()) as Record<string, unknown>;
    expect(data).toEqual({
      error: "API endpoint not found",
      code: "NOT_FOUND",
    });
  });
});
