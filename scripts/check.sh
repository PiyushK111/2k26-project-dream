#!/usr/bin/env bash
# Type check, lint and tests side by side. Prints only problems and totals.
export PATH="$(cd "$(dirname "$0")/.." && pwd)/.tools/node:$PATH"
cd "$(dirname "$0")/.." || exit 1
t=$(mktemp -d)
# Route types are generated; start from a fresh copy so renamed or new screens are known.
# An open dev server (npm start) may overwrite them in a form that says "/journal/index"
# for "/journal", so in that case generate them once more and repeat the type check.
routes=.expo/types/router.d.ts
types() {
  for try in 1 2 3; do
    rm -f "$routes"
    npx expo customize tsconfig.json >/dev/null 2>&1
    npx tsc --noEmit >"$t/tsc" 2>&1; echo $? >"$t/tsc.rc"
    [ "$(cat "$t/tsc.rc")" = 0 ] || grep -q '/index`' "$routes" || break
    [ "$(cat "$t/tsc.rc")" = 0 ] && break
  done
}
types &
(npx expo lint >"$t/lint" 2>&1; echo $? >"$t/lint.rc") &
(npx jest --maxWorkers=50% "$@" >"$t/jest" 2>&1; echo $? >"$t/jest.rc") &
(npm run -s test:server >"$t/server" 2>&1; echo $? >"$t/server.rc") &
wait
strip() { sed 's/\x1b\[[0-9;]*m//g' "$1"; }
echo "tsc $(cat "$t/tsc.rc")"; strip "$t/tsc" | cut -c1-300 | head -25
echo "lint $(cat "$t/lint.rc")"; strip "$t/lint" | grep -v '^\s*$' | head -25
echo "jest $(cat "$t/jest.rc")"; strip "$t/jest" | grep -v '^\s*at \|^\s*$' | grep -E -A14 '●|^Tests:|^Test Suites:' | head -90
echo "server $(cat "$t/server.rc")"; strip "$t/server" | grep -v '^\s*at ' | grep -E '^ℹ (tests|pass|fail)|✖|rror:|^(Test|Unseen) set' | head -30
[ "$(cat "$t/server.rc")$(cat "$t/tsc.rc")$(cat "$t/lint.rc")$(cat "$t/jest.rc")" = 0000 ]
