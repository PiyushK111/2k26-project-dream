# Decisions

Choices made where the build prompt was open or reality forced one. Newest phase last.

## Phase 1: Foundation

| # | Decision | Why |
|---|---|---|
| 1 | Expo SDK 58 (React Native 0.88, React 19.3, TypeScript 6). | Current stable SDK on the day the project started (2026-12-24). |
| 2 | A portable Node 24 LTS lives in `.tools/node` (git-ignored). The system Node was left alone. | SDK 58 needs Node 22.13 or newer; the machine had Node 14, which other projects may rely on. Install Node 24 system-wide whenever convenient and delete `.tools/`. |
| 3 | Routes are in `app/`, not `src/app/`. | The build prompt fixes the folder layout. Expo Router supports both. |
| 4 | Typeface: Mukta (400, 600, 700), loaded at run time. | One family covers Latin and Devanagari, so mixed text lines up. Only three weights are bundled. |
| 5 | Tab bar is text only, no icons. | `@expo/vector-icons` is being retired and an icon set is a design choice. Labels alone are clear and translate. Revisit in Phase 10. |
| 6 | Local database is opened with a random 256-bit key held in the platform keystore (`expo-secure-store`), using SQLCipher (`useSQLCipher: true`). | Section 6: encrypt the local database. |
| 7 | **In Expo Go the database is not encrypted.** Expo Go ships plain SQLite and ignores the key. The app logs a warning in development. Encryption is real only in a development or production build. | SQLCipher needs a custom native build. Never give Expo Go to test users with real journals. Release checklist: confirm `PRAGMA cipher_version` returns a value. |
| 8 | `android.allowBackup` is `false`. | A cloud backup would restore the database without its keystore key, and sensitive data should not leave the device by a side door. |
| 9 | The whole personal schema from section 5 is created in migration 1. Lists are JSON text, timestamps ISO 8601 UTC text, booleans 0/1. `urge_logs` and `game_sessions` also carry `local_date`. | The schema is already specified, and creating it once avoids a migration per phase. The extra `local_date` follows the rule "store `local_date` with each log". |
| 10 | Language, theme and helpline country are kept in a small `local_settings` table, not in `profiles`/`preferences`. | They are device settings needed before onboarding exists. Phase 2 can copy them into the profile. |
| 11 | Help never touches the database. It reads bundled JSON and in-memory settings. If the database cannot open, the app shows an error screen with the helplines on it. | Principle 6: help must always be reachable. |
| 12 | Help is a header button on every tab: tap 1 opens Help, tap 2 dials. | Acceptance: Help within two taps. |
| 13 | Helpline country is first guessed from the phone's region setting and can be changed on the Help screen. Nothing else is inferred from region. | Shows the right number with no setup. Principle 4 forbids inferring religion; this infers only which phone number to list. |
| 14 | Every helpline has `last_verified: null` and the screen says the number is still being confirmed. | The prompt says the list must be verified against official sources before release. Nobody has done that yet, so the app does not pretend otherwise. |
| 15 | Hindi text was written by the AI and is **not yet reviewed by a fluent speaker**. | Section 7 requires human review, above all for the Help screen. Treat all of `hi.json` and the Hindi in `helplines.json` as draft. |
| 16 | Circles has a build-time switch (`src/lib/features.ts`, off). The tab is hidden and its route redirects to Today. | Section 9: hide Circles until Phase 7 is done and moderators are in place. |
| 17 | The trusted contact is not on the Help screen yet. *(Done in Phase 2, see item 26.)* | It is collected in onboarding (Phase 2); a call button with nothing behind it would be worse than none. |
| 18 | Breathing on the Help screen uses React Native's built-in `Animated`. Reanimated and Skia are not installed yet. | Not needed until the Phase 4 games. With "reduce motion" on, the circle stays still and the words carry the exercise. |
| 19 | Not installed yet: Supabase, TanStack Query, React Hook Form, `expo-notifications`, Maestro. | Each arrives with the phase that first uses it. |
| 20 | App id `com.uday.app` is a placeholder. | "Uday" is a working name. Change it before the first store upload; it cannot change afterwards. |
| 21 | Web is not a target. | Secure storage and SQLCipher do not exist on web. |

## Phase 2: Core loop

| # | Decision | Why |
|---|---|---|
| 22 | Age confirmation is the one onboarding step that cannot be skipped. Answering "under 18" stops the flow with a kind message; Help stays available. The answer is not stored. | "Every question skippable" cannot sensibly cover an 18+ gate. This is a self-declaration, not age verification; legal review (Phase 10) must say whether that is enough. |
| 23 | Onboarding asks for language and a practice, but not for culture. | Culture packs do not exist until Phase 9; a question with nothing behind it is noise. |
| 24 | "None" and skipping the practice question both mean no faith content. The "Faith and culture" life area appears only for people who chose a practice. | Acceptance: skipping faith leaves no religious content anywhere. |
| 25 | Skipping the energy question gives the middle load of 3 actions. The load limits how many open actions Today shows at first; the rest are one tap away ("Show n more"). It can be changed in Settings. | The prompt says energy "sets the initial daily load" without saying what the load does. Hiding is gentler than refusing to add. |
| 26 | The trusted contact is stored in the phone's keystore as one small record, not in the database. Help shows a one-tap call button for it. | Section 5: it stays on the device and is never synced. Being outside the database also means Help can show it when the database is broken. |
| 27 | Today offers three starter actions when the day is empty (water, step outside, message someone). Each is a one-off for today. | Acceptance: a new user completes one action in under 3 minutes, without having to plan first. |
| 28 | Repeat rules are JSON in `repeat_rule`: once (a date), daily, or weekly (ISO weekdays). | Covers the need without a recurrence library. Unreadable rules are treated as never due. |
| 29 | Time of day is morning, afternoon, evening or unset, not a clock time. | Avoids a native time picker now. Phase 8 reminders can add exact times. |
| 30 | "Move" always means tomorrow. A moved log stores `moved_to` (schema version 2), and the action appears once on that day. | Simplest form of "moved". For a daily action it is the same as skipping today, which is honest. |
| 31 | Nothing unfinished is carried over. A one-off action that was neither done nor moved does not reappear, and Today never shows a backlog. | Principle: unfinished actions never pile up automatically. Possible later addition: a quiet "left open yesterday" card. |
| 32 | Today keeps one mood entry per day; choosing again corrects it. Energy and tags are not asked on Today. | Keeps the check-in to one tap. The journal (Phase 8) can log richer entries. |
| 33 | After the lowest mood, "Are you safe right now?" appears once, inline. "I need help now" opens Help, whose first section is the call buttons. "I'm safe, but struggling" offers a gentle day and breathing. | Section 4.9. No forms or lessons stand between the person and a phone number. |
| 34 | Hard-day mode is stored against a date, so it switches off by itself the next day. In it, one completed action shows "That counts. You're done for today." | Principle 3. A mode that stayed on would quietly lower every day. |
| 35 | The welcome-back card appears after 3 or more days away. It is based on one `last_open_date` setting; no history is read or changed. | Acceptance: missing 10 days gives a kind return screen and no lost history. Three days is a judgement call. |
| 36 | Goal states are in progress, resting, completed, set aside. Goals in progress or resting count toward the limit of 3 per year. | No state means failure. A resting goal keeps its place so that resuming it never makes a fourth. |
| 37 | Up to 3 milestones per goal per month. | The prompt's "1 to 3 milestones per yearly goal" is read as per month, since milestones are monthly. |
| 38 | The plan reaches 4 years: this year and the next 3. | "Support several years ahead." |
| 39 | Screens read the database through a small `useDbQuery` hook that reads again after every local write. TanStack Query is still not installed. | The prompt assigns TanStack Query to server state, and there is no server until Phase 6. |
| 40 | Feature code talks to a small `Db` interface, not to expo-sqlite directly. | Lets every repository and screen test run against a real SQLite engine in Node. |
| 41 | Reviews (daily, monthly, yearly) are not built yet. | They are listed under Phase 8, Reflection. |
| 42 | The personal safety plan (section 4.9) is not built and is not named in any phase. | *(Built in Phase 5, see item 49.)* |

## Phase 3: Knowledge

| # | Decision | Why |
|---|---|---|
| 43 | Lessons are JSON files checked when the app starts. A public build shows only lessons with `review_status: approved` and a named reviewer; test builds show drafts with a "Draft" label. | Section 4.4 needs expert review. The gate is in code, so it cannot be forgotten. |
| 44 | Every lesson names its sources with links. Each link was opened, and each paper's title, author and year was checked against Crossref. | A made-up citation would be worse than none. |

## Phase 4: Practice

| # | Decision | Why |
|---|---|---|
| 45 | Games are plain React Native views, without Reanimated or Skia. | They are simple grids and timers. Fewer native parts, less to break. |
| 46 | Memory Pairs uses nature pictures only. | The game is shown to everyone, including people who skipped faith and culture. |

## Phase 5: Break free

| # | Decision | Why |
|---|---|---|
| 47 | Choosing alcohol, benzodiazepines, opioids or other drugs always shows "speak to a doctor before stopping suddenly", and cannot be dismissed. | Stopping suddenly can be dangerous. |
| 48 | A slip is logged, never resets anything, and no run of days is counted. | Principles 2 and 3. |
| 49 | The safety plan lives here, reachable from Help. It stays on the phone and is not synced. | It closes item 42; section 5 keeps it on the device. |

## Phase 6: Accounts and sync

| # | Decision | Why |
|---|---|---|
| 50 | Sign-in is a code by email, with no password and no social sign-in. | Least data, and no Apple sign-in rule to satisfy. |
| 51 | An account does not start a backup. Backup has its own consent and can be withdrawn, which deletes the copy. | Section 6: separate, clear consent for sensitive data. |
| 52 | Sync pulls, then pushes; the newest `updated_at` wins on the server too. Conflicting journal entries are both kept. Deleted text is blanked at once and the row removed after 30 days. | Section 5. The 30 days let other phones learn of the deletion. |
| 53 | The app says plainly that backup is not end-to-end encrypted. | Section 6. |
| 54 | Server rules are tested on PostgreSQL in memory (PGlite), not on a live Supabase project. | No Docker or Supabase project was available. |

## Phase 7: Circles

| # | Decision | Why |
|---|---|---|
| 55 | The app has no direct access to any Circles table, only to functions. Messages enter only through the `send-message` function. | A modified app still cannot skip the check. |
| 56 | Every message is read by a language model (Claude Opus 5.6) after the word list. Any failure, refusal or doubt holds the message for a person. | The word list alone missed 39 of 46 harmful messages it had not been written for. It wrongly stopped 0 of 32. |
| 57 | **The model check has never run live**: there was no API key. Its accuracy is unknown. | Test it before opening Circles (docs/SERVER_SETUP.md). |
| 58 | Only the message text goes to the model provider, which keeps it up to 30 days. The Circles rules and the privacy draft say so. | Section 4.6 asks to check retention and disclose it. |
| 59 | Nicknames are built from fixed words and a number. | A free nickname could carry a real name, a contact or an insult. |
| 60 | Circles starts paused, every circle starts closed, and nothing runs without an active moderator. The tab is hidden unless `EXPO_PUBLIC_CIRCLES=1`. | Section 9. |
| 61 | The moderator page has no libraries and stores no sign-in. | Little to attack; closing the tab signs out. |

## Phase 8: Reflection

| # | Decision | Why |
|---|---|---|
| 62 | Progress shows patterns only after 14 days with a mood, and says that they are not causes. | Small numbers mislead. |
| 63 | Reminders are local notifications, all off at first, with fixed discreet words. | Sections 4.10 and 6. No push server is involved. |
| 64 | The app lock uses the phone's own biometrics or screen lock. There is no separate PIN. | A home-made PIN is one more secret to lose. Help stays reachable from the lock screen. |

## Phase 9: More content

| # | Decision | Why |
|---|---|---|
| 65 | Six paths of five lessons are complete: 30, all drafts. | Section 4.4. |
| 66 | The first culture packs are Everyday India, Around the world, and Festivals of many traditions. None is chosen for the person. | A mix of regions, and one pack for faiths together, so that none stands first. |
| 67 | A pack that speaks about religion says so before it is chosen; a test keeps religious words out of the others. Festivals are in alphabetical order. | Section 4.7: equal respect, no ranking. |
| 68 | Stories are retold in our own words from public-domain or folk sources. Facts were checked against UNESCO, Project Gutenberg or Wikipedia, which each item links. | Each pack still needs reviewers from the traditions. |
| 69 | The culture question is now in onboarding (replaces item 23). The quiz appears only for people who chose a pack. | The packs exist now. |

## Phase 10: Release readiness

| # | Decision | Why |
|---|---|---|
| 70 | The screens were looked at in a temporary web build, in light English and dark Hindi, 320 and 360 px wide. That found and fixed a chip that ran off the edge, a misleading sign-in label and a discouraging empty Progress screen. | No phone or emulator was available. It is not a device test. |
| 71 | The language choice is also on the first screen. | A Hindi reader on an English phone should not have to read three English screens first. |
| 72 | `npm run release:check` fails until every human sign-off is recorded. The Hindi sign-off is tied to a fingerprint of the text. | A later edit asks for a new review. |
| 73 | `eas.json` has test, end-to-end and production profiles, but no development client. | Adding it changes how `npm start` works in Expo Go. Install `expo-dev-client` when needed. |
| 74 | Maestro flows are written but have never been run. | They need an emulator or phone. |
| 75 | The icon is a simple sunrise, drawn for this project. | Replaces the Expo template art. A designer may do better. |
| 76 | The tab bar stays text only (item 5). | It reads clearly in both languages at 320 px. |
| 77 | No analytics or crash reporting is included. | Section 6: off by default. With none, there is nothing to leak. |
