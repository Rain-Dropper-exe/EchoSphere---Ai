# Infrastructure (`infra/`)

This folder holds all deployment, container, and automation configuration for the project.

## Current contents (V1)

- `docker/server.Dockerfile` — Development image for the Express/TypeScript API server (`tsx watch`).
- `docker/client.Dockerfile` — Development image for the React + Vite frontend (bound to `0.0.0.0:5173`).

Root `docker-compose.yml` builds these images alongside official `postgres:16-alpine` and `redis:7-alpine` containers on a shared bridge network with named volumes and healthchecks.

## Planned additions (later versions)

Later versions in `docs/ROADMAP.md` will add production Dockerfiles, CI/CD pipelines, Ansible playbooks, Helm charts, and Terraform modules here.
