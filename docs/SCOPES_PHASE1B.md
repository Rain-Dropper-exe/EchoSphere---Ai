# Phase 1B scopes (P1 to P8). Copy to docs/SCOPES_PHASE1B.md

Read docs/DESIGN_BRIEF.md and docs/PRODUCT_SPEC.md before every version. Each section has SCOPE, DONE WHEN (tests
plus a manual checklist), and TRY IT (what the developer clicks through). Existing tests and scripts/smoke.sh must keep
passing; update them when an API changes on purpose and say so in docs/explained.
Every version: add backend tests for every new rule (permissions, validation, limits), add client tests for key logic,
add screenshots at desktop and mobile width to docs/screens/P<n>/ if a browser tool is available, and write
docs/explained/P<n>.md.

---

## P1 — Identity, design system and new app shell

SCOPE:
```
1. Rename: product name "EchoSphere". Add packages/shared/src/brand.ts and terms.ts. Scripted rename of
   @discord/shared, DB and container names, docs and UI text so the word "Discord" appears nowhere (search the repo
   case-insensitively to prove it). Keep the git history intact. Dev databases may be reset; say so.
2. Design system per docs/DESIGN_BRIEF.md: tokens.css (Ink and Paper themes, theme switch following the OS with a
   manual override saved locally), Tailwind mapping, self-hosted fonts.
3. UI kit in client/src/ui/ built on Radix primitives: Button, IconButton, Input, Textarea, Select, Switch, Slider,
   Checkbox, RadioGroup, Tabs, Dialog, Sheet, Popover, DropdownMenu, ContextMenu, Tooltip, Toast (sonner), Avatar
   (with presence dot), Badge, Skeleton, EmptyState, Kbd, ScrollArea, CommandPalette (cmdk). /dev/ui gallery route.
4. App shell: Dock, Room tree (with Sections and a Space menu), Canvas with top bar, Context drawer, Call bar slot,
   Command palette wired to real data (rooms, people, spaces, a few actions), split view (two rooms side by side),
   responsive mobile layout with bottom tabs. React Router nested routes: /home, /home/dm/:roomId,
   /s/:spaceId/r/:roomId, settings as overlay routes.
5. Move existing features to their proper homes using the existing (restyled) components: Invites and Delete under the
   Space menu / settings, Webhooks under Space settings > Integrations (admins only), Inbox as a bell in the top bar,
   Friends under Home, Search in the top bar and Ctrl+K. Remove the row of utility buttons.
6. Message list: new row design, virtualized, collapsing consecutive messages, hover toolbar, reply thread line,
   density setting, own-message tint, skeleton loading, empty states. Composer as in the brief.
Not in scope: new backend features.
```
DONE WHEN: repo search for "discord" (case-insensitive, excluding git history and node_modules) finds nothing; /dev/ui
shows all components in both themes; the app works on desktop and at 390px width; all checks and smoke pass.
TRY IT: switch themes, open Ctrl+K, open a second room in split view, collapse the tree, resize the window to phone width.
STOP AFTER P1 and let the developer review the look before continuing. Everything else inherits this design.

---

## P2 — Profiles, account and settings

(See full Phase 1B spec saved in chat history.)
