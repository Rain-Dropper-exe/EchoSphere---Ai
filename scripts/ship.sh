#!/usr/bin/env bash
# Tags and pushes a finished version. Usage: ./scripts/ship.sh 3   (tags v3.0)
set -e
v="${1:?usage: ./scripts/ship.sh <version number>}"
[ -z "$(git status --porcelain)" ] || { echo "Working tree not clean. Commit first."; exit 1; }
git checkout main
git tag "v${v}.0"
git push origin main --tags
echo "Pushed main and tag v${v}.0"
