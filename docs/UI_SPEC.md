# GitSync — UI & Visual Design Specification

## 1. Visual Reference
Primary reference: the two provided **OS Visualized** screenshots.
Style direction: **Warm Dark Technical Interface + Terracotta + Cream Isometric Visualizations**.

Avoid strictly:
- Purple/blue gradients, neon glow, cyberpunk styling.
- Generic glassmorphism or excessive pill/rounded card clutter.
- Decorative animations unrelated to actual GitOps state.
- Any course/lesson UI (no chapters, quizzes, progress bars, or "You'll learn" cards).

## 2. Design Tokens (`frontend/src/styles/tokens.css`)

```css
:root {
  /* Surfaces */
  --bg-canvas: #1a1816;          /* Main matte dark charcoal background */
  --bg-panel: #24201e;           /* Elevated cards, explorer, inspector */
  --bg-panel-inset: #1e1b19;     /* Inset comparison boxes, code/diff blocks */
  --bg-selected: #48281c;        /* Active nav / selected node pill */
  --bg-hover: #2d2724;           /* Subtle interactive hover */

  /* Borders */
  --border-subtle: #342e2a;      /* Default panel dividers & card edges */
  --border-accent: #7a3e27;      /* Selected item / active tab border */

  /* Accents & Illustration Palette */
  --accent-primary: #d6744a;     /* Primary terracotta CTA, active dots, traces */
  --accent-secondary: #c98160;   /* Muted terracotta highlights, secondary badges */
  --cream-top: #d8c8b8;          /* Isometric platform top faces */
  --cream-highlight: #e6dacd;    /* Lit isometric edges & bevels */
  --stone-side: #8e8074;         /* Isometric vertical side walls */
  --stone-shadow: #5c5249;       /* Isometric deep shadow faces */
  --hardware-dark: #2f2a26;      /* Dark chip/container details inside SVGs */

  /* Typography */
  --text-primary: #f2ece6;       /* Headings, active labels */
  --text-secondary: #b9aea5;     /* Descriptions, body copy */
  --text-muted: #847970;         /* Timestamps, metadata, counts */

  /* Semantic Status (Warm-harmonized, always paired with icon + text) */
  --status-synced: #7ea87b;      /* Muted sage green */
  --status-syncing: #d6744a;     /* Terracotta pulse */
  --status-drifted: #d8a24a;     /* Warm amber */
  --status-failed: #c9584a;      /* Muted brick red */
  --status-sim: #c98160;         /* Simulation badge tint */

  /* Radii & Shadows */
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 12px;
  --shadow-platform: 0 18px 28px rgba(0, 0, 0, 0.45);
  --shadow-panel: 0 6px 20px rgba(0, 0, 0, 0.25);
}
```

## 3. Single-Page Dashboard Layout

Matches the exact visual hierarchy of the reference screenshots, repurposed 100% for GitOps:

```text
+------------------------------------------------------------------------------+
| [Hex] GitSync  |  Repo/Branch  |  SIMULATION/REAL  | Auto-Sync | Sync | Gear |  56px
+----------------+--------------------------------------------+----------------+
| SYSTEM         |  GitSync Control Center         [Synced]   | INSPECTOR      |
| EXPLORER       |  One Repository. One Source of Truth.      | • Component    |
|                |                                            |                |
| ▸ Repository   |          [1. Git Repository]               | Desired | Actual|
| ▸ Config Files |                   │                        |  v1.2  |  v1.2 |
| ▸ App Services |  [2. Controller] ─┼─ [3. Reconciler]       |                |
| ▸ Infra        |                   │                        | Container Info |
| ▸ Environments |  [4. Deployer]  ──┴─ [5. Docker Runtime]   | Last Reconcile |
| ▸ History      |                                            | Errors/Warns   |
| ▸ Activity Log |     (Interactive Isometric SVG Canvas)     |                |
+----------------+--------------------------------------------+----------------+
| Simulator: [Commit v] [Config] [Drift] [Heal] [Fail Test] [Rollback] [Reconcile] | 60px
+------------------------------------------------------------------------------+
```

## 4. Panel Specifications

### A. Top Navigation Bar (`56px`)
- **Left:** Terracotta isometric cube logo + `GitSync` (`#F2ECE6`) + `GitOps Control Center` (`#B9AEA5`).
- **Center:** Compact status pills: Repo (`sample-config-repo`), Branch (`main`), GitHub/Git status indicator, Operating mode badge (`SIMULATION` or `REAL`).
- **Right:** `Auto-Sync` toggle, `Sync Now` button (terracotta when pending/drifted), `Activity` drawer toggle (with unread count badge), `Settings / System Status` icon button.

### B. Left System Explorer (`240px`, collapsible on narrow screens)
- Real resource tree only:
  - `Repository` (overview, latest commit SHA, remote status)
  - `Config Files` (`gitsync.yaml`, `docker-compose.yml`)
  - `Application Services` (e.g., `web-app`)
  - `Infrastructure Services` (e.g., `redis` / health sidecar if present)
  - `Environments` (`production`)
  - `Deployment History` (recent deploys with commit SHA + status)
  - `Activity Log` (opens/focuses live timeline drawer)
- Active item uses `--bg-selected` (`#48281C`), `--border-accent` (`#7A3E27`), and a leading terracotta radio dot — matching screenshot 1/2.

### C. Central Interactive Isometric Architecture
- Custom inline SVG with `viewBox` scaling smoothly to fill the center canvas.
- **5 Isometric Platform Nodes** built in warm cream/stone/dark-hardware isometric geometry:
  1. `Git Repository` — Isometric stacked manifest card + commit marker badge.
  2. `GitOps Controller` — Central isometric hub cube (visual centerpiece, analogous to the "OS" hub in screenshot 1).
  3. `Reconciliation Engine` — Isometric dual-scale/diff tray comparing Desired vs Actual blocks.
  4. `Deployment Engine` — Isometric pipeline/box emitter preparing Compose apply steps.
  5. `Docker Runtime Environment` — Isometric container rack showing live service instances + health dot.
- **State-Driven Animations** (powered by Framer Motion + CSS dash offsets, honoring `prefers-reduced-motion`):
  - `detecting`: amber/terracotta packet travels `Git Repo → Controller`.
  - `diffing` / `reconciling`: packet travels `Controller → Reconciler`; subtle highlight pulse on diff tray.
  - `deploying`: animated flow `Reconciler → Deployment Engine → Docker Runtime`.
  - `synced`: calm steady muted-sage trace indicators; no distracting looping flashes.
  - `drifted`: warm amber dashed outline on `Docker Runtime` + warning glyph.
  - `healing`: focused terracotta pulse `Controller → Reconciler → Deployment Engine → Docker Runtime`.
  - `failed`: brick-red alert indicator on `Deployment Engine` / `Docker Runtime` with error label.
  - `rolling_back`: reverse trace pulse back to previous stable commit.

### D. Right Live System Inspector (`320px`)
- Mirrors the crisp right card layout from screenshot 2:
  - Header: component type label + status pill (`• Synced`, `• Drifted`, `• Syncing`, `• Failed`).
  - Side-by-side **Desired vs Actual** inset card (exact visual analogy to `Concurrency | Parallelism` in screenshot 2!).
  - Key metadata grid: Version, Commit SHA, Container Status, Last Reconcile Time, Data Source (`SIMULATED` or `DOCKER`).
  - Errors / Warnings card (when present, clearly separated; never silently swallowed).
  - Compact recent events preview linking to the full Activity Log drawer.

### E. Bottom Deployment Simulator Bar (`60px`)
- Mirrors the docked bottom bar from screenshots 1 & 2.
- Left: Current mode label + latest commit SHA + active version.
- Center: Compact interactive action pills:
  - Version selector (`v1.0`, `v1.1`, `v1.2`, `v2.0`) + `Commit`
  - `Edit Config` (opens lightweight modal/drawer for allowed config fields)
  - `Inject Drift`
  - `Self-Heal`
  - `Test Fail` toggle
  - `Rollback`
- Right: Primary terracotta CTA button (`Reconcile →`).

### F. Activity Timeline & Logs Drawer
- Accessible from Top Bar `Activity` button, Left Explorer `Activity Log`, or Inspector link.
- Slide-over bottom or right drawer showing filterable chronological records (`all`, `git`, `reconcile`, `deploy`, `drift`, `error`).
- Clearly tags each event with timestamp, severity, source (`simulated` | `real`), and summary message.

## 5. Responsive Behavior
- **Desktop (≥ 1280px):** Full 3-column layout (Explorer + Isometric Canvas + Inspector) + Top Bar + Bottom Simulator.
- **Tablet (768px–1279px):** Explorer collapses into a toggleable left drawer; Architecture Canvas + Inspector remain visible or stack cleanly.
- **Mobile (< 768px):** Top bar wraps compactly; Explorer and Inspector open as slide-over drawers; Architecture SVG remains scrollable/zoom-safe without clipping labels.

## 6. Typography
- Headings & UI: Clean geometric/humanist sans (`Inter` or system UI fallback).
- Code, commit SHAs, versions, YAML, diffs, timestamps: Monospace (`JetBrains Mono` or system mono fallback).
- Minimum readable font size: `12px` for secondary metadata, `13–14px` for body, `20–24px` for canvas title.
