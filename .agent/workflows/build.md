---
description: Build the approved plan for the current version with parallel agents, then stop for review.
---

# /build

1. Read AGENTS.md and docs/PROGRESS.md. Confirm docs/plans/V<n>.md exists and that I approved it. If not, stop and tell me to run /plan first.
2. Make sure the git working tree is clean. If it is not, stop and ask me to commit a checkpoint.
3. Spawn parallel agents, each on its own branch, each editing ONLY the folders it owns in AGENTS.md:
   - backend agent on v<n>-backend (server/, packages/shared/, prisma). It writes the contract in packages/shared FIRST and commits it.
   - frontend agent on v<n>-frontend (client/). It starts after the contract commit and builds against it.
   - devops agent on v<n>-devops (infra/, Dockerfiles, compose) ONLY if the plan lists infra work.
4. Every agent follows the hard rules in AGENTS.md: no unapproved dependencies, comment first use of anything new, no placeholder work presented as done.
5. When all agents finish, the backend agent writes docs/explained/V<n>.md covering all agents' work (files, concepts, a break-it-on-purpose exercise, five self-check questions with answers at the bottom).
6. Do NOT merge into main. Do NOT run /review yourself. Report: dependencies added, files per agent, anything unfinished. Then stop.
