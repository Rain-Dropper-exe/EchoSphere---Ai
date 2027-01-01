# Product spec (copy to docs/PRODUCT_SPEC.md)

Goal: a complete daily-use real-time community app with a new identity. Functionality first, no vanity features.
Status key: BUILT = backend exists from Phase 1 but UI is missing or bare. PARTIAL = exists but too limited.
NEW = not built. Version = where it is built in Phase 1B (P1 to P8).

## Why the current screen looks empty
Phase 1 scopes asked agents for a minimal UI so the focus stayed on the backend. What you see is a test harness.
Many buttons in it (Webhooks, Invites, Inbox...) are developer and admin features that should live inside settings
menus, not in the main navigation. Webhooks were built as the "plug-in point" for bots and later AI agents, so
they belong under Space settings > Integrations, visible to admins only.

| Area | Feature | Status | Version |
|---|---|---|---|
| Identity | Unique username + separate display name | PARTIAL | P2 |
| | Avatar, banner, bio, pronouns, accent color | NEW | P2 |
| | Custom status with emoji and auto-expiry | PARTIAL | P2 |
| | Presence: Online, Idle (auto), Do not disturb, Invisible | PARTIAL | P2 |
| | Profile card on click/hover, mutual friends and Spaces | NEW | P2 |
| Account | Change email/password, email verification, password reset | NEW | P2 |
| | Active sessions list with revoke, delete account | NEW | P2 |
| | Two-factor authentication (TOTP) | NEW | P2 |
| Settings | Appearance (theme, density, font size, reduced motion) | NEW | P2 |
| | Notifications, Privacy, Keybinds, Voice and video | NEW | P2, P6 |
| Friends | Add by username, requests, accept/decline, remove, block | BUILT | P3 |
| | Tabs Online / All / Pending / Blocked, mutual Spaces | NEW | P3 |
| | Privacy: who can add me, who can DM me | NEW | P3 |
| Direct messages | 1:1 DMs, group DMs (name, icon, add/remove people) | BUILT/PARTIAL | P3 |
| | Unread badges, mute, close/reopen conversation | PARTIAL | P3 |
| | 1:1 and group calls with ring, accept, decline | NEW | P7 |
| Spaces | Create with icon, banner, description | PARTIAL | P4 |
| | Sections (categories), reorder rooms, private rooms | PARTIAL | P4 |
| | Custom roles, colors, hierarchy, @everyone, assign to people | NEW | P4 |
| | Granular permissions + per-room overrides | NEW (today only 3 fixed roles) | P4 |
| | Invites: expiry, max uses, revoke, landing preview | PARTIAL | P4 |
| | Moderation: kick, ban (with reason), timeout, slowmode | NEW | P4 |
| | Audit log, custom emoji, bans list, integrations | NEW | P4 |
| | Transfer ownership, leave, delete | PARTIAL | P4 |
| Messaging | Markdown, code blocks with highlighting, spoilers | NEW | P5 |
| | Mentions (@person @role @everyone, #room), emoji picker + custom emoji | PARTIAL | P5 |
| | Reactions, replies, edit, delete, pin | BUILT | P5 |
| | Real threads (start from a message, thread list, archive) | NEW | P5 |
| | Attachments: multiple, drag-drop, paste, progress, image/video/audio/file previews, lightbox | PARTIAL | P5 |
| | GIF picker (provider-swappable) | BUILT | P5 |
| | Link previews (server-side, SSRF-safe) | NEW | P5 |
| | Search with filters (from:, in:, has:, before:, after:) | PARTIAL | P5 |
| | Unread dividers, jump to first unread, drafts per room | PARTIAL | P5 |
| | Basic polls | NEW | P5 (stretch) |
| Voice | Join/leave, mute/deafen, speaking rings, call bar | PARTIAL | P6 |
| | Input/output device pick, mic test meter | NEW | P6 |
| | Voice activity vs push-to-talk (in-tab), input sensitivity | NEW | P6 |
| | Noise suppression, echo cancellation, auto gain toggles | NEW | P6 |
| | Per-person volume and local mute | NEW | P6 |
| | Moderator: server mute/deafen, move, disconnect, user limit | NEW | P6 |
| | Reconnect handling, network quality indicator | NEW | P6 |
| Video | Camera on/off with device pick and preview | PARTIAL | P7 |
| | Screen share with quality presets, source choice, audio share | PARTIAL | P7 |
| | Grid and focus layouts, pin a tile, fullscreen, Picture-in-Picture | NEW | P7 |
| | Several people sharing at once, simulcast | NEW | P7 |
| | Soundboard: per-Space clips, volume, cooldown, permission | NEW | P7 |
| Notifications | Per Space/room: all, mentions only, muted | NEW | P8 |
| | Desktop notifications, sounds, tab title/favicon badge | NEW | P8 |
| Quality | Installable web app (PWA), mobile layout, accessibility pass | NEW | P8 |
| | Playwright end-to-end suite with two browsers (reused by Jenkins) | NEW | P8 |

## Deliberately skipped (no functional value or too heavy for now)
Shop, quests, activities/games, subscriptions and boosts, stickers, server discovery, stage rooms, forum rooms,
clips, profile decorations/effects. Possible later: polls beyond basic, forum rooms, stage rooms, an Electron desktop
app (needed for true global push-to-talk hotkeys).

## Honest limits to expect
- Push-to-talk works only while the tab is focused in a browser. Global hotkeys need a desktop app.
- Screen-share audio works only where the browser supports it (mostly Chromium, and only for tab/system audio).
- Real-world voice across different networks needs a TURN server (planned for the AWS phase). On your PC, it works
  without one.
- Email features use a local mail catcher (Mailpit) in dev. A real provider comes in the AWS phase.
