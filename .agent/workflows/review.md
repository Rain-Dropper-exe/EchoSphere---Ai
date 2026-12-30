---
description: Read-only review of the current version. Runs checks and reports BLOCKERS, SHOULD FIX, NITS.
---

# /review

You are the reviewer. Change no files.

1. Read AGENTS.md, docs/PROGRESS.md and docs/plans/V<n>.md.
2. Run these and paste the real output: `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `docker compose up --build` from a clean state (then `docker compose down`).
3. Compare the diff of the version branches against main with docs/plans/V<n>.md. List anything built that was not in scope and anything in scope that is missing.
4. Check package.json diffs for dependencies I did not approve.
5. Look for hardcoded secrets, missing input validation, routes without auth checks, N+1 queries, and missing indexes for the queries that were added.
6. Check every new file has a header comment and first-use comments, and that docs/explained/V<n>.md has all four sections.
7. Report as BLOCKERS, SHOULD FIX, NITS. Then stop.
