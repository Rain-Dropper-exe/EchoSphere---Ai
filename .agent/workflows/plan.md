---
description: Plan the current version (no code). Writes docs/plans/V<n>.md and stops for approval.
---

# /plan

1. Read AGENTS.md, docs/ROADMAP.md and docs/PROGRESS.md. The "Current version" in docs/PROGRESS.md decides the version <n>.
2. Read the section for that version in docs/SCOPES.md. That section is the ONLY scope. Do not build ahead.
3. Do NOT write application code. Create docs/plans/V<n>.md containing:
   - Goal in 3 sentences.
   - Assumptions (list anything ambiguous).
   - API contract: every route (method, path, auth, request, response, errors) and every socket event, written as Zod schemas to be placed in packages/shared.
   - Database changes (Prisma models, indexes, why each index).
   - Redis keys used (name, type, TTL, purpose).
   - File list per owner (backend, frontend, devops) with one line per file.
   - Dependencies to add, each with purpose and one alternative. I must approve them.
   - Order of work, and which parts can run in parallel.
   - How we will verify it works (commands and manual checks, taken from DONE WHEN in docs/SCOPES.md).
4. Stop. Tell me the plan is ready and wait for my written approval. Do not continue on your own.
