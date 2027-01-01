# Design brief (copy to docs/DESIGN_BRIEF.md). Agents must follow it for every screen.

## 1. Name and branding rules
- The product name is "EchoSphere" (chosen by the developer; it can still be changed later). It lives in exactly two places: packages/shared/src/brand.ts and the
  client env VITE_APP_NAME. Changing the name later must be a one-line edit.
- The word "Discord" must not appear anywhere in UI text, code identifiers, package names, container names, DB names,
  seed data, docs a user would read, or asset names. P1 includes a scripted, reviewed rename
  (@discord/shared -> @echosphere/shared, discord_dev DB -> echosphere_dev, etc.).
- Do not copy third-party logos, colors, sounds, emoji art or copy. Icons: lucide-react. Sounds: CC0 only, with the
  license noted in docs/ASSETS.md.
- Terminology (UI reads these from packages/shared/src/terms.ts, editable in one place):
  Server -> Space | Channel -> Room | Text channel -> Chat room | Voice channel -> Voice room |
  Category -> Section | Direct message -> Direct message | Role -> Role | Members -> People.

## 2. Layout concept: "Dock and Canvas"
Desktop, left to right:
1. Dock (64px): Home, then your Spaces as rounded-square tiles (drag to reorder, drag onto each other to make a
   folder), then Add/Join. Unread dot and mention count on tiles. Tooltip with name.
2. Room tree (260px, collapsible): Space name as a menu button (Invite people, Space settings, Create room,
   Notification settings, Leave). Rooms grouped into collapsible Sections. Voice rooms show their live participants
   inline underneath, with speaking rings.
3. Canvas (flexible): the room. Top bar: room name, topic, pins, search, notification bell, People toggle, and a
   Split button that opens a SECOND room side by side (the signature feature; desktop only, max 2 panes).
4. Context drawer (320px, slides over the Canvas, closable): People list, thread, pins, or a profile, depending on
   what was opened. Never a permanently fixed column.
5. Call bar: when in a call, a floating pill centered at the bottom of the Canvas with mute, deafen, camera, share,
   soundboard, settings, leave, and a pop-out (Picture-in-Picture) button. It stays while you browse other rooms.
6. Command palette (Ctrl/Cmd+K): jump to any room, person or Space, or run actions (Create room, Toggle theme, Mute...).
Home: Friends (tabs: Online, All, Pending, Blocked, Add friend) and the Direct messages list with unread badges.
Mobile web (<768px): bottom tab bar (Home, Spaces, Search, You). Rooms are full-screen pages. The drawer becomes a
bottom sheet. No split view.

## 3. Visual language
Two themes, both first-class (default follows the OS): "Ink" (dark) and "Paper" (light). Tokens are CSS variables
defined once in client/src/ui/tokens.css and mapped into Tailwind.

| Token | Ink | Paper |
|---|---|---|
| bg | #151310 | #FAF6EF |
| surface-1 | #1C1915 | #F2ECE2 |
| surface-2 | #25211B | #EAE2D4 |
| border | #332E26 | #DDD3C2 |
| text | #F3EEE6 | #1F1A14 |
| text-muted | #A39B8E | #6B6254 |
| accent (amber) | #F5A524 | #C77F00 |
| accent-2 (teal) | #34C3A8 | #14877A |
| danger | #EF5B5B | #C73A3A |
| success | #4CC38A | #1F8A57 |

- All text/background pairs must meet WCAG AA contrast. Check and adjust the hex values if they fail.
- Shape: radius 12px for surfaces, 999px for pills and avatars in tiles, soft layered shadows, no hard 1px boxes
  everywhere. Spacing on a 4px grid.
- Type (self-hosted through @fontsource, no external font requests): Manrope for UI, Bricolage Grotesque for headings
  and Space names, JetBrains Mono for code. Base 15px, comfortable line height.
- Motion: 150-200ms ease-out for open/close and hover; speaking rings pulse softly; everything respects
  prefers-reduced-motion.

## 4. Messages (the part people stare at all day)
- A message row: avatar, display name in the author's top role color, time, content. Consecutive messages from the
  same author within 5 minutes collapse under the first.
- Replies show a curved thread line up to a one-line preview of the parent.
- Your own messages get a faint accent tint along the left edge.
- Hover toolbar: react, reply, thread, more (edit, pin, copy link, delete...). Right-click opens the same menu.
- Density setting: Cozy (default) and Compact.
- Unread: a "New messages" divider and a jump-to-first-unread pill.
- Composer: auto-growing, shows reply/edit context chip, attachments tray with progress, emoji and GIF buttons,
  markdown shortcuts, slowmode countdown, disabled state with a clear reason when you lack permission.

## 5. Quality bars for every screen
- States: loading skeletons, empty states with a helpful action, error states with retry, permission-denied states.
- Keyboard: everything reachable, visible focus rings, Escape closes layers, focus is trapped and restored in dialogs.
- Responsive from 360px wide. No horizontal scroll.
- Message list and member lists are virtualized.
- A dev-only route /dev/ui shows every component in every state (light and dark). Review happens there.
- No lorem ipsum, no placeholder buttons that do nothing. A feature is either real or not shown.

## 6. Tech for the UI layer (approved set; record versions in the Decisions log)
Tailwind v4 (already), Radix UI primitives, lucide-react, cmdk (palette), sonner (toasts), @tanstack/react-virtual,
react-hook-form + zod resolver (forms), @fontsource packages. Anything else needs a one-line reason.
