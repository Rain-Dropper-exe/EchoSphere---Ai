# Discord Clone (Learning Project)

A Discord-style real-time chat platform built incrementally from V1 (skeleton & Docker Compose) through auth, messaging, real-time sockets, files, voice/video, DevOps automation, and AI agent apps.

## Repository layout

```text
client/            React + Vite + TailwindCSS frontend
server/            Express + TypeScript + Prisma + Redis API
packages/shared/   Shared Zod schemas and TypeScript types (@discord/shared)
infra/             Dockerfiles (and later CI/CD, Ansible, Helm, Terraform)
docs/              Plans, roadmap, scopes, progress, and learning explanations
```

## Quick start (Docker Compose)

1. Copy the environment template:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL, Redis, server, and client with hot reload:
   ```bash
   docker compose up --build
   ```
3. Verify the running services:
   - Frontend: <http://localhost:5173>
   - Server liveness: <http://localhost:3001/health>
   - Server readiness (Postgres + Redis): <http://localhost:3001/ready>

To apply the initial Prisma database migration inside the running server container:

```bash
docker compose exec server pnpm --filter server prisma migrate deploy
```

To stop everything (keeping database/Redis volumes):

```bash
docker compose down
```

## Local checks (pnpm workspaces)

Requires Node.js >= 22 and pnpm >= 9.

```bash
pnpm install
pnpm --filter @discord/shared build
pnpm -r typecheck
pnpm -r lint
pnpm -r test
pnpm format:check
```

## Documentation

- Project rules: [`AGENTS.md`](./AGENTS.md)
- Roadmap & version scopes: [`docs/ROADMAP.md`](./docs/ROADMAP.md), [`docs/SCOPES.md`](./docs/SCOPES.md)
- Current progress: [`docs/PROGRESS.md`](./docs/PROGRESS.md)
