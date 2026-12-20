#!/usr/bin/env bash
# One check for every Wbcom app and the kit: typecheck, lint (when the repo has an ESLint
# config), unit tests. Run from the repo root: `npm run check`.
set -euo pipefail

echo "== typecheck"
npx tsc --noEmit

if ls eslint.config.* >/dev/null 2>&1; then
  echo "== lint"
  npx eslint .
else
  echo "== lint skipped (no eslint.config.*)"
fi

echo "== test"
npx jest --silent
