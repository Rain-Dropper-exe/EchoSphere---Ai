# Project Status

Last updated: 2026-12-30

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
