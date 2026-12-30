# Version scopes (read the section for the CURRENT version in docs/PROGRESS.md)

Each section holds the SCOPE to build, how to verify it (DONE WHEN), the exercise (BREAK IT) and what to report back.

## V1 — Skeleton and Docker Compose

SCOPE:
```
Monorepo with pnpm workspaces: client/, server/, packages/shared/, infra/.
- packages/shared: TypeScript package exporting Zod schemas; one example schema for the health response.
- server: Express + TypeScript (run with tsx in dev), env validation with Zod (fail fast on bad env), pino logger,
  Prisma connected to PostgreSQL with a single User model (id, email, username, passwordHash optional, createdAt),
  first migration, Redis client. Routes: GET /health (liveness, always 200) and GET /ready (checks Postgres and
  Redis, 503 if either is down). Central error handler using the { error: { code, message } } shape.
  One Vitest test hitting /health.
- client: React + Vite + Tailwind, one page that calls /health and shows the result.
- docker-compose.yml: postgres, redis, server, client with hot reload, healthchecks, named volumes, one
  network. .env.example for every service. 
- ESLint + Prettier + TypeScript strict config shared across packages. README with run instructions.
- Scripts: dev, typecheck, lint, test at the root.
Not in scope: auth, any other models, sockets, CI.
```
DONE WHEN: from a clean clone, `cp .env.example .env && docker compose up --build` shows client at
http://localhost:5173 displaying server health, /ready returns ok, and all pnpm checks pass.
BREAK IT: stop the redis container, hit /ready (expect 503), restart it (expect recovery). Then change a TypeScript
file and watch hot reload. Then run `docker compose down -v` and note what data disappeared and why.
BRING BACK: nothing required. Tag v1.0. Note anything confusing in PROGRESS.md.


## V2 — Authentication

SCOPE:
```
Auth under /api/v1/auth with the refresh-token-rotation pattern.
- POST register, login, refresh, logout. Passwords hashed (pick bcrypt or argon2 and justify; avoid native build
  problems in Docker). Access token: JWT, 15 minutes, returned in JSON, kept in memory on the client.
  Refresh token: random value, sent as HttpOnly + SameSite cookie, stored HASHED in Redis with 7 day TTL under
  a key per user and token id. Rotation: every refresh issues a new refresh token and invalidates the old one.
  Reuse detection: if an old refresh token is used again, revoke all of that user's refresh tokens.
- Google and GitHub OAuth via Passport (login creates or links a user by verified email).
- requireAuth middleware that verifies the access token and attaches the user to the request.
- Rate limit login and register by IP using Redis (simple counter with TTL).
- GET /api/v1/users/me.
- Client: register and login pages, Zustand auth store holding the access token in memory only, axios (or fetch)
  wrapper that on a 401 calls refresh once (single-flight so parallel requests share one refresh) and retries,
  silent refresh on page load before rendering protected routes, protected routes, logout, "Continue with
  Google/GitHub" buttons.
- Tests for: register/login/refresh/rotation/reuse-detection/logout.
Not in scope: servers, channels, email verification, password reset.
```
DONE WHEN: you can register, log in, refresh the page and stay logged in, log out, and log in via both OAuth
providers. Tests for rotation and reuse detection pass.
BREAK IT: copy your refresh cookie value, log out, replay the old cookie against /refresh (expect 401). Then log in,
refresh twice, replay the first token and watch every session get revoked. Look at the keys in `redis-cli`
(`KEYS refresh:*`, `TTL <key>`).
BRING BACK: nothing required. If OAuth setup gave trouble, bring the error text.


## V3 — Servers, channels, messages, RBAC (REST only)

SCOPE:
```
Everything under /api/v1. Time-sortable IDs (UUIDv7 or ULID).
- Models: Server, ServerMember (role OWNER/ADMIN/MEMBER), Channel (type TEXT for now, position),
  Message (content, authorId, channelId, replyToId optional, editedAt, deletedAt), Attachment (table only, no
  uploads yet), Invite (code, serverId, createdBy, expiresAt, maxUses, uses), BotToken (userId, hashed token,
  scopes[]). Add isBot to User.
- Endpoints: create/list/get/delete server; create/revoke/use invite; leave server; member list; kick (ADMIN+);
  change role (OWNER); create/rename/reorder/delete channel (ADMIN+); send/list/edit/delete message.
- Messages: soft delete, editing only by author, delete by author or ADMIN+. List with cursor pagination
  (?before=<id>&limit=50, newest first), composite index on (channelId, id), include author in ONE query (no N+1).
- RBAC: a permissions map (role -> allowed actions) and a requireServerRole/requirePermission middleware.
  Every route checks membership first.
- Bot accounts: create a bot for a server (OWNER/ADMIN), receive the token once, bots authenticate with
  Authorization: Bot <token> and are limited by scopes (read:messages, send:messages). Same permission checks.
- Prisma query logging in dev so I can see generated SQL.
- Client: server rail, channel list, message list (poll every 5 seconds for now), composer, create-server dialog,
  invite link join page, member list, simple role-based UI (hide actions the user cannot do).
- Tests for: permission matrix, pagination boundaries, soft delete visibility.
Stretch (explain only, do not implement): how PostgreSQL table partitioning would work for Message at scale.
Not in scope: sockets, files, DMs, reactions.
```
DONE WHEN: two accounts in two browsers can create a server, join by invite, chat (with the 5 second delay),
and permissions behave (a MEMBER cannot delete a channel). A bot token can post a message.
BREAK IT: turn on the SQL log, load a page, and count queries. Remove the `include` on the author and watch the
count jump (that is N+1). Run `EXPLAIN ANALYZE` on the message list query with and without the index after
seeding 100,000 messages with a script.
BRING BACK: your schema.prisma (it is the foundation of everything), the list of Redis keys, and the self-check answers
you were unsure about.


## V4 — Real-time (Socket.IO, presence, event bus)

SCOPE:
```
- Socket.IO attached to the Express HTTP server. Handshake auth with the access token (users and bots).
  Rooms: user:<id>, server:<id>, channel:<id>. On connect, join the user's server and channel rooms (membership
  checked, re-checked when joining new channels).
- Mutations stay on REST. After a message is created/edited/deleted the service publishes a typed domain event.
- Event bus: publishEvent() appends to a Redis Stream (events). A consumer inside the server reads the stream and
  emits socket events (message.created, message.updated, message.deleted, member.joined, channel.created...).
  Event types and payload schemas live in packages/shared.
- Presence in Redis: user online/offline with heartbeat TTL (multiple tabs count correctly), per-server online
  sets, and typing indicators with a short TTL. Socket events: typing.start, presence updates.
- Socket.IO Redis adapter so several server instances share rooms.
- Graceful shutdown on SIGTERM and SIGINT: stop accepting connections, finish in-flight requests, close
  sockets, Redis and Prisma, then exit. Logged.
- Client: socket provider, replace polling, typing indicator, online dots in member list, reconnect handling
  (refetch missed messages after reconnect using the pagination cursor).
- Compose: ability to run a second server instance on another port for the exercise.
Not in scope: files, DMs, webhooks.
```
DONE WHEN: two browsers see messages, edits, deletes, typing and presence instantly. Killing the server container
with `docker stop` shows a graceful shutdown log, and clients reconnect and catch up.
BREAK IT: run two server instances WITHOUT the Redis adapter, connect browser A to one and B to the other, send a
message (it will not arrive). Enable the adapter and repeat. Then watch `XRANGE events - +` in redis-cli.
BRING BACK: nothing required. This is the version where the extension design starts paying off; note your
questions about events.


## V5 — Files, queues, notifications, webhooks

SCOPE:
```
- MinIO in compose (S3-compatible). Upload flow: client asks the API for a presigned PUT URL (validates size and
  content type), uploads straight to storage, then confirms; the API creates the Attachment and links it to a
  message. Download via presigned GET. Image previews and file chips in the UI. Avatars use the same flow.
- BullMQ with its own worker process (separate container, same codebase, server/src/worker.ts). Queues:
  notifications and webhooks. Retries with exponential backoff, failed jobs kept, a dead-letter view (bull-board
  is allowed as an approved dependency).
- Mentions: parse @username and @everyone, create Notification rows, push a socket event, unread notification
  badge in the UI. Processing happens in the worker, not in the request.
- Outgoing webhooks: Webhook model per server (url, secret, event types). A worker consumes the Redis Stream
  from V4, signs each delivery with HMAC (header), retries with backoff, records every attempt in a
  WebhookDelivery table. Admin UI to add a webhook and see recent deliveries.
- Slash command registry: bots register commands (name, description). When a user sends /name args the API
  publishes a command.invoked event. No built-in commands yet.
- Tests for presign validation, webhook signing, retry behavior.
Not in scope: DMs, search, voice.
```
DONE WHEN: you can upload an image and see it inline, mention someone and they get a notification created by the
worker, and a webhook pointed at a free request-catcher site receives a signed event.
BREAK IT: stop the worker, send mentions, start the worker and watch the backlog drain. Point a webhook at a URL
that returns 500 and watch retries and the dead-letter entry. Try uploading a file larger than the limit.
BRING BACK: nothing required. Bring any questions about queues and streams.


## V6 — Social features and search

SCOPE:
```
- DMs reuse the Channel and Message models: Channel gets type DM or GROUP_DM, nullable serverId, and a
  ChannelMember table. Same message code, same events.
- Friends: send request, accept, decline, remove, block (blocked users cannot DM). Friends list and pending list UI.
- Reactions (unique per message, user, emoji) with live updates. Reply to a message (reply preview in UI).
- Read state: ReadState per user and channel, unread badges and "new messages" divider.
- GIF picker through a server-side proxy to the GIF provider (API key stays on the server).
- Search: PostgreSQL full-text search with a tsvector column and GIN index, endpoint
  /api/v1/search?q=&serverId=&channelId=&from=, results ranked with highlighted snippets, only searching channels
  the user can access. Search bar and results panel in the UI.
- Tests for block rules, DM permissions, and search access control.
Not in scope: voice, threads as separate channels (replies only), Elasticsearch.
```
DONE WHEN: DM works end to end, blocked users cannot message, reactions and unread badges update live, search
returns ranked results and never leaks a channel the user is not in.
BREAK IT: search with a plain LIKE query on 100,000 messages and compare against the GIN index using
EXPLAIN ANALYZE. Try to search a private channel from a non-member account (expect nothing).
BRING BACK: nothing required.


## V7 — Voice, video and screen share

SCOPE:
```
- New service media/ (Node + mediasoup) in its own container. UDP port range and announced IP configured through
  env. The main server is the signaling path: Socket.IO events for join voice channel, create transport,
  produce, consume, resume, leave. The media service holds mediasoup workers, routers and room state.
- Channel type VOICE. Voice channel UI: join/leave, participant tiles, mic toggle, camera toggle, screen share as a
  second producer, mute and deafen (client-side plus state broadcast), speaking indicator using the audio level
  observer, active participants shown in the channel list.
- Custom status and simple "Playing/Watching" activity text that the user sets manually, shown in the member list.
- Clean-up when a user disconnects mid-call.
- A doc explaining signaling vs media transport, SFU vs mesh, and why TURN is needed on real networks
  (do not implement TURN now).
Not in scope: recording, TURN server, Kubernetes.
```
DONE WHEN: two browser profiles in a voice channel hear each other, see each other's cameras, and one can share a
screen. Leaving or closing a tab removes the participant for the other side.
BREAK IT: close a tab abruptly and see how long the ghost participant lasts. Block the UDP range in the container
config and see what breaks. Join with 4 tabs and watch CPU on the media container.
BRING BACK: nothing required, but this is the hardest version. Bring questions about signaling.

