# GitSync Sample App

Minimal zero-dependency Node.js HTTP service deployed by GitSync in Real Docker Mode.

- `GET /` — Warm-dark status page displaying the running version
- `GET /health` — JSON health check (`{"status":"ok","application":"GitSync Sample App","version":"..."}`)
- `GET /version` — JSON version endpoint (`{"application":"GitSync Sample App","version":"..."}`)

Runs as non-root `node` user inside `node:24-alpine`, stamped with `LABEL io.gitsync.app-version`.
