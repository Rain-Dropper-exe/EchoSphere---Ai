# Project Status

Last updated: 2026-12-30

## V2 — Authentication (Reviewed & Tagged `v2.0`)

### What Works (Verified by `@reviewer` in #15)
- **Checks**:
  - `pnpm.cmd -r typecheck`: PASS (exit 0 — `packages/shared`, `server`, `client`)
  - `pnpm.cmd -r lint`: PASS (exit 0 — `packages/shared`, `server`, `client`)
  - `pnpm.cmd -r test`: PASS (exit 0 — `server`: 2 test files, 10 tests passed in 2.02s covering register, duplicate 409, login, `requireAuth`/`/users/me`, refresh rotation + reuse detection revoking all sessions, logout, IP rate limit 429, OAuth gating 501, health 200, 404 error shape)
  - `pnpm.cmd --filter @discord/client build`: PASS (exit 0)
- **Security**:
  - Passwords hashed with `bcryptjs` (pure JS, no native build issues).
  - Short-lived JWT access token (15m) held strictly in memory in Zustand on the client.
  - Refresh token sent as `HttpOnly` + `SameSite` cookie scoped to `/api/v1/auth`, stored hashed in Redis with 7-day TTL, rotated on every refresh, with reuse detection revoking all user tokens.
  - Google & GitHub OAuth strictly require verified email (`e.verified === true`).
- **Config & Docs**:
  - `docs/plans/V2.md` and `docs/explained/V2.md` complete.
  - Root `.env.example`, local `.env`, and `docker-compose.yml` updated with V2 auth env vars.

### UNVERIFIED at Runtime
- **Docker**: Unavailable on host (`docker compose config` -> `DOCKER_UNAVAILABLE`; live Postgres/Redis and end-to-end Docker Compose stack unverified).
- **Prisma Client regeneration**: `prisma generate` needs to run once with network (or inside Docker build) to pick up the `OAuthAccount` model (`ENOTFOUND binaries.prisma.sh` inside sandbox).
- **OAuth runtime**: Google & GitHub OAuth routes return `501 OAUTH_NOT_CONFIGURED` until keys are configured ("needs keys").

### `.env` Keys Needed for Google / GitHub OAuth
Fill these in your local `.env` (never commit `.env`):
```dotenv
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:3001/api/v1/auth/google/callback

GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_CALLBACK_URL=http://localhost:3001/api/v1/auth/github/callback
```

### Verification Command
Once Docker Desktop is installed and running, run from the repo root in Git Bash (`E:\Apps\Git\bin\bash.exe`):
```bash
./scripts/verify.sh
```

---

## Current Baseline: V1 (Skeleton & Docker Compose)

### Verified / Done
- **Git repository**: Already initialized with remote `origin` (`https://github.com/Rain-Dropper-exe/Discord---Ai.git`).
  - `origin/main`: `c395b19` (`V0: project rules, roadmap, scopes, and workflows`)
  - `v1-skeleton`: `47c56c5` (`V1: monorepo skeleton, health API, React client, Docker Compose`) + `scripts/` and `docs/STATUS.md` committed on `v1-skeleton` (history preserved; not overwritten).
  - Tag `v1.0` created locally on the V1 baseline commit.
- **Secrets hygiene**: Verified `.gitignore` excludes `.env`, `.env.local`, `.env.*.local`, and `node_modules/`.
- **Local env**: Copied `.env.example` to `.env` (untracked / ignored by git).
- **Dependencies**: `pnpm.cmd install` succeeded (exit code 0, 405 packages installed, Prisma engines & client postinstall completed) with `node v24.20.0` and `pnpm 9.15.4`.

### UNVERIFIED at Runtime
- **Docker**: `docker` was not found on `PATH`, `%LOCALAPPDATA%\Programs\Docker\Docker\resources\bin`, or `C:\Program Files\Docker\Docker\resources\bin`.
- Because Docker is unavailable in this environment, the following are **UNVERIFIED** at runtime:
  - `docker compose up --build`
  - PostgreSQL & Redis containers and healthchecks
  - `GET /ready` against live Postgres + Redis
  - End-to-end client ↔ server Docker networking

### Pending Pushes
- Local `v1.0` tag and new commit(s) on `v1-skeleton` (containing `scripts/`, `docs/STATUS.md`, and `pnpm-lock.yaml` if added) have **not** been pushed to `origin` yet.
- Merging `v1-skeleton` into `main` and pushing `main --tags` is pending user review/auth:
  ```bash
  git checkout main
  git merge v1-skeleton
  git push origin main --tags
  ```

### How to Run Full Verification
Once Docker Desktop is installed and running, run from the repo root in Git Bash (`E:\Apps\Git\bin\bash.exe`):
```bash
./scripts/verify.sh
```
This runs `pnpm install`, `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, builds and starts `docker compose up -d --build`, polls `http://localhost:3001/ready`, prints server logs, and tears down the stack.

### Notes for Windows PowerShell 5.1
- Use `pnpm.cmd` instead of `pnpm` (PowerShell execution policy blocks `.ps1` shims).
- Git Bash is available at `E:\Apps\Git\bin\bash.exe`.
