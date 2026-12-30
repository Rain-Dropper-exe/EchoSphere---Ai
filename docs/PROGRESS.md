# Progress

## Current version
V4

## Done
- V0: project rules and plan
- V1: monorepo skeleton, health API, React client, Docker Compose, scripts (tagged `v1.0`)
- V2: authentication with rotating refresh tokens, reuse detection, OAuth (Google/GitHub), rate limiting, React auth UI (tagged `v2.0`)
- V3: servers, channels, messages, RBAC, invites, bot accounts/tokens, cursor pagination, soft deletes (tagged `v3.0`)

## Known gaps
- Docker is not installed/reachable on the host, so `docker compose up --build`, live PostgreSQL/Redis, and `/ready` runtime checks are UNVERIFIED.
- `prisma generate` has not yet been re-run with network access (or inside Docker) for V2/V3 models (`OAuthAccount`, `Server`, `ServerMember`, `Channel`, `Message`, `Attachment`, `Invite`, `BotToken`).
- Google & GitHub OAuth routes return `501 OAUTH_NOT_CONFIGURED` until `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` and `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` are added to `.env` ("needs keys").

## Decisions log
- 2026-12-30 - V2 `bcryptjs` (+ `@types/bcryptjs`) - Pure-JS password hashing to avoid native `node-gyp` build issues in Docker/Windows.
- 2026-12-30 - V2 `jsonwebtoken` (+ `@types/jsonwebtoken`) - Standard HS256 JWT signing/verification for 15m access tokens.
- 2026-12-30 - V2 `cookie-parser` (+ `@types/cookie-parser`) - Express middleware to parse HttpOnly refresh token cookies.
- 2026-12-30 - V2 `passport`, `passport-google-oauth20`, `passport-github2` (+ `@types/*`) - OAuth 2.0 strategies gated on env vars (marked "needs keys" when unset).
- 2026-12-30 - V2 `ulid` - Time-sortable pure-JS unique IDs for users, OAuth accounts, and refresh token IDs.

## Things I did not understand
(write confusing items here, ask Claude or the agent)
