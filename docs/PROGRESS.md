# Progress

## Current version
Phase 1 Verified (`v7.1` / `phase1-verified`) — next: V8

## Done
- V0: project rules and plan
- V1: monorepo skeleton, health API, React client, Docker Compose, scripts (tagged `v1.0`)
- V2: authentication with rotating refresh tokens, reuse detection, OAuth (Google/GitHub), rate limiting, React auth UI (tagged `v2.0`)
- V3: servers, channels, messages, RBAC, invites, bot accounts/tokens, cursor pagination, soft deletes (tagged `v3.0`)
- V4: real-time Socket.IO, Redis Stream event bus, multi-tab presence, typing indicators, Redis adapter, graceful shutdown (tagged `v4.0`)
- V5: MinIO presigned uploads, BullMQ worker, mentions, HMAC webhooks, dead-letter view, slash commands (tagged `v5.0`)
- V6: DMs/GROUP_DMs, friends/block, reactions, replies, read states, Tenor GIF proxy, PostgreSQL full-text search (tagged `v6.0`)
- V7: voice/video mediasoup SFU service (`media/`), Socket.IO voice signaling, custom status/activity, WebRTC explainer (tagged `v7.0`)
- v7.1 (`phase1-verified`): live Docker Compose stack (all 7 containers healthy), all 6 Prisma migrations (`0001`–`0006`) applied, `scripts/smoke.sh` passed end to end, `mediasoup-client` wired in `VoiceChannelPane.tsx`

## Known gaps
- Google & GitHub OAuth routes return `501 OAUTH_NOT_CONFIGURED` until keys are added to `.env` ("needs keys").
- Tenor GIF proxy (`TENOR_API_KEY`) returns `501 GIF_NOT_CONFIGURED` until key is added to `.env` ("needs keys").
- `FriendsModal` `onOpenDm` currently closes the modal without switching to a DM view; `HomePage.tsx` is unused legacy V2 code.
- Live 2-browser audio/video/screen-share loopback test should be exercised manually by the user.

## Decisions log
- 2027-01-01 - v7.1 `pgsty/minio:latest` & `pgsty/mc:latest` - Drop-in public replacements because MinIO removed `minio/minio` from Docker Hub.
- 2027-01-01 - v7.1 `.dockerignore` - Excludes Windows host `**/node_modules` and `**/dist` so container builds keep Linux symlinks.
- 2027-01-01 - v7.1 `mediasoup-client` (`^3.29.2`) - Official browser WebRTC client matching `mediasoup` on `media/`.
- 2026-12-30 - V2 `bcryptjs` (+ `@types/bcryptjs`) - Pure-JS password hashing to avoid native `node-gyp` build issues in Docker/Windows.
- 2026-12-30 - V2 `jsonwebtoken` (+ `@types/jsonwebtoken`) - Standard HS256 JWT signing/verification for 15m access tokens.
- 2026-12-30 - V2 `cookie-parser` (+ `@types/cookie-parser`) - Express middleware to parse HttpOnly refresh token cookies.
- 2026-12-30 - V2 `passport`, `passport-google-oauth20`, `passport-github2` (+ `@types/*`) - OAuth 2.0 strategies gated on env vars (marked "needs keys" when unset).
- 2026-12-30 - V2 `ulid` - Time-sortable pure-JS unique IDs for users, OAuth accounts, and refresh token IDs.
- 2026-12-30 - V4 `socket.io` & `@socket.io/redis-adapter` - Real-time WebSocket server with rooms and multi-instance Redis pub/sub adapter.
- 2026-12-30 - V5 `@aws-sdk/client-s3` & `@aws-sdk/s3-request-presigner` - Official S3-compatible client & presigned PUT/GET URLs (works with MinIO locally and AWS S3 in Phase 3).
- 2026-12-30 - V5 `bullmq` - Redis-backed job queues (`notifications`, `webhooks`) with exponential backoff and dead-letter retention.
- 2026-12-30 - V7 `media/` (`mediasoup`, `express`, `zod`, `dotenv`) - Standalone WebRTC SFU service for voice, video, and screen share.

## Things I did not understand
(write confusing items here, ask Claude or the agent)
