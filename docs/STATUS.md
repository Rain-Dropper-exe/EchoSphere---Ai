# Project Status

Last updated: 2027-01-01

## `P4` — `p4.0` — Custom Roles, `computePermissions`, Governance & Audit Log (2027-01-01 — Reviewed)

### What Works (Verified by `@reviewer` in #125)
- **`pnpm.cmd -r typecheck`**: **PASS** (exit 0)
- **`pnpm.cmd -r lint`**: **PASS** (exit 0 — **0 errors, 0 warnings**)
- **`pnpm.cmd -r test`**: **PASS** (`p4.test.ts` **4/4**, re-run `p2`/`p3`/`p4` **11/11**; 10/10 files, 46/46 total)
- **Scope**: 32 `BigInt` flags (`PERMISSIONS`), pure `computePermissions`/`hasPerm`/`canManageRole`, `Role`, `MemberRole`, `Section`, `RoomOverwrite`, `Ban`, `AuditLogEntry`, `CustomEmoji`, timeout, nickname, `SpaceAdminPanel`.

---

## `P3` — `p3.0` — Privacy Enforcement, DM Settings & Group DMs (2027-01-01 — Reviewed)

### What Works (Verified by `@reviewer` in #118)
- **`pnpm.cmd -r typecheck`**: **PASS** (exit 0)
- **`pnpm.cmd -r lint`**: **PASS** (exit 0 — **0 errors, 0 warnings**)
- **`pnpm.cmd -r test`**: **PASS** (exit 0 — `server`: **9/9 files, 42/42 tests passed** in 4.13s; `p3.test.ts`: 3/3)
- **`pnpm.cmd --filter @echosphere/client build`**: **PASS** (exit 0 — 2577 modules)
- **Scope**: bidirectional block + `whoCanFriend`/`whoCanDm` privacy enforcement, DM mute/hide/auto-reopen, group DM (max 10) rename/add/remove/owner transfer/leave, `DmSettingsModal`.

---

## `P2` — `p2.0` — Profiles, Account Settings, Mailpit SMTP & TOTP 2FA (2027-01-01 — Reviewed)

### What Works (Verified by `@reviewer` in #111)
- **Zero-`discord` check**: **`DISCORD_HITS=0`**
- **`pnpm.cmd -r typecheck`**: **PASS** (exit 0 — `media`, `packages/shared`, `client`, `server`)
- **`pnpm.cmd -r lint`**: **PASS** (exit 0 — **0 errors, 0 warnings**)
- **`pnpm.cmd -r test`**: **PASS** (exit 0 — `server`: **8/8 files, 39/39 tests passed** in 3.56s: `health` 6, `auth` 9, `workspace` 4, `realtime` 5, `v5` 5, `v6` 4, `v7` 2, `p2` 4)
- **`pnpm.cmd --filter @echosphere/client build`**: **PASS** (exit 0 — 2574 modules)
- **Infra**: `mailpit` (`axllent/mailpit:latest`, ports 1025/8025) and `SMTP_*` env vars added to `docker-compose.yml`, `.env.example`, `.env`, `server/.env.example`.
- **Deps installed**: `nodemailer ^6.10.0`, `otplib ^12.0.1`, `qrcode ^1.5.4`, `@types/nodemailer ^6.4.17`, `@types/qrcode ^1.5.5`.
- **Note**: Docker Compose rebuild + `prisma migrate deploy` deferred to end of Run 2 (`P5`) to avoid container thrashing.

---

## `P1` — `p1.0` — EchoSphere Identity, Design System & App Shell (2027-01-01 — LIVE VERIFIED)

### What Works (with evidence)
- **Zero-`discord` check** (`client/`, `server/`, `media/`, `packages/`, `infra/`, `scripts/`, root configs, `.env.example`, `README.md`; excl. `AGENTS.md` & `docs/`): **`DISCORD_HITS=0`**
- **Compose project:** `name: echosphere` — all 7 containers healthy (`echosphere-postgres-1`, `echosphere-redis-1`, `echosphere-minio-1`, `echosphere-media-1`, `echosphere-server-1`, `echosphere-worker-1`, `echosphere-client-1`)
- **Database:** `prisma migrate deploy` applied all 6 migrations (`0001`–`0006`) to `echosphere_dev`
- **Live smoke test:** `./scripts/smoke.sh` — **ALL SMOKE TESTS PASSED** (V1–V7 live)
- **Client HTTP probe:** `http://localhost:5173` — **HTTP 200**
- **Monorepo checks:** `shared build`, `typecheck` (0 errors, incl. 6 strict-TS Prisma fixes), `lint` (0 errors, 0 warnings), `test` (**7/7 files, 35/35 tests**), `client build` (**2570 modules**) all **PASS**
- **Voice persistence:** `client/src/stores/voiceStore.ts` owns `VoiceClient` lifecycle (calls survive switching rooms/Spaces)
- **No dead buttons:** omitted unimplemented emoji picker and message Copy link until P5
- **Feature parity:** all 15 existing features mapped & verified in `docs/explained/P1.md`

### TRY IT (open http://localhost:5173)
1. Open **`http://localhost:5173/dev/ui`** and toggle **Ink (dark)** ↔ **Paper (light)** and **Cozy** ↔ **Compact**.
2. Register/login, create a Space, add a Chat room & Voice room in the new **Dock & Canvas** layout.
3. Press **`Ctrl+K`** (command palette) to jump between Spaces, Rooms, People, or toggle theme.
4. Click **Split** in the top bar to open a second room side by side.
5. Collapse the Room tree, open People/Search/Notifications, and check **Space menu → Settings → Integrations** (Webhooks, admins only).
6. Join a Voice room and switch to a Chat room — verify the floating **Call bar** keeps you connected.
7. Resize the browser to **390px / 360px** width to check the mobile bottom tab bar and sheet drawer.

### Pending Pushes
```powershell
cd E:\Pro\Discord
git push origin main --tags
```

---

## `v7.1` — `phase1-verified` (2027-01-01 — LIVE RUNTIME VERIFIED)

### What Passed Live
- `pnpm.cmd --filter server exec prisma generate`: **PASS** (`v6.19.3`, 135ms)
- `docker compose up -d --build`: **PASS** — all 7 containers healthy (`postgres`, `redis`, `minio`, `media`, `server`, `worker`, `client`)
- `prisma migrate deploy`: **PASS** — all 6 migrations (`0001`–`0006`) applied cleanly
- `./scripts/smoke.sh`: **PASS** — ALL SMOKE TESTS PASSED (V1–V7 live, including BullMQ mention worker, Redis refresh reuse detection, Postgres `tsvector` + `GIN` search scoping, and `media/` secret guard)
- `pnpm.cmd -r typecheck`, `pnpm.cmd -r lint` (0 warnings), `pnpm.cmd -r test` (**7/7 files, 35/35 tests**), `client` `build` (**180 modules**): **PASS**
- Stage 2 complete: `mediasoup-client` (`^3.29.2`) + `client/src/lib/voiceClient.ts` + live `<video>`/`<audio>` wiring in `VoiceChannelPane.tsx`

### Pending Pushes (run in interactive PowerShell)
```powershell
cd E:\Pro\Discord
git push origin main --tags
```

---

## Full QA Verification (2026-12-31 — ALL Monorepo Checks GREEN)

### Installed & Verified
- **`pnpm.cmd install`**: **PASS** (exit 0, 19.5s, all 5 workspace projects, including `socket.io`, `@socket.io/redis-adapter`, `socket.io-client`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `bullmq`, and `mediasoup` with prebuilt `mediasoup-worker-3.40.0-win32-x64` binary).
- **`pnpm.cmd --filter @discord/shared build`**: **PASS** (exit 0)
- **`pnpm.cmd -r typecheck`**: **PASS** (exit 0 — `media`, `packages/shared`, `server`, `client` all 0 errors)
- **`pnpm.cmd -r lint`**: **PASS** (exit 0 — `media`, `packages/shared`, `server`, `client` all **0 errors, 0 warnings**)
- **`pnpm.cmd -r build`**: **PASS** (exit 0 — `media`, `packages/shared`, `server`, `client` all built cleanly)
- **`pnpm.cmd -r test`**: **PASS** (exit 0 — `server`: **7/7 test files, 35/35 tests passed** in 3.01s)
  - `health.test.ts`: 6/6 | `auth.test.ts`: 9/9 | `workspace.test.ts`: 4/4 | `realtime.test.ts`: 5/5 | `v5.test.ts`: 5/5 | `v6.test.ts`: 4/4 | `v7.test.ts`: 2/2

### Real Bugs Caught & Fixed in QA Pass
1. `media/src/roomManager.ts`: replaced deprecated `listenIps`/`announcedIp` (`mediasoup` v3.15+ `TS2353`) with `listenInfos` (`announcedAddress`).
2. `media/src/server.ts`: upgraded `X-Media-Secret` check to `crypto.timingSafeEqual`.
3. `server/src/__tests__/realtime.test.ts`: mocked Prisma so socket room/auth tests run without un-generated client.
4. `client/src/components/workspace/VoiceChannelPane.tsx`: added missing `VOICE_EVENTS.STATE_UPDATED` listener + cleanup.
5. `client/src/components/workspace/MessagePane.tsx`: cleared stale `replyTarget`, `draft`, `attachmentsByMessage`, `reactionsByMessage` on channel switch.
6. `client/src/components/workspace/InviteModal.tsx`: cleared `setTimeout` on unmount.
7. `client/src/providers/SocketProvider.tsx`: split `SocketContext` + `useSocket` into `socketContext.ts` (0 ESLint warnings).

### Remaining Environment / Manual Steps
- **`prisma generate`**: Blocked on sandbox (`ENOTFOUND binaries.prisma.sh`) and unsandboxed prompt timed out. Run locally with network: `pnpm.cmd --filter server exec prisma generate`.
- **Docker**: Not installed on host (`docker compose config` unavailable); live Postgres/Redis/MinIO/BullMQ worker/mediasoup integration and `./scripts/verify.sh` remain UNVERIFIED at runtime.
- **Unit tests use mocked Prisma/Redis**; `client/` & `packages/shared/` have no unit test suites yet.
- **Optional keys**: `GOOGLE_*`, `GITHUB_*`, `TENOR_API_KEY` remain empty placeholders (`501` when unset).
- **V7 client RTP**: `VoiceChannelPane.tsx` wires signaling only; live audio/video/screen share needs `mediasoup-client` + running `media/` container.
- **Pending pushes**: Local `main` and tags `v1.0`–`v7.0` have not been pushed. Non-interactive `git push origin main --tags` failed with `could not read Username for 'https://github.com'`; run it once in an interactive terminal.

---

## V7 — Voice, Video, Screen Share & Custom Status (Phase 1 Complete, Tagged `v7.0`)

### What Works (Static Review by `@reviewer` in #59)
- **Checks**:
  - `pnpm.cmd -r lint`: PASS (exit 0 — `media`, `packages/shared`, `client`, `server` all Done; 1 pre-existing warning in `SocketProvider.tsx`)
  - `pnpm.cmd --filter @discord/shared typecheck`: PASS (exit 0)
  - `pnpm.cmd --filter server exec vitest run src/__tests__/v7.test.ts`: **2/2 PASS** (139ms — voice signaling auth/membership guards, status update validation, disconnect cleanup)
  - `server`/`client`/`media` full `tsc --noEmit`: 0 V7 code errors (only `TS2307` for uninstalled V4/V5/V7 packages)
- **Scope & Design**:
  - Standalone `media/` mediasoup SFU service (Worker, Router, WebRtcTransport, Producer, Consumer, AudioLevelObserver, idle room cleanup), internal HTTP API gated by `X-Media-Secret`, `infra/docker/media.Dockerfile` (`node:22-bookworm-slim` + build tools).
  - `media` added to `pnpm-workspace.yaml` and `docker-compose.yml` (port `4000`, UDP `40000-40100`, healthcheck).
  - `VOICE` channel type + `statusText`/`activityType`/`activityText` on `User` (`0006_voice_and_status`).
  - `PATCH /api/v1/users/me/status` + `server/src/sockets/voiceSignaling.ts` + frontend `VoiceChannelPane` & `StatusModal`.
  - Docs complete: `docs/plans/V7.md`, `docs/explained/V7_WEBRTC.md`, `docs/explained/V7.md`, and **`docs/PHASE1_REPORT.md`**.

### UNVERIFIED at Runtime
- Needs single `pnpm.cmd install` for V4/V5/V7 packages, then re-run `pnpm.cmd -r typecheck` and `pnpm.cmd -r test`.
- **Docker**: Unavailable on host (`docker compose config` -> `DOCKER_UNAVAILABLE`; full stack + `media/` UDP transports unverified).
- **Prisma Client regeneration**: `prisma generate` still needs to run once with network (or inside Docker build) for `0002`–`0006` migrations.
- **Client WebRTC RTP**: `VoiceChannelPane.tsx` wires signaling cleanly; live RTP media requires `mediasoup-client` + running `media/` container.

### Verification Command
Once dependencies are installed and Docker Desktop is running:
```bash
./scripts/verify.sh
```

---

## V6 — Social Features & Full-Text Search (Reviewed & Tagged `v6.0`)

### What Works (Static Review by `@reviewer` in #51)
- **Checks**:
  - `pnpm.cmd --filter @discord/shared build` & `typecheck`: PASS (exit 0)
  - `pnpm.cmd -r lint`: PASS (exit 0 — `packages/shared`, `server`, `client` all Done; 1 pre-existing warning in `SocketProvider.tsx`)
  - `pnpm.cmd -r typecheck`: 0 V6 code errors (only `TS2307` for uninstalled V4+V5 packages)
  - `pnpm.cmd --filter server exec vitest run src/__tests__/v6.test.ts`: **3/3 PASS** (1.61s — block rules, DM permissions, reaction uniqueness, search scoping, GIF 501 gating)
- **Scope & Design**:
  - `DM`/`GROUP_DM` reusing `Channel`/`Message`, `ChannelMember`, `Friendship`, `Reaction` (unique per message/user/emoji), `ReadState`.
  - Migration `0005_social_and_search`: generated PostgreSQL `tsvector` column `Message.searchVector` + `GIN` index; parameterized `$queryRaw` search strictly scoped to accessible channels.
  - Server-side Tenor GIF proxy (`TENOR_API_KEY`, returns `501 GIF_NOT_CONFIGURED` when unset — "needs keys").
  - React UI: `FriendsModal`, `SearchModal` (safe plain-text snippets), `GifPickerModal`, quick reactions + live events, reply previews, background read states.
  - `docs/plans/V6.md` and `docs/explained/V6.md` complete.

### UNVERIFIED at Runtime
- Needs `pnpm.cmd install` for V4+V5 packages, then re-run `pnpm.cmd -r typecheck` and `pnpm.cmd -r test`.
- **Docker**: Unavailable on host (`docker compose config` -> `DOCKER_UNAVAILABLE`; live PostgreSQL `tsvector`/`GIN` queries unverified).
- **Prisma Client regeneration**: `prisma generate` still needs to run once with network (or inside Docker build).
- **Tenor GIFs**: Set `TENOR_API_KEY` in local `.env` ("needs keys").

### Verification Command
Once dependencies are installed and Docker Desktop is running:
```bash
./scripts/verify.sh
```

---

## V5 — Files, Queues, Notifications, Webhooks & Slash Commands (Reviewed & Tagged `v5.0`)

### What Works (Static Review by `@reviewer` in #43)
- **Checks**:
  - `pnpm.cmd --filter @discord/shared build` & `typecheck`: PASS (exit 0)
  - `pnpm.cmd -r lint`: PASS (exit 0 — `packages/shared`, `server`, `client` all Done; 1 pre-existing warning in `SocketProvider.tsx`)
  - `pnpm.cmd -r typecheck`: 0 code errors (only `TS2307` for uninstalled V4+V5 packages)
  - `pnpm.cmd --filter server exec vitest run src/__tests__/v5.test.ts`: **4/4 PASS** (7ms — presign validation, HMAC signing, mention parsing, slash command parsing)
- **Scope & Design**:
  - MinIO (`minio`, `minio-init`) and BullMQ `worker` added to `docker-compose.yml` with `S3_*` env vars.
  - Presigned PUT/GET S3 flow with owner prefix verification & membership check on download.
  - BullMQ `notifications` & `webhooks` queues (`attempts: 5`, exponential backoff, `removeOnFail: false`), standalone `server/src/worker.ts`.
  - Mention notifications (`@username`, `@everyone`), HMAC-SHA256 outgoing webhooks with `WebhookDelivery` audit table, dead-letter endpoint, slash command registry + `command.invoked` event.
  - React UI: presigned file upload button with inline image previews/chips, `NotificationsModal`, ADMIN+ `WebhooksModal` with one-time secret & dead-letter viewer.
  - `docs/plans/V5.md` and `docs/explained/V5.md` complete.

### UNVERIFIED at Runtime
- Needs `pnpm.cmd install` for V4+V5 packages, then re-run `pnpm.cmd -r typecheck` and `pnpm.cmd -r test`.
- **Docker**: Unavailable on host (`docker compose config` -> `DOCKER_UNAVAILABLE`; MinIO, BullMQ worker, and Redis Stream consumer unverified at runtime).
- **Prisma Client regeneration**: `prisma generate` still needs to run once with network (or inside Docker build).

### Verification Command
Once dependencies are installed and Docker Desktop is running:
```bash
./scripts/verify.sh
```

---

## V4 — Real-time Socket.IO, Presence & Event Bus (Reviewed & Tagged `v4.0`)

### What Works (Static Review by `@reviewer` in #35)
- **Checks**:
  - `pnpm.cmd --filter @discord/shared build` & `typecheck`: PASS (exit 0)
  - `pnpm.cmd -r lint`: PASS (exit 0 — `packages/shared`, `server`, `client` all Done; 1 non-blocking `react-refresh/only-export-components` warning in `SocketProvider.tsx`)
  - `pnpm.cmd -r typecheck`: 0 code errors (only `TS2307` for uninstalled `socket.io`, `@socket.io/redis-adapter`, `socket.io-client`)
  - `pnpm.cmd -r test`: 16/17 tests PASS (`health` 2/2, `auth` 8/8, `workspace` 3/3, `realtime` 3/4 — 1 failure solely due to uninstalled `@socket.io/redis-adapter`)
- **Scope & Design**:
  - Socket.IO attached to Express HTTP server with JWT + `Bot <token>` handshake auth, `user:`/`server:`/`channel:` rooms with membership checks, optional Redis adapter gated by `SOCKET_REDIS_ADAPTER`.
  - Redis Stream `events` bus (`publishEvent`, `XREAD BLOCK` consumer) wired to messages, channels, invites, servers.
  - Multi-tab presence with heartbeat TTL, per-server online sets, 5s typing TTL, graceful `SIGTERM`/`SIGINT` shutdown.
  - React `SocketProvider` replacing 5s polling, live message/channel/member updates, presence dots, typing indicator, reconnect cursor catch-up.
  - `docker-compose.yml` includes `server2` under `profiles: ["scale"]` on host port `3002`.
  - `docs/plans/V4.md` and `docs/explained/V4.md` complete.

### UNVERIFIED at Runtime
- Needs `pnpm.cmd install` for V4 socket packages, then re-run `pnpm.cmd -r typecheck` and `pnpm.cmd -r test` (expected 17/17 green).
- **Docker**: Unavailable on host (`docker compose config` -> `DOCKER_UNAVAILABLE`; live Redis adapter / 2-instance scaling exercise unverified).
- **Prisma Client regeneration**: `prisma generate` still needs to run once with network (or inside Docker build).

### Verification Command
Once dependencies are installed and Docker Desktop is running:
```bash
./scripts/verify.sh
```

---

## V3 — Servers, Channels, Messages, RBAC, Invites & Bots (Reviewed & Tagged `v3.0`)

### What Works (Verified by `@reviewer` in #23)
- **Checks**:
  - `pnpm.cmd -r typecheck`: PASS (exit 0 — `packages/shared`, `server`, `client`)
  - `pnpm.cmd -r lint`: PASS (exit 0 — `packages/shared`, `server`, `client`)
  - `pnpm.cmd -r test`: PASS (exit 0 — `server`: 3 test files, 13 tests passed in 2.75s: `health.test.ts` 2, `auth.test.ts` 8, `workspace.test.ts` 3 covering RBAC permission matrix, cursor pagination boundaries, soft delete visibility, bot auth & scope enforcement)
  - `pnpm.cmd --filter @discord/client build`: PASS (exit 0)
- **Scope & Design**:
  - Prisma models (`Server`, `ServerMember`, `Channel`, `Message` with `@@index([channelId, id])`, `Attachment`, `Invite`, `BotToken`, plus `isBot` on `User`) and migration `0003_servers_channels_messages`.
  - RBAC middleware (`requireAuth -> requireServerMember -> requirePermission`), SHA-256 hashed bot tokens with `read:messages` / `send:messages` scopes, cursor pagination (`?before=<id>&limit=50`) with single-query author `include` (no N+1), soft deletes via `deletedAt`.
  - Dev Prisma query logging enabled in `server/src/lib/prisma.ts`.
  - React workspace UI (server rail, channel sidebar, message pane with 5s polling, member list, create-server & invite modals, invite join page).
  - `docs/plans/V3.md` (with stretch note on PostgreSQL table partitioning) and `docs/explained/V3.md` complete.

### UNVERIFIED at Runtime
- **Docker**: Unavailable on host (`docker compose config` -> `DOCKER_UNAVAILABLE`; live Postgres/Redis and end-to-end Docker Compose stack unverified).
- **Prisma Client regeneration**: `prisma generate` still needs to run once with network (or inside Docker build) for V2/V3 models.

### Verification Command
Once Docker Desktop is installed and running, run from the repo root in Git Bash (`E:\Apps\Git\bin\bash.exe`):
```bash
./scripts/verify.sh
```

---

## V2 — Authentication (Reviewed & Tagged `v2.0`)

### What Works (Verified by `@reviewer` in #15)
- **Checks**:
  - `pnpm.cmd -r typecheck`: PASS (exit 0 — `packages/shared`, `server`, `client`)
  - `pnpm.cmd -r lint`: PASS (exit 0 — `packages/shared`, `server`, `client`)
  - `pnpm.cmd -r test`: PASS (exit 0 — `server`: 2 test files, 10 tests passed in 2.02s covering register, duplicate 409, login, `requireAuth`/`/users/me`, refresh rotation + reuse detection revoking all sessions, logout, IP rate limit 429, OAuth gating 501, health 200, 404 error shape)
  - `pnpm.cmd --filter @discord/client build`: PASS (exit 0)
- **Security**:
  - Passwords hashed with `bcryptjs` (pure JS, no native build issues).
  - Short-lived JWT access token (15m) held strictly in memory in Zustand on the client.
  - Refresh token sent as `HttpOnly` + `SameSite` cookie scoped to `/api/v1/auth`, stored hashed in Redis with 7-day TTL, rotated on every refresh, with reuse detection revoking all user tokens.
  - Google & GitHub OAuth strictly require verified email (`e.verified === true`).
- **Config & Docs**:
  - `docs/plans/V2.md` and `docs/explained/V2.md` complete.
  - Root `.env.example`, local `.env`, and `docker-compose.yml` updated with V2 auth env vars.

### UNVERIFIED at Runtime
- **Docker**: Unavailable on host (`docker compose config` -> `DOCKER_UNAVAILABLE`; live Postgres/Redis and end-to-end Docker Compose stack unverified).
- **Prisma Client regeneration**: `prisma generate` needs to run once with network (or inside Docker build) to pick up the `OAuthAccount` model (`ENOTFOUND binaries.prisma.sh` inside sandbox).
- **OAuth runtime**: Google & GitHub OAuth routes return `501 OAUTH_NOT_CONFIGURED` until keys are configured ("needs keys").

### `.env` Keys Needed for Google / GitHub OAuth
Fill these in your local `.env` (never commit `.env`):
```dotenv
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:3001/api/v1/auth/google/callback

GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_CALLBACK_URL=http://localhost:3001/api/v1/auth/github/callback
```

### Verification Command
Once Docker Desktop is installed and running, run from the repo root in Git Bash (`E:\Apps\Git\bin\bash.exe`):
```bash
./scripts/verify.sh
```

---

## Current Baseline: V1 (Skeleton & Docker Compose)

### Verified / Done
- **Git repository**: Already initialized with remote `origin` (`https://github.com/Rain-Dropper-exe/Discord---Ai.git`).
  - `origin/main`: `c395b19` (`V0: project rules, roadmap, scopes, and workflows`)
  - `v1-skeleton`: `47c56c5` (`V1: monorepo skeleton, health API, React client, Docker Compose`) + `scripts/` and `docs/STATUS.md` committed on `v1-skeleton` (history preserved; not overwritten).
  - Tag `v1.0` created locally on the V1 baseline commit.
- **Secrets hygiene**: Verified `.gitignore` excludes `.env`, `.env.local`, `.env.*.local`, and `node_modules/`.
- **Local env**: Copied `.env.example` to `.env` (untracked / ignored by git).
- **Dependencies**: `pnpm.cmd install` succeeded (exit code 0, 405 packages installed, Prisma engines & client postinstall completed) with `node v24.20.0` and `pnpm 9.15.4`.

### UNVERIFIED at Runtime
- **Docker**: `docker` was not found on `PATH`, `%LOCALAPPDATA%\Programs\Docker\Docker\resources\bin`, or `C:\Program Files\Docker\Docker\resources\bin`.
- Because Docker is unavailable in this environment, the following are **UNVERIFIED** at runtime:
  - `docker compose up --build`
  - PostgreSQL & Redis containers and healthchecks
  - `GET /ready` against live Postgres + Redis
  - End-to-end client ↔ server Docker networking

### Pending Pushes
- Local `main` and tags **`v1.0`**, **`v2.0`**, **`v3.0`**, **`v4.0`**, **`v5.0`**, **`v6.0`**, **`v7.0`** have **not** been pushed to `origin` yet.
- When ready to push all Phase 1 milestones:
  ```bash
  git push origin main --tags
  ```
  (Or push individual tags, e.g. `git push origin v7.0`.)

### How to Run Full Verification
Once Docker Desktop is installed and running, run from the repo root in Git Bash (`E:\Apps\Git\bin\bash.exe`):
```bash
./scripts/verify.sh
```
This runs `pnpm install`, `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, builds and starts `docker compose up -d --build`, polls `http://localhost:3001/ready`, prints server logs, and tears down the stack.

### Notes for Windows PowerShell 5.1
- Use `pnpm.cmd` instead of `pnpm` (PowerShell execution policy blocks `.ps1` shims).
- Git Bash is available at `E:\Apps\Git\bin\bash.exe`.
