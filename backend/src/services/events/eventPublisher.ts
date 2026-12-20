import type { Response } from "express";
import type { SystemSnapshot } from "../../types/domain.js";

export class EventPublisher {
  private readonly clients = new Set<Response>();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private readonly heartbeatMs: number;

  constructor(heartbeatMs = 15000) {
    this.heartbeatMs = heartbeatMs;
  }

  addClient(res: Response, initialSnapshot: SystemSnapshot): void {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    this.clients.add(res);
    this.writeEvent(res, "snapshot", initialSnapshot);
    this.ensureHeartbeat();

    res.on("close", () => {
      this.clients.delete(res);
      if (this.clients.size === 0) {
        this.stopHeartbeat();
      }
    });
  }

  broadcastSnapshot(snapshot: SystemSnapshot): void {
    for (const client of this.clients) {
      this.writeEvent(client, "snapshot", snapshot);
    }
  }

  clientCount(): number {
    return this.clients.size;
  }

  closeAll(): void {
    this.stopHeartbeat();
    for (const client of this.clients) {
      try {
        client.end();
      } catch {
        // Ignore already-closed sockets during shutdown.
      }
    }
    this.clients.clear();
  }

  private writeEvent(res: Response, event: string, data: unknown): void {
    if (res.writableEnded || res.destroyed) {
      this.clients.delete(res);
      return;
    }
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      this.clients.delete(res);
    }
  }

  private ensureHeartbeat(): void {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      const payload = { ts: new Date().toISOString() };
      for (const client of this.clients) {
        this.writeEvent(client, "heartbeat", payload);
      }
    }, this.heartbeatMs);
    this.heartbeatTimer.unref?.();
  }

  private stopHeartbeat(): void {
    if (!this.heartbeatTimer) return;
    clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }
}
