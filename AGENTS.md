# AGENTS.md — Discord Clone (read fully before every task)

## What this project is
A Discord-style real-time chat platform (servers, channels, roles, DMs, friends, file sharing, voice/video/screen
share, presence, search). It is a deliberate LEARNING project for production backend + DevOps, so understanding
matters more than speed. Later phases add DevOps tooling, AWS, and AI agents as "apps" on top of the core.

## The developer
Knows JavaScript (about 3 projects). New to TypeScript, Prisma, Redis, Docker, Socket.IO, BullMQ, WebRTC,
Kubernetes. Reads every file you write. Never assume prior knowledge of a library or concept.

## Hard rules (never break these)
1. SCOPE. Build only the version named in docs/PROGRESS.md under "Current version". Do not build ahead. Do not
   refactor unrelated code. If something outside scope seems needed, stop and ask.
2. PLAN FIRST. For a new version, write docs/plans/V<n>.md and wait for approval before writing code.
3. DEPENDENCIES. Never add, upgrade or remove a dependency without first listing: name, purpose, one alternative,
   why this one. Wait for approval. Verify a package really exists on npm before importing it. Never rewrite
   package.json wholesale.
4. TEACH IN THE CODE. The first time any library, API, command, config field or concept appears, add a short
   comment right at that line saying what it is, what it does here, and why we chose it. Later uses need no comment.
   Every file starts with a 2-4 line comment: what this file is and why it exists. Use `//` comments.
5. EXPLAINED FILE. Every version ends with docs/explained/V<n>.md containing: (a) every new file with 1-2 sentences,
   (b) every new concept in plain English, (c) one "break it on purpose" exercise with expected result,
   (d) five self-check questions with answers hidden at the bottom.
6. SECRETS. Never hardcode secrets. Only .env.example is committed (with fake values). Never commit .env.
7. DONE MEANS VERIFIED. Before saying a version is done, run: `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`,
   and `docker compose up --build` from a clean state. Report the real output. Do not claim success without it.
8. NO FAKE WORK. No placeholder implementations presented as finished, no mock data left in code paths, no
   silently skipped tests. List anything unfinished in docs/PROGRESS.md under "Known gaps".
9. GIT. Work on a branch named v<n>-<area> (example: v3-backend). Small commits with clear messages. Never touch
   main directly, never force-push, never rewrite history.
10. ASK, DON'T GUESS. If a requirement is ambiguous, list your assumptions at the top of the plan and wait.

## Ownership (prevents parallel agents from overwriting each other)
- backend agent: server/, packages/shared/ (schemas and types), prisma schema and migrations
- frontend agent: client/
- devops agent: infra/, docker-compose.yml, Dockerfiles, Jenkinsfile, ansible/, terraform/, deploy repo
- media agent (V7 only): media/
- reviewer agent: read-only. Runs checks, reads diffs, reports problems. Fixes nothing.
Shared files (root package.json, pnpm-workspace.yaml, docker-compose.yml, .env.example) are changed by ONE agent
per version, named in the plan. Others ask that agent.

## Stack (fixed, do not swap)
- Monorepo: pnpm workspaces. TypeScript everywhere. ESM imports only.
- server/: Node.js + Express, Prisma ORM, PostgreSQL, Redis (ioredis), Zod validation, pino logging, Vitest tests.
- client/: React + Vite + TailwindCSS, Zustand (client state), TanStack Query (server state), React Router.
- packages/shared/: Zod schemas and TypeScript types used by both client and server (the API contract lives here).
- Real-time: Socket.IO with Redis adapter. Queues: BullMQ. Files: S3-compatible (MinIO locally), presigned URLs.
- Voice/video: mediasoup SFU in its own service (media/). Search: PostgreSQL full-text search.
- Auth: short-lived JWT access token (kept in memory on the client) + rotating refresh token (HttpOnly cookie,
  stored hashed in Redis) + Google/GitHub OAuth via Passport.

## Code structure (modular monolith, one folder per feature)
server/src/modules/<feature>/ holds: <feature>.routes.ts, <feature>.controller.ts, <feature>.service.ts,
<feature>.schema.ts (or imports from packages/shared). Controllers only parse input and send output. Services hold
business logic and talk to Prisma/Redis. Cross-cutting code lives in server/src/lib/ (prisma, redis, logger, env),
server/src/middleware/, server/src/events/ (event bus), server/src/workers/ (BullMQ), server/src/sockets/.
Core modules never import from an "app" module. Apps (webhooks, bots, later AI agents) only use the public API
and the event stream.

## Extension design (so features and AI plug in like Discord apps)
- API is versioned under /api/v1.
- Bots are users with isBot=true, their own token and scopes. Same RBAC as humans.
- Every meaningful action publishes a typed domain event (message.created, member.joined, reaction.added...) to a
  Redis Stream. Sockets, webhooks and future agents consume events; the code that performed the action does not
  know who is listening.
- Mutations go through REST; sockets are for delivery, presence and typing.

## Data conventions
- IDs are time-sortable (UUIDv7 or ULID), so ordering and cursor pagination work on id.
- Soft delete (deletedAt) for messages and anything users may expect to "undelete" or audit.
- Always index columns used in WHERE/ORDER BY of hot queries, and explain the index in a comment.
- Pagination is cursor-based (?before=<id>&limit=50), never OFFSET for messages.
- Redis key names are namespaced and documented in server/src/lib/redisKeys.ts (single source of truth).

## Commands (keep these working)
- pnpm install | pnpm dev | pnpm -r typecheck | pnpm -r lint | pnpm -r test
- docker compose up --build   (whole stack from a clean clone)
- pnpm --filter server prisma migrate dev | pnpm --filter server prisma studio

## Style
Clear names over clever code. Small functions. Early returns. No unexplained magic numbers (name them as constants
with a comment). Error responses use one consistent shape: { error: { code, message } }.


## Phase 1B rules (product)
- Read docs/DESIGN_BRIEF.md, docs/PRODUCT_SPEC.md and the current section of docs/SCOPES_PHASE1B.md before work.
- Branding: the word "Discord" must not appear anywhere (UI, code, packages, docs, assets). Use brand.ts and terms.ts
  for names and terminology. Do not copy any third-party logos, sounds, colors or artwork.
- A feature is either real or not shown. No dead buttons, no lorem ipsum, no placeholder screens.
- Permissions: after P4, every route, socket handler and UI control uses computePermissions. Never add an ad-hoc
  role check.
- Security: sanitize all user content, validate every input with Zod, SSRF-guard every server-side fetch, rate limit
  every new write endpoint, never trust client-supplied IDs without a membership/permission check.
- Quality: loading, empty, error and permission-denied states for every screen; keyboard accessible; works at 360px.
- Ownership: frontend agent owns client/; backend agent owns server/, packages/shared/, prisma; media agent owns
  media/; devops agent owns infra/ and compose changes (e.g., Mailpit); a separate QA agent owns e2e/ from P8.
- When an API changes on purpose, update the tests, scripts/smoke.sh and docs in the same version and list the
  change in docs/explained/P<n>.md.
- If a browser tool is available, open the running app, walk through the TRY IT list, and save screenshots (desktop
  and 390px) to docs/screens/P<n>/. Fix visible layout bugs before reporting done.
