# GitSync — Test Plan

## 1. Testing Strategy
Focus on high-signal tests where a bug would break the GitOps guarantees or security boundaries (no filler coverage tests).

Tooling:
- **Unit & API integration tests:** Vitest (fast, native TypeScript support).
- **Frontend component/render sanity:** TypeScript check (`tsc --noEmit`), Vite build, and live browser verification.
- **Real-mode smoke tests:** Executed against `examples/sample-config-repo/` and local Docker Engine (`29.1.3` / Compose `v2.40.3`).

## 2. Unit Tests (Backend Core Logic)
- **Diff engine:** Detects modified version, replicas, env vars, stopped/missing containers; returns empty diff for identical states (no-op guard).
- **State machine (FSM):** Valid transitions succeed (`idle → detecting → diffing → reconciling → deploying → synced`); invalid/concurrent transitions reject cleanly (`409 CONFLICT`).
- **YAML validator:** Accepts valid `gitsync.yaml` & `docker-compose.yml`; rejects malformed YAML, unexpected paths (`../`), disallowed directives/arbitrary host mounts.
- **Input validation:** Rejects unsafe version strings, out-of-range replicas, oversized env maps, malformed commit SHAs.
- **Persistence:** Atomic save/load round-trip preserves bounded history caps (`50` commits, `100` deployments, `500` events).

## 3. Integration Tests (API & SSE)
- `GET /api/health` returns `200` with accurate dependency flags.
- `GET /api/state` returns valid `SystemSnapshot`.
- `GET /api/events` streams initial `snapshot` event and broadcasts updates after mutations.
- Simulation lifecycle sequence via REST:
  1. `POST /api/simulate/commit` (`1.1.0`) → Desired updates, diff non-empty.
  2. `POST /api/reconcile` → Actual converges to `1.1.0`, status `synced`, deployment record `succeeded`.
  3. `POST /api/simulate/drift` → Actual diverges, status `drifted`, activity logs drift event.
  4. `POST /api/simulate/heal` → Actual returns to `1.1.0`, status `synced`.
  5. `POST /api/settings { simulateNextFailure: true }` + commit + reconcile → status `failed`, Actual stays at previous version.
  6. `POST /api/rollback` → returns to last known good commit, status `synced`.
- Mode guard: calling `/api/simulate/*` while in `real` mode returns `409 MODE_ERROR`.

## 4. End-to-End & Real-Mode Scenarios (Phase 7)
| ID | Scenario | Expected Result |
|----|----------|-----------------|
| E2E-01 | Clean boot in Simulation Mode | Dashboard loads with zero errors, `SIMULATION` badge visible, all 5 architecture nodes interactive. |
| E2E-02 | Version bump & commit (Sim) | Animated flow Git → Controller → Reconciler → Deployer → Docker; Inspector updates Desired & Actual; timeline logs events. |
| E2E-03 | No-op reconcile | Clicking `Sync Now` when synced skips deploy and logs `no_change`. |
| E2E-04 | Drift injection & self-heal | Architecture highlights drift in amber; Inspector shows field diff; Self-Heal restores Desired State. |
| E2E-05 | Failed deploy + rollback | Failure highlighted in brick red; error surfaced in Inspector; Rollback restores previous version cleanly. |
| E2E-06 | Real Git commit detection | Editing version in `examples/sample-config-repo/` and committing updates Desired State in Real Mode. |
| E2E-07 | Real Docker deploy | Reconciling in Real Mode runs `docker compose config` + `up -d`; live container version matches Git. |
| E2E-08 | Real runtime drift | Stopping a managed container is detected as `drifted` and recovered when reconciled. |
| E2E-09 | Responsive & a11y check | Works at 1440px, 1024px, and 390px; keyboard focus reaches controls; reduced-motion respected. |

## 5. Security Verification Checklist
- Confirm zero secrets/tokens appear in frontend build output (`dist/`) or API responses.
- Confirm no `exec()` / shell string interpolation exists in backend Git or Docker adapters.
- Confirm path traversal inputs (`../`) are rejected by config file loader.
- Confirm `docker compose config` runs before any `up -d`.
