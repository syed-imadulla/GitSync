# Sample GitOps Configuration Repository

This repository is the **declarative source of truth** monitored by GitSync in Phase 4+.

- `gitsync.yaml` — Application metadata, target environment, version, and service roles.
- `docker-compose.yml` — Safe Compose subset describing desired services (`web-app`, `redis`).

Edit and commit changes here (never inside GitSync's own application repository) to test real Git polling and YAML validation.
