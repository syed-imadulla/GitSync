import http from "node:http";

const PORT = Number.parseInt(process.env.PORT ?? "8080", 10);
const VERSION = process.env.APP_VERSION?.trim() || "0.0.0";
const APP_NAME = "GitSync Sample App";

const HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${APP_NAME} — v${VERSION}</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #1a1816; color: #f2ece6; font-family: system-ui, sans-serif; }
      main { padding: 2rem 2.5rem; border: 1px solid #342e2a; border-radius: 12px; background: #24201e; text-align: center; }
      .ver { display: inline-block; margin-top: .75rem; padding: .35rem .8rem; border-radius: 999px; background: #48281c; border: 1px solid #7a3e27; color: #d6744a; font-family: monospace; font-weight: 700; }
      p { color: #b9aea5; font-size: .9rem; margin: .5rem 0 0; }
    </style>
  </head>
  <body>
    <main>
      <h1>${APP_NAME}</h1>
      <div class="ver">v${VERSION}</div>
      <p>Deployed by GitSync via Docker Compose</p>
    </main>
  </body>
</html>`;

const server = http.createServer((req, res) => {
  const url = (req.url ?? "/").split("?")[0];
  if (url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", application: APP_NAME, version: VERSION }));
    return;
  }
  if (url === "/version") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ application: APP_NAME, version: VERSION }));
    return;
  }
  if (url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(HTML);
    return;
  }
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[sample-app] ${APP_NAME} v${VERSION} listening on :${PORT}`);
});
