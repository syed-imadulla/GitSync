import { createAppContext } from "./app.js";

const HOST = process.env.HOST?.trim() || "127.0.0.1";
const rawPort = Number.parseInt(process.env.PORT ?? "3000", 10);
const PORT = Number.isInteger(rawPort) && rawPort > 0 && rawPort < 65536 ? rawPort : 3000;

const ctx = createAppContext();
const server = ctx.app.listen(PORT, HOST, () => {
  console.log(`[gitsync-backend] listening on http://${HOST}:${PORT}`);
});

function shutdown(signal: string): void {
  console.log(`[gitsync-backend] received ${signal}, shutting down`);
  ctx.dispose();
  server.close(() => process.exit(0));
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
