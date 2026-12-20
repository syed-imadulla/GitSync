# GitSync — Skills Usage & Verification

This document records the **actual verified status, capabilities, and constraints** of the four skills referenced in the project prompt (checked 2026-12-20).

## Summary Matrix

| Skill | Installed Status | Actual Verified Capability | Planned Role in GitSync |
|-------|------------------|----------------------------|-------------------------|
| **gsd-core** (`1.14.0`) | Installed at `~/.gemini/antigravity/gsd-core/` (+ `gsd-*` skills). Named subagents are **not** installed. | Phased planning, `.planning/` memory (`PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md`, `STATE.md`), `gsd-tools.cjs` queries, phase execution/verification discipline. | Project charter, roadmap, phase tracking, state updates, completion gates across Phases 0–8 (run inline without named GSD subagents). |
| **graphify** (`0.9.130`) | Globally installed (CLI on `PATH`, `graphify` + `gsd-graphify` skills). | AST-based code knowledge graph (free, no API key), semantic extraction for docs/images, god nodes, community detection, `query`/`path`/`explain`, interactive HTML + `GRAPH_REPORT.md`. | Deferred during Phase 0 (no source code yet). Build/update code graph starting Phase 1/3 to map frontend↔backend dependencies, state flow, and impact analysis before refactors. |
| **gravitas** | Installed as workspace skill at `.agents/skills/gravitas/SKILL.md` (not global CLI). | Engineering reliability runtime (6 invariants: ground before mutating, stay in declared scope, completion needs evidence, never exact-retry a failure, satisfy the contract, say what you can't verify). **Not** a UI/design skill. | Followed manually during Phase 1 (re-verified environment, stayed inside Phase 1 scope, ran fresh checks, reported Chrome remote-debugging limitation honestly). |
| **ponytail** | Globally installed (`ponytail`, `ponytail-review`, `ponytail-audit`, `ponytail-debt`) and **active via global user rules**. | Lazy senior dev mode: smallest complete change, YAGNI, zero unnecessary abstractions/dependencies, reuse existing code, one test/self-check for new non-trivial logic, code review & repo audit. **Not** a frontend/design skill. | Active across every phase to keep architecture lean, avoid bloat/over-engineering, and run `ponytail-audit` / `ponytail-review` in Phase 7 (QA & cleanup). |

## Complementary Installed Skills (Available When Needed)
Because `ponytail` is lean-engineering (not visual design) and `gravitas` is reliability discipline (not installed as plugin), the following **already installed** skills may assist where appropriate:
- `frontend-design` / `tailwind-patterns` / `react-patterns` — Phase 2 UI implementation (warm-dark theme, component structure, Tailwind v4 tokens).
- `clean-code` — Code clarity checks when needed.

## Verification & Invocation Notes
- **Never claim a skill was invoked if it was not.**
- `gsd-core` was initialized via `node ~/.gemini/antigravity/gsd-core/bin/gsd-tools.cjs query init.new-project` in Phase 0. Note: `agents_installed: false` was returned, so inline execution replaces subagent spawns (`gsd-project-researcher`, `gsd-research-synthesizer`, `gsd-roadmapper`).
- `graphify` was verified via `graphify --version` (`0.9.130`). Initial code graph built in Phase 1 via `graphify update .` (`graphify-out/`: 733 nodes, 856 edges, 46 communities; queried `createApp()` and `fetchHealth()`). Note: `.agents/` was also indexed — exclude it if a pure GitSync-only graph is preferred in Phase 2+.
- `gravitas` workspace skill (`.agents/skills/gravitas/SKILL.md`) was read directly in Phase 1; native hooks/CLI are not active in this session.
- `ponytail` is enforced continuously via `<RULE[user_global]>`; Phase 1 & Phase 2 `ponytail-review` passed with zero must-fix findings.
- `frontend-design`, `tailwind-patterns`, and `react-patterns` were read and applied in Phase 2 (zero extra dependencies, CSS-first Tailwind v4 tokens, clean composition).
- Playwright MCP (`browser_navigate`, `browser_resize`, `browser_take_screenshot`, `browser_console_messages`, `browser_close`) verified live Phase 2 rendering at `1440x900`, `768x1024`, and `390x844`, Phase 7 QA (`1440x900`, `1280x800`, `1024x768`, `360x780`), and Phase 8 `1920x1080` showcase HTML→PNG export (plus fresh `360x780` re-check) with **0 console errors/warnings**.
