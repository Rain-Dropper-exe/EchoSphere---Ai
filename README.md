# EchoSphere

Real-time spaces for focused teams and communities.

EchoSphere combines organized Spaces and Rooms, instant messaging with reactions and replies, direct messages, full-text search, file sharing, webhooks, slash commands, and WebRTC voice, video, and screen sharing in a single monorepo.

Repository: <https://github.com/Rain-Dropper-exe/EchoSphere---Ai.git>

## Architecture

```text
client/            React + Vite + TailwindCSS frontend (@echosphere/client)
server/            Express + TypeScript + Prisma + Redis API & BullMQ worker
media/             Standalone mediasoup SFU service for voice, video & screen share
packages/shared/   Shared brand, terminology, Zod schemas & types (@echosphere/shared)
infra/             Dockerfiles and infrastructure definitions
scripts/           Verification, smoke test, and release scripts
docs/              Design brief, product spec, plans, and architecture notes
```

## Quick Start (Docker Compose)

1. Copy the environment template:
   ```bash
   cp .env.example .env
   ```
2. Build and start the full stack (`postgres`, `redis`, `minio`, `media`, `server`, `worker`, `client`):
   ```bash
   docker compose up -d --build
   ```
3. Apply database migrations inside the running server container:
   ```bash
   docker compose exec server pnpm --filter server exec prisma migrate deploy
   ```
4. Open EchoSphere:
   - App: <http://localhost:5173>
   - API liveness: <http://localhost:3001/health>
   - API readiness (PostgreSQL + Redis): <http://localhost:3001/ready>
   - Media SFU health: <http://localhost:4000/health>
   - MinIO Console: <http://localhost:9001>

Stop the stack (preserving database and object storage volumes):

```bash
docker compose down
```

## Local Development Checks

Requires Node.js >= 22 and pnpm >= 9.

```bash
pnpm install
pnpm --filter @echosphere/shared build
pnpm -r typecheck
pnpm -r lint
pnpm -r test
pnpm format:check
```

To run the end-to-end live smoke test against a running Compose stack:

```bash
./scripts/smoke.sh
```

## Optional Credentials

Configure these in your local `.env` (never commit `.env`):
- **Google / GitHub OAuth**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
- **GIF search (Tenor proxy)**: `TENOR_API_KEY`

When unset, those endpoints safely return `501` without blocking the rest of the app.

## Documentation

- Product spec & design system: [`docs/PRODUCT_SPEC.md`](./docs/PRODUCT_SPEC.md), [`docs/DESIGN_BRIEF.md`](./docs/DESIGN_BRIEF.md)
- Roadmap & scopes: [`docs/ROADMAP.md`](./docs/ROADMAP.md), [`docs/SCOPES_PHASE1B.md`](./docs/SCOPES_PHASE1B.md)
- Progress & runtime status: [`docs/PROGRESS.md`](./docs/PROGRESS.md), [`docs/STATUS.md`](./docs/STATUS.md)
