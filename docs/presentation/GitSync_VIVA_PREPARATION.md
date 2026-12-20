# GitSync Viva Preparation Guide

> Covers elevator pitches (**30s / 1m / 2m**), **25 likely faculty questions**, **10 challenging architecture & implementation questions**, and **5 limitations & future-scope questions** — all grounded strictly in the implemented GitSync codebase.

---

## Elevator Pitches (Memorize One)

### 30-Second Explanation
> "GitSync is an interactive GitOps Control Center. Instead of manually SSHing into servers and hoping configs match, GitSync treats a GitHub repository as the single source of truth. It detects new commits, validates YAML, compares Desired State with Actual running state, deploys through Docker Compose, detects configuration drift, and recovers safely — all visualized live inside one dashboard."

### 1-Minute Explanation
> "In real software teams, manual deployments cause configuration drift: someone changes a server directly, and Git stops matching production. GitSync solves this by implementing the GitOps control loop end to end. A separate GitHub config repository (`syed-imadulla/gitsync-config`) holds `gitsync.yaml` and `docker-compose.yml`. Our Node/Express controller reads strictly by commit SHA, validates the YAML, and compares Desired State against Actual State observed from Docker — or an explicitly labeled simulator in Simulation Mode. When they diverge, it reconciles; when they already match, a no-op guard skips deployment. It also supports continuous drift detection, bounded auto-healing, and rollback via Git revision pinning without needing `git push` permissions, all pushed live to a React dashboard over Server-Sent Events."

### 2-Minute Explanation
> "Our PBL project, **GitSync: Interactive GitOps Control Center**, demonstrates how modern GitOps works in practice without hiding the mechanics behind black-box tools. Traditional push deployments are fragile because live servers drift away from version control. We built a 5-stage system: **GitHub Config Repo → GitSync Controller → Reconciliation Engine → Deployment Engine → Docker Runtime**. Every piece of state lives inside one authoritative `GitSyncStore` on the backend and streams to our React 19 dashboard via Server-Sent Events (`GET /api/events`), so the top bar, Explorer, custom isometric SVG, Live Inspector, and Activity Log can never disagree. For safety, all Git and Docker commands run via `execFile` with `shell: false`, `GITHUB_TOKEN` stays backend-only, YAML validation blocks files over 64 KB, duplicate keys, aliases, secret-like env keys, and privileged containers, and ports bind to `127.0.0.1`. We support two explicit modes with zero hidden fallbacks: **Simulation Mode** (default, currently active, ideal for zero-credential demos) and **Real Docker Mode** (live-verified in Phases 5–6 for real `v1.0.0 ↔ v2.0.0` deploys, drift detection, self-healing, and revision-pinned rollback). Across 8 Vitest files, 29/29 tests pass with zero production vulnerabilities."

---

## A. 25 Likely Faculty Questions & Clear Answers

1. **What is GitOps in one sentence?**  
   Managing deployments declaratively using a Git repository as the single source of truth, with an automated controller that keeps runtime aligned with Git.

2. **What problem does GitSync solve?**  
   Manual server edits, silent configuration drift, lack of visibility into what is actually running, and risky manual rollbacks.

3. **How is GitSync different from a normal CI/CD pipeline?**  
   A push CI/CD pipeline runs once and forgets. GitSync runs a continuous control loop that watches Git and the live runtime, catching drift and recovering even after deployment finishes.

4. **What is Desired State vs Actual State?**  
   Desired State is what `gitsync.yaml` and `docker-compose.yml` in Git ask for. Actual State is what is truly running right now (observed from Docker or explicitly labeled simulated runtime).

5. **Why is GitHub used as the source of truth?**  
   It provides commit SHAs, history, accountability, diffs, and reproducible rollbacks in one authoritative place.

6. **Why do you have two separate repositories (`GitSync` and `gitsync-config`)?**  
   `GitSync.git` holds the control center's source code; `gitsync-config.git` holds only deployment configuration. Keeping them separate stops code edits from accidentally triggering deployments and prevents GitSync from modifying itself.

7. **What files live in the GitOps config repository?**  
   `gitsync.yaml` (application/service declaration) and `docker-compose.yml` (runtime Compose specification), plus a `README.md`.

8. **What are the 5 stages in your dashboard?**  
   Git Repository (`Git`), GitOps Controller (`Controller`), Reconciliation Engine (`Compare`), Deployment Engine (`Deploy`), and Docker Runtime (`Running App`).

9. **What is configuration drift?**  
   Any change in the live runtime (like a container being stopped or modified manually) that causes Actual State to diverge from Git's Desired State.

10. **What is self-healing?**  
    Automatically restoring a drifted runtime back to the Desired State defined in Git.

11. **What is the difference between Auto-Sync ON and OFF?**  
    OFF detects drift, logs a deduplicated alert, and waits for a human operator. ON automatically triggers self-healing, capped at 2 consecutive attempts.

12. **What is a no-op reconciliation?**  
    When Desired State and Actual State already match (same version, replicas, config hash, healthy containers), GitSync skips `docker compose up` and logs `no_change`.

13. **Does GitSync use Kubernetes?**  
    No. Real deployments use **Docker Compose v2** (`gitsync-demo` stack) — simpler, local-friendly, and honest for a PBL project while demonstrating the exact same GitOps principles.

14. **What are Simulation Mode and Real Docker Mode?**  
    Simulation Mode runs the full deterministic state machine in memory with zero Docker/credential dependencies (default). Real Docker Mode executes real Docker Compose deployments and verifies containers via `ps` and `/version`.

15. **What is the current operating mode right now?**  
    `simulation` (`gitConnected: true` to `syed-imadulla/gitsync-config` at `8f1a159`, `dockerConnected: false`). Real Docker Mode is available in Settings when the daemon is enabled.

16. **How does the frontend stay updated in real time?**  
    Through **Server-Sent Events (`GET /api/events`)**. The backend pushes full `SystemSnapshot` JSON payloads (`< 30 KB`) on every state change plus a 15-second heartbeat.

17. **Why did you use SSE instead of WebSockets or polling?**  
    State flow is unidirectional (server → browser), commands already use REST `POST`, SSE auto-reconnects natively in browsers, and it avoids WebSocket complexity.

18. **How do you store state and history?**  
    Atomically in `backend/data/state.json` (gitignored) by writing a temporary file and renaming it, with bounded caps (`50` commits, `100` deployments, `500` events).

19. **Why did you build a custom isometric SVG instead of React Flow?**  
    There are exactly 5 fixed stages. A handcrafted SVG + Framer Motion keeps bundle size lean, avoids a heavy graph dependency, and matches the control-center aesthetic directly.

20. **How do you verify a Real Mode deployment actually succeeded?**  
    GitSync never copies Desired State into Actual State. After `docker compose up -d`, it independently runs `docker compose ps --format json` and probes `http://127.0.0.1:8080/version`.

21. **How does rollback work in GitSync?**  
    In Real Mode, it uses **Git revision pinning**: reads config from a verified historical commit SHA, validates and deploys it through Docker, verifies `/version`, and saves `pinnedCommitSha`.

22. **What is the Activity Log used for?**  
    It records an audit trail of every commit check, reconcile, no-op skip, deploy, drift event, heal, rollback, and error — capped at the latest 500 events.

23. **How many automated tests do you have?**  
    `29/29` Vitest unit and integration tests passing across `8` test files (verified in Phase 7 QA), plus strict TypeScript, ESLint, Vite build, and Playwright responsive checks.

24. **What is the sample application deployed by Docker Compose?**  
    `GitSync Sample App` (`examples/sample-app/`), a zero-dependency Node HTTP server packaged in a non-root `node:24-alpine` container exposing `/`, `/health`, and `/version` on `127.0.0.1:8080`.

25. **Why does the demo stack keep Redis internal-only?**  
    Host port `6379` is commonly occupied by existing services (like `saveit-redis` on this machine), so keeping Redis internal avoids port collisions while keeping the app network-isolated.

---

## B. 10 Challenging Architecture & Implementation Questions

1. **How do you prevent race conditions when two users click `Sync Now` simultaneously?**  
   `GitSyncStore.runExclusive()` enforces a single-flight lock. Overlapping reconcile, deploy, or rollback requests immediately return `409 Conflict` instead of racing Docker.

2. **How do you prevent uncommitted local edits from affecting Desired State?**  
   `GitService` reads files strictly by commit SHA (`git show <sha>:<file>`), never from raw dirty working-tree files. It also surfaces `hasUncommittedChanges` as a warning.

3. **Why did you choose Git revision pinning over `git revert` + push for rollback?**  
   Option A keeps GitSync **read-only** — no write/push credentials on GitHub — and prevents accidental repository mutation. Persisting `pinnedCommitSha` stops Auto-Sync from overwriting the rollback until `POST /api/git/unpin` is explicitly called.

4. **How do you prevent an infinite self-healing crash loop?**  
   `RealReconciler` tracks `autoHealAttempts` and caps automatic remediation at **2 consecutive attempts** (`autoHealAttempts < 2`). The counter resets only after a healthy tick.

5. **How do you handle a Docker daemon outage differently from container drift?**  
   If `docker.checkAvailability()` fails, GitSync sets `dockerConnected: false`, `syncStatus: "unknown"`, and logs the actual error message. It never falsely labels an unreachable daemon as application drift and never silently falls back to Simulation Mode.

6. **How do you stop alert spam during prolonged drift?**  
   `RealReconciler` computes `driftKey = observed.driftReasons.join("|")` and compares it against `lastDriftKey`. New drift events are logged only when the drift signature actually changes.

7. **How do you prevent YAML bombs, secret leakage, and malicious Compose files?**  
   `yamlValidator.ts` enforces: `64 KB` max size, strict `core` schema, `uniqueKeys: true`, `maxAliasCount: 0`, allowlisted Compose service keys, localhost-only port bindings, max 20 env vars, and regex rejection of `TOKEN`/`SECRET`/`PASSWORD`/`API_KEY` env keys, `privileged: true`, host networking, and Docker socket mounts.

8. **How do you eliminate command injection when invoking Git and Docker CLIs?**  
   Both `GitCommandRunner` and `DockerCommandRunner` use `child_process.execFile` with fixed argument arrays and `shell: false`. Static security scanning confirmed zero `exec(`, `execSync(`, `sh -c`, or `shell: true` occurrences.

9. **Why send full `SystemSnapshot` payloads over SSE instead of incremental JSON deltas?**  
   With bounded history caps (`50/100/500`), snapshots stay under `30 KB`. Sending full snapshots eliminates missed-delta desynchronization bugs and keeps frontend state logic tiny and deterministic.

10. **What happens if `POST /api/rollback` is called in Real Mode?**  
    Previously in Phase 5 it routed to `simulator.rollback()`, which we caught and fixed in Phase 6 prerequisite (`2cff2fd`). Now it strictly routes by `controller.mode`: `real` → `realReconciler.rollback()`, `simulation` → `simulator.rollback()`, rejecting invalid modes with `409 MODE_ERROR`.

---

## C. 5 Questions on Limitations & Future Improvements

1. **Have you tested authenticated private GitHub repositories live?**  
   No — honestly, our live-verified config repo (`syed-imadulla/gitsync-config`) is public. Backend `GITHUB_TOKEN` handling and secret redaction are unit-tested, and live private-repo testing is the next verification step.

2. **Are there any known dependency vulnerabilities?**  
   Zero **production** vulnerabilities (`npm audit --omit=dev`). Three dev-only notices exist under `vitest` (`tinypool`, `@vitest/mocker`), left unchanged to avoid unrequested breaking upgrades.

3. **What happens if someone clicks Real Docker Mode on a laptop without Docker?**  
   `enableRealMode()` rejects cleanly with a real `MODE_ERROR` message and keeps Simulation Mode intact — zero silent fallback or fake healthy status.

4. **How would you scale GitSync beyond a single demo stack?**  
   Add GitHub webhook push triggers (alongside polling), multi-environment promotion (`staging` → `production`), structured metrics/alerting export, and eventually a pluggable orchestrator adapter (e.g., Kubernetes) behind the existing reconciler interface.

5. **Is GitSync ready to replace Argo CD in production?**  
   No — and it doesn't claim to. It is a scoped educational PBL control center demonstrating the core declarative GitOps principles cleanly with Docker Compose, assuming a trusted local operator.
