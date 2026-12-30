#!/usr/bin/env bash
# Runs every check on your machine. Run from the repo root: ./scripts/verify.sh
set -u
fail=0
step() { echo; echo "=== $1 ==="; }
run() { "$@" || { echo "FAILED: $*"; fail=1; }; }

step "install";   run pnpm install
step "typecheck"; run pnpm -r typecheck
step "lint";      run pnpm -r lint
step "test";      run pnpm -r test

step "docker compose up"
if docker compose up -d --build; then
  echo "waiting for the server to become ready (up to 90s)..."
  ok=0
  for i in $(seq 1 45); do
    if curl -fsS http://localhost:3001/ready >/dev/null 2>&1; then ok=1; break; fi
    sleep 2
  done
  if [ "$ok" = 1 ]; then echo "READY OK"; else echo "FAILED: /ready never returned 200"; fail=1; fi
  echo; echo "--- last server logs ---"; docker compose logs --tail=30 server
  docker compose down
else
  echo "FAILED: docker compose up --build"; fail=1
fi

echo
if [ "$fail" = 0 ]; then echo "ALL CHECKS PASSED"; else echo "SOME CHECKS FAILED: paste this whole output to the agent"; fi
exit $fail
