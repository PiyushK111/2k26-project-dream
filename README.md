# Uday

A calm self-help and habit app (working name). The full specification is in
[APP_BUILD_PROMPT.md](APP_BUILD_PROMPT.md); choices made along the way are in
[DECISIONS.md](DECISIONS.md).

**Status: all 10 phases are built. It is not ready for the public.** What is left needs
people: expert, Hindi, cultural and legal reviews, verified helplines, trained moderators, and
tests on a real phone. `npm run release:check` lists every open point.

## Run it

Expo SDK 58 needs Node 22.13 or newer. This machine's system Node is older, so
a portable Node 24 sits in `.tools/node`. Put it on the path for the current
terminal first.

PowerShell (use `npm.cmd`, because PowerShell blocks `npm.ps1` on this machine):

```powershell
$env:Path = "$PWD\.tools\node;$env:Path"
npm.cmd install      # first time only
npm.cmd start
```

Git Bash:

```bash
export PATH="$PWD/.tools/node:$PATH"
npm install      # first time only
npm start
```

Then install **Expo Go** on an Android phone on the same Wi-Fi and scan the QR
code. If the phone cannot reach the computer, use `npx expo start --tunnel`.

Expo Go is for looking at the app only: its database is **not encrypted**
(DECISIONS.md, item 7). For real testing make a development build, which needs
Android Studio or an Expo account: `npx expo run:android` or
`npx eas-cli@latest build --profile development --platform android`.

## Check it

```bash
npm run check           # types, lint, app tests and server tests, side by side (Git Bash)
npm run test:server     # only sync, access rules, Circles, message check
npm run release:check   # what still blocks a release
```

In PowerShell, use `npm.cmd` in place of `npm`.

## Where things are

```
app/            screens (Expo Router)
src/features/   one folder per area: today, plan, learn, practice, games, recovery, journal, circles, ...
src/components/ shared UI
src/db/         SQLite schema, migrations, encryption key, sync
src/lib/        i18n, dates, settings, feature switches, Supabase client
src/theme/      colours, type, spacing
content/        lessons, culture packs, helplines, review sign-offs
supabase/       database migrations, seeds, send-message function, tests
moderator/      web page for moderators
docs/           server setup, release checklist, and drafts: privacy policy, store listing, moderator guide
.maestro/       flows for a phone or emulator
__tests__/      app tests
```

## Accounts and Circles

Both are off until a server exists: see [docs/SERVER_SETUP.md](docs/SERVER_SETUP.md).
Without it the app works fully on the phone.

## Before any release

See [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).

# 2k26-project-dream
