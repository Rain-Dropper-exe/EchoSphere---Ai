# Phase 1 Report — Discord Clone (V1–V7)

Phase 1 built the complete modular-monolith Discord Clone backend, shared contract (`@discord/shared`), React + Vite frontend, standalone background worker, and standalone `mediasoup` SFU media service.

---

## 1. What Was Built Per Version

| Version | Tag | Summary |
|---|---|---|
| **V1** | `v1.0` | Monorepo (`pnpm` workspaces), shared Zod contract (`@discord/shared`), Express + Prisma + Redis skeleton, `/health` & `/ready` probes, React status page, Docker Compose, ESLint/Prettier/strict TS. |
| **V2** | `v2.0` | Auth under `/api/v1/auth`: `bcryptjs` password hashing, 15m JWT access token (in-memory on client), 7d rotating SHA-256-hashed refresh token in Redis (`HttpOnly; SameSite=Lax` cookie) with reuse detection revoking all sessions, Redis IP rate limiting, verified-email Google/GitHub OAuth (gated on env vars), `requireAuth`, `GET /api/v1/users/me`, React auth pages + single-flight 401 refresh. |
| **V3** | `v3.0` | Servers, `ServerMember` (`OWNER`/`ADMIN`/`MEMBER`), channels (`TEXT`), messages (soft delete + cursor pagination `?before=<id>&limit=50` + single-query author include + composite index `(channelId, id)`), `Attachment` table, invites, bot accounts (`Authorization: Bot <token>` + scoped SHA-256 tokens), shared `ROLE_PERMISSIONS` RBAC map, dev SQL logging, React workspace UI (5s polling). |
| **V4** | `v4.0` | Real-time Socket.IO attached to HTTP server, JWT/bot handshake auth, room authorization (`user:`, `server:`, `channel:`), Redis Stream (`events`) domain event bus + per-instance fanout consumer, multi-tab presence with heartbeat TTLs, 5s typing indicators, optional `@socket.io/redis-adapter` (`SOCKET_REDIS_ADAPTER`), graceful `SIGTERM`/`SIGINT` shutdown, client `SocketProvider` replacing polling. |
| **V5** | `v5.0` | MinIO S3-compatible presigned PUT/GET upload flow (10 MB limit, MIME allowlist), BullMQ queues (`notifications`, `webhooks`) with exponential backoff (`attempts: 5`, `removeOnFail: false`), standalone `server/src/worker.ts`, `@username`/`@everyone` mention notifications, HMAC-SHA256 outgoing webhooks with `WebhookDelivery` audit table, dead-letter queue endpoint, slash command registry (`command.invoked`). |
| **V6** | `v6.0` | DMs & `GROUP_DM` reusing `Channel`/`Message` + `ChannelMember`, friends & bidirectional block enforcement (`PENDING`/`ACCEPTED`/`BLOCKED`), unique emoji reactions with live updates, replies, `ReadState`, server-side Tenor GIF proxy (`TENOR_API_KEY`, 501 when unset), PostgreSQL full-text search using generated `tsvector` + `GIN` index strictly scoped to accessible channels. |
| **V7** | `v7.0` | Standalone `media/` `mediasoup` SFU service (`Worker`, `Router`, `WebRtcTransport`, `Producer`, `Consumer`, `AudioLevelObserver`, idle room cleanup), `VOICE` channel type, `voice:*` Socket.IO signaling bridge in `server/src/sockets/voiceSignaling.ts` with membership checks & disconnect cleanup, `PATCH /api/v1/users/me/status` custom status/activity, `docs/explained/V7_WEBRTC.md`. |

---

## 2. Database Schema & Migrations

- **Prisma schema:** `server/prisma/schema.prisma`
- **Migrations (`server/prisma/migrations/`):**
  1. `0001_init_user/migration.sql` — `User`
  2. `0002_auth_oauth/migration.sql` — `OAuthAccount`
  3. `0003_servers_channels_messages/migration.sql` — `ServerRole`, `ChannelType`, `User.isBot`, `Server`, `ServerMember`, `Channel`, `Message` (`@@index([channelId, id])`), `Attachment`, `Invite`, `BotToken`
  4. `0004_files_notifications_webhooks/migration.sql` — `User.avatarKey`, `Attachment.objectKey`/`uploaderId`, `Notification`, `Webhook`, `WebhookDelivery`, `SlashCommand`
  5. `0005_social_and_search/migration.sql` — `ChannelType` (`DM`/`GROUP_DM`), nullable `Channel.serverId`, `ChannelMember`, `Friendship`, `Reaction`, `ReadState`, generated `Message.searchVector` `tsvector` + `GIN` index (`Message_searchVector_gin_idx`)
  6. `0006_voice_and_status/migration.sql` — `ChannelType` (`VOICE`), `User.statusText`/`activityType`/`activityText`

---

## 3. Redis Keys (from `server/src/lib/redisKeys.ts`)

| Key / Builder | Purpose | TTL |
|---|---|---|
| `refresh:<userId>:<tokenId>` | Active refresh token SHA-256 hash | 7 days |
| `refresh_used:<userId>:<tokenId>` | Rotated/logged-out token marker for reuse detection | 7 days |
| `refresh_user:<userId>` | Set of active `tokenId`s for revoking all sessions | 7 days |
| `rl:auth:<action>:<ip>` | Fixed-window IP rate limit counter (`/login`, `/register`) | 60 seconds |
| `events` | Redis Stream carrying typed `DomainEvent` payloads (`MAXLEN ~ 10000`) | bounded stream |
| `presence:tab:<userId>:<socketId>` | Per-tab heartbeat key | 35 seconds |
| `presence:sockets:<userId>` | Set of active `socketId`s per user (multi-tab safe) | 60 seconds |
| `presence:server:<serverId>` | Set of online `userId`s per server | dynamic |
| `typing:<channelId>:<userId>` | Ephemeral typing indicator | 5 seconds |

---

## 4. REST API Routes

- **Probes:** `GET /health`, `GET /ready`
- **Auth (V2):** `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/providers`, `GET /api/v1/auth/google` (+ `/callback`), `GET /api/v1/auth/github` (+ `/callback`)
- **Users (V2, V7):** `GET /api/v1/users/me`, `PATCH /api/v1/users/me/status`
- **Servers & Members (V3):** `POST/GET /api/v1/servers`, `GET/DELETE /api/v1/servers/:serverId`, `GET /api/v1/servers/:serverId/members`, `POST /api/v1/servers/:serverId/leave`, `DELETE /api/v1/servers/:serverId/members/:userId`, `PATCH /api/v1/servers/:serverId/members/:userId/role`
- **Channels (V3):** `GET/POST /api/v1/servers/:serverId/channels`, `POST /api/v1/servers/:serverId/channels/reorder`, `PATCH/DELETE /api/v1/channels/:channelId`
- **Messages (V3, V6):** `GET/POST /api/v1/channels/:channelId/messages`, `PATCH/DELETE /api/v1/messages/:messageId`
- **Invites (V3):** `POST/GET /api/v1/servers/:serverId/invites`, `DELETE /api/v1/servers/:serverId/invites/:inviteId`, `POST /api/v1/invites/:code/join`
- **Bots (V3):** `POST/GET /api/v1/servers/:serverId/bots`, `DELETE /api/v1/servers/:serverId/bots/:botId`
- **Uploads & Attachments (V5):** `POST /api/v1/uploads/presign`, `POST /api/v1/uploads/confirm`, `GET /api/v1/attachments/:attachmentId/download`
- **Notifications (V5):** `GET /api/v1/notifications`, `POST /api/v1/notifications/:notificationId/read`, `POST /api/v1/notifications/read-all`
- **Webhooks & Queues (V5):** `POST/GET /api/v1/servers/:serverId/webhooks`, `DELETE /api/v1/servers/:serverId/webhooks/:webhookId`, `GET /api/v1/servers/:serverId/webhooks/:webhookId/deliveries`, `GET /api/v1/servers/:serverId/queues/dead-letter`
- **Slash Commands (V5):** `GET/POST /api/v1/servers/:serverId/commands`, `DELETE /api/v1/servers/:serverId/commands/:commandId`
- **Social & Search (V6):** `GET/POST /api/v1/dms`, `GET /api/v1/friends`, `POST /api/v1/friends/requests`, `POST /api/v1/friends/requests/:friendshipId/accept|decline`, `POST /api/v1/friends/block`, `DELETE /api/v1/friends/:targetUserId`, `POST /api/v1/messages/:messageId/reactions`, `DELETE /api/v1/messages/:messageId/reactions/:emoji`, `GET /api/v1/read-states`, `PUT /api/v1/channels/:channelId/read`, `GET /api/v1/search`, `GET /api/v1/gifs/search`
- **Media Service Internal (`media/`):** `GET /health`, `POST /internal/rooms/:channelId/join|transports|produce|consume|leave`, `POST /internal/rooms/:channelId/transports/:transportId/connect`, `POST /internal/rooms/:channelId/consumers/:consumerId/resume`, `GET /internal/rooms/:channelId/stats`

## 5. Socket.IO Events

- **Client → Server:** `channel:join`, `channel:leave`, `typing:start`, `presence:heartbeat`, `presence:list`
- **Server → Client:** `presence:update`, `typing:update`, `message.created`, `message.updated`, `message.deleted`, `channel.created`, `channel.updated`, `channel.deleted`, `member.joined`, `member.left`, `notification.created`, `command.invoked`, `reaction.added`, `reaction.removed`, `read_state.updated`
- **Voice (`VOICE_EVENTS`):** `voice:join`, `voice:leave`, `voice:create-transport`, `voice:connect-transport`, `voice:produce`, `voice:consume`, `voice:resume`, `voice:state`, `voice:participants`, `voice:new-producer`, `voice:producer-closed`, `voice:speaking`

---

## 6. Known Gaps & Unverified Items

- **Pending single `pnpm.cmd install`:** Unsandboxed `pnpm.cmd install` timed out while the user was away; run once in `E:\Pro\Discord` to install:
  - `server/`: `socket.io`, `@socket.io/redis-adapter`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `bullmq`
  - `client/`: `socket.io-client`
  - `media/`: `mediasoup`, `express`, `zod`, `dotenv`
- **Pending `prisma generate` & migrations:** Needs network access (or Docker build) to regenerate `@prisma/client` for `0002`–`0006` migrations.
- **Docker unavailable on this host:** `docker compose up --build`, runtime Postgres/Redis/MinIO/mediasoup checks, and `./scripts/verify.sh` are **UNVERIFIED** at runtime.
- **Client WebRTC RTP wiring:** `VoiceChannelPane.tsx` implements full signaling state and controls; attaching live audio/video tracks requires adding `mediasoup-client` and running the `media/` container.
- **Optional API keys ("needs keys"):** `GOOGLE_CLIENT_ID`/`SECRET`, `GITHUB_CLIENT_ID`/`SECRET`, and `TENOR_API_KEY` are empty placeholders; those routes cleanly return `501` until keys are supplied.
- **Git push pending:** Local tags `v1.0`–`v7.0` are created on `main`; user can push with `git push origin main --tags`.

---

## 7. 2-Minute Demo Script

1. Run `pnpm.cmd install && pnpm.cmd --filter server prisma:generate && docker compose up --build -d`.
2. Open `http://localhost:5173/status` — confirm Postgres, Redis, and server are healthy.
3. Register User A (`alice`) and User B (`bob`) in two browser windows; create a server as Alice, copy an invite link, and join as Bob.
4. Chat in `#general` — verify instant delivery, typing indicator, green online dots, and emoji reactions.
5. Mention `@bob` — open Bob's Inbox to see the notification created by the BullMQ `worker`.
6. Upload an image (presigned direct PUT to MinIO), search a keyword in the Search modal, and test a `VOICE` channel join + custom status update.

---

## 8. Self-Check Answers (V1–V7)

### V1
1. Exporting `createApp()` without `listen()` lets Vitest + `supertest` test Express in memory without binding a port.
2. Load balancers/Docker/K8s check HTTP status code (`503`), not JSON text, to stop routing traffic when dependencies are down.
3. Under TypeScript `NodeNext` ESM resolution, `.js` matches the compiled file Node loads at runtime.
4. `lazyConnect: true` avoids opening a socket during `/health` tests; `enableOfflineQueue: false` fails fast instead of hanging `/ready`.
5. Bind mounts link host source files into containers for hot reload; named volumes persist DB/Redis data across restarts.

### V2
1. `bcryptjs` is pure JS, avoiding `node-gyp` C++ build failures in Docker/Windows.
2. `Path=/api/v1/auth` sends the refresh cookie only to auth endpoints, reducing exposure.
3. Without single-flight refresh, parallel 401s race and replay the just-rotated token, triggering reuse detection and logging out all sessions.
4. Returning `Invalid email or password` prevents email enumeration.
5. `refresh:*` holds active token hashes; `refresh_used:*` remembers rotated/logged-out tokens for 7d to catch replays.

### V3
1. Permissions only exist inside a server; checking membership first blocks outsiders with `403 NOT_A_MEMBER`.
2. Fewer than `limit` rows means we reached the oldest message in the channel.
3. `editMessage` returns `404 MESSAGE_NOT_FOUND` because `deletedAt !== null`.
4. Storing only the SHA-256 hash ensures a DB leak cannot expose working bot credentials.
5. `prisma.$transaction` guarantees the server, owner membership, and default `#general` channel are created atomically.

### V4
1. REST already provides status codes, Zod validation, RBAC, and retry semantics; sockets handle push delivery.
2. `XREAD BLOCK` holds the connection busy, so it needs `redis.duplicate()` to avoid blocking normal Redis commands.
3. `scard` is `1`, so `wentOffline` is `false` and the user stays online until the last tab closes.
4. The write is already committed in Postgres; failing the HTTP response on a Redis blip would cause duplicate retries.
5. `@socket.io/redis-adapter` relays room broadcasts via Redis pub/sub across multiple server instances.

### V5
1. Direct-to-storage presigned uploads keep large binary files out of Express RAM/CPU/bandwidth.
2. Checking `objectKey` prefix prevents a user from confirming someone else's uploaded file.
3. Anyone with the webhook secret could forge valid HMAC signatures claiming to be our server.
4. `removeOnFail: false` keeps failed jobs in Redis so admins can inspect dead-letter failures.
5. Separate worker processes isolate slow/retry-heavy jobs from latency-sensitive REST/WebSocket traffic.

### V6
1. Reusing `Channel` and `Message` lets DMs inherit pagination, soft deletes, reactions, read states, and socket rooms.
2. `@@unique([messageId, userId, emoji])` enforces one reaction per user/emoji/message (idempotent).
3. `GIN` is an inverted index mapping stemmed tokens to rows, avoiding slow full-table `LIKE` seq scans.
4. Rendering plain-text snippets without `dangerouslySetInnerHTML` prevents XSS.
5. `501` clearly signals an unconfigured optional feature ("needs keys") rather than a crash (`500`).

### V7
1. `mediasoup` runs C++ workers and binds UDP ranges (`40000–40100`), scaling differently from HTTP/Socket.IO servers.
2. `Producer` = media sent *to* the SFU; `Consumer` = media forwarded *from* the SFU to another client.
3. Starting consumers `paused: true` lets the client attach tracks before packets arrive, avoiding dropped keyframes.
4. Mesh: **5** upstream video streams per browser; SFU: **1** upstream video stream per browser.
5. Corporate firewalls and symmetric NATs block direct UDP; TURN relays encrypted media over port 443 TCP/TLS.
