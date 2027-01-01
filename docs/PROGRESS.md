# Progress

## Current version
P5 complete (Run 2 `P2 → P5` finished — next: Run 3 `P6 → P8`)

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
- P1 (`p1.0`): EchoSphere rebrand (`brand.ts`, `terms.ts`, `@echosphere/*`, `name: echosphere`, `DISCORD_HITS=0`), Ink & Paper design system + self-hosted fonts, full Radix UI kit + `/dev/ui`, persistent `voiceStore.ts`, virtualized `MessagePane`, 15-feature parity verified, 6 strict-TS Prisma fixes, live `echosphere_dev` + `smoke.sh` green
- P1.1 (`Top-Shelf Studio`): completely original non-Discord layout (floating `StudioHeader` + horizontal `RoomPillStrip` + sculpted `22px` floating cards + modern right/left chat bubbles + floating pill composer + 2-column Bento Home Dashboard), solid Teal **`+ Add Friend`** button & quick dialog, removed inline Voice/Chat room delete trap (moved to `Space Settings → Rooms` with confirmation modal), fixed Voice Leave ghost participant bug (`voiceStore.ts` + `voiceSignaling.ts`), fixed Socket.IO `.payload` unwrap TypeErrors, fixed `CallBar` overlap, verified live in real browser (desktop `1440px` + mobile `390px`)
- P1.3 / P1.4: upgraded `SpaceTabsHeader.tsx` to larger rounded-square icon tabs with hover tooltips, and removed `QUICK_EMOJIS` hover reaction prompts from `MessagePane.tsx`
- P2 (`p2.0`): profiles, account settings (`SettingsModal` 6 tabs + `ProfileCard`), Mailpit SMTP relay, active sessions list/revoke, password change/reset, TOTP 2FA with QR code & hashed recovery codes, privacy/notification preferences
- P3 (`p3.0`): privacy enforcement (`whoCanFriend`/`whoCanDm`, bidirectional block), DM mute/hide/auto-reopen, group DM rename/add/remove/leave/owner transfer (max 10)
- P4 (`p4.0`): custom roles, 32-bit `BigInt` `computePermissions`, sections, room overwrites, bans, timeouts, nicknames, audit log, custom emoji, `SpaceAdminPanel`
- P5 (`p5.0`): pins, real threads (create/list/archive/follow), strict SSRF-safe link previews cached in Redis, `PinsThreadsModal`, `vitest` `testTimeout: 15000` (11/11 files, 50/50 tests green)

## Known gaps
- Google & GitHub OAuth routes return `501 OAUTH_NOT_CONFIGURED` until keys are added to `.env` ("needs keys").
- Tenor GIF proxy (`TENOR_API_KEY`) returns `501 GIF_NOT_CONFIGURED` until key is added to `.env` ("needs keys").
- `FriendsModal` `onOpenDm` currently closes the modal without switching to a DM view; `HomePage.tsx` is unused legacy V2 code.
- Live 2-browser audio/video/screen-share loopback test should be exercised manually by the user.

## Decisions log
- 2027-01-01 - P2 `nodemailer` (`^6.10.0`, `@types/nodemailer` `^6.4.17`), `otplib` (`^12.0.1`), `qrcode` (`^1.5.4`, `@types/qrcode` `^1.5.5`) — Local SMTP mail to Mailpit, TOTP 2FA secrets/verification, and QR data URL generation (skipped `sharp` to avoid native Alpine build risks).
- 2027-01-01 - P1 UI primitives & design system (`@echosphere/client`): `@radix-ui/react-avatar` `^1.3.7`, `@radix-ui/react-checkbox` `^1.4.8`, `@radix-ui/react-context-menu` `^2.5.3`, `@radix-ui/react-dialog` `^1.3.8`, `@radix-ui/react-dropdown-menu` `^2.3.3`, `@radix-ui/react-popover` `^1.5.1`, `@radix-ui/react-radio-group` `^1.5.8`, `@radix-ui/react-scroll-area` `^1.4.7`, `@radix-ui/react-select` `^2.5.3`, `@radix-ui/react-slider` `^1.7.3`, `@radix-ui/react-slot` `^1.5.6`, `@radix-ui/react-switch` `^1.4.8`, `@radix-ui/react-tabs` `^1.2.8`, `@radix-ui/react-tooltip` `^1.5.3` — Accessible unstyled UI primitives for EchoSphere UI kit.
- 2027-01-01 - P1 icons/overlays/virtualization/forms/fonts (`@echosphere/client`): `lucide-react` `^1.98.0`, `cmdk` `^1.1.1`, `sonner` `^2.0.8`, `@tanstack/react-virtual` `^3.15.7`, `react-hook-form` `^7.95.0`, `@hookform/resolvers` `^7.1.2`, `@fontsource/manrope` `^6.0.0`, `@fontsource/bricolage-grotesque` `^6.0.3`, `@fontsource/jetbrains-mono` `^6.0.2`, `clsx` `^2.1.1`, `tailwind-merge` `^3.7.3` — Self-hosted fonts, icons, command palette, toasts, virtualized messages, forms, and class merging.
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
