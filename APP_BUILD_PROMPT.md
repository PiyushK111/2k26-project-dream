# Build Prompt: "Uday" (working name, "rise")

You are a senior mobile engineer and product designer. Build the app described here, phase by phase. Work in small, verified steps. If something is ambiguous, choose the simplest option consistent with the principles in section 2 and record it in `DECISIONS.md`.

## 1. Purpose

A calm companion app for people who feel lonely, are living with low mood or anxiety, are stuck in life, or are losing their time to social media and other addictions.

It takes the user through one journey:

1. **Understand**: learn what is happening to them and why.
2. **Plan**: decide who they want to become, then break it down from year to month to day.
3. **Act**: do a few small things today.
4. **Reflect**: see progress, practise gratitude or prayer, and adjust.

**It is a self-help and habit tool. It is not therapy, diagnosis, or treatment, and must never claim to be.**

### Scope decisions

| Topic | Decision |
|---|---|
| Platform | Android first, iOS from the same code |
| Audience | Adults 18+ worldwide |
| Language | English and Hindi at launch, all text translation-ready |
| Accounts | Optional: start as a guest, sign in to back up. Required for Circles |
| Community/chat | In version 1: small moderated group chats called Circles (section 4.10). No direct messages |
| AI chatbot | Not in version 1 |
| Price | Free, no ads |

## 2. Principles (these override feature requests)

1. **Do not become another addiction.** No infinite feeds, loot boxes, guilt notifications, or leaderboards. Sessions should end naturally: "You're done for today. Go live it."
2. **No shame.** A missed day never erases progress. Show "18 of the last 30 days", not "streak lost". After a gap, say "Welcome back. Want to start with one small thing?"
3. **Small steps.** On a bad day, one two-minute action counts as a win.
4. **User's choice.** Faith, culture, and every reminder are opt-in. Never infer religion from name, language, or location.
5. **Private by default.** Journals and moods are highly sensitive.
6. **Safety first.** Help is always reachable within two taps, offline, and without an account.
7. **Honest content.** No promises to cure. Cite sources for health claims.

## 3. Technology

- **App:** React Native with Expo, TypeScript in strict mode, Expo Router
- **Backend:** Supabase (Postgres, Auth, Row Level Security, Storage, Edge Functions)
- **Offline:** `expo-sqlite` as the on-device source of truth, syncing to Supabase after sign-in
- **Server state:** TanStack Query. **Local UI state:** Zustand
- **Forms/validation:** React Hook Form and Zod
- **Animation:** Reanimated, plus React Native Skia where a game needs it
- **Reminders:** `expo-notifications`, scheduled locally
- **Secrets:** `expo-secure-store` for tokens and keys
- **i18n:** `i18next` with `expo-localization`
- **Tests:** Jest, React Native Testing Library, Maestro for end-to-end flows

Why: one codebase covers both platforms, Postgres suits the linked year/month/day data, and offline support matters because people may need this app at their worst moment with no signal.

Use current stable versions that are compatible with the chosen Expo SDK. Install native packages with `npx expo install`. Check the Node version that SDK requires before starting.

## 4. Features

### 4.1 Onboarding (short, every question skippable)

1. Welcome, and a plain statement of what the app is and is not
2. Age confirmation
3. "What brings you here?" (multi-select): loneliness, low mood, anxiety, too much phone/social media, another addiction, feeling stuck, building myself
4. "How much energy do you have right now?" (low / medium / high), which sets the initial daily load to 1, 3, or 5 actions
5. Optional: culture, faith or spiritual practice, language
6. Optional: a trusted contact, stored on the device only
7. First win: a one-minute breathing exercise, then the Today screen

### 4.2 Learn (knowledge first)

Short lessons of 2 to 4 minutes. Each has: what is happening, why it happens, one thing to try today, sources, and an "Add to my day" button.

Starting paths, five lessons each:

- **Attention and social media:** how feeds hold attention, cues and habit loops, phone-free zones, replacing rather than only removing
- **Loneliness:** loneliness versus being alone, why we withdraw, small ways to reach out, rebuilding old ties
- **Low mood:** the inactivity cycle, small actions before motivation, sleep, movement, when to seek professional help
- **Anxiety:** the body's alarm system, breathing and grounding, avoidance, worry time
- **Addiction and urges:** triggers, riding out an urge, lapse versus relapse, asking for support
- **Building yourself:** values, identity-based habits, discipline with kindness, planning

Store lessons as structured content, not hard-coded screens. Mark every health lesson `review_status: draft` until a qualified mental health professional has approved it. Production builds must show approved lessons only.

### 4.3 Plan: Vision → Year → Month → Day (the core)

- **Vision:** "Who do I want to become?" plus life areas: health, mind, relationships, work/study, money, faith/culture, creativity
- **Year:** up to 3 goals, each with a reason and a description of success. Support several years ahead.
- **Month:** 1 to 3 milestones per yearly goal
- **Day:** actions linked to a milestone, or standalone. Each has a title, optional time, duration, repeat rule, and a **tiny version** for hard days

Behaviour:

- A guided wizard goes from vision to today's first action, with editable templates
- Every daily action can show its chain: "This walk → 12 walks in January → Get healthy in 2027"
- Hard-day mode swaps every action for its tiny version
- Unfinished actions can be moved, shrunk, or let go. They never pile up automatically
- Reviews: daily (1 minute), monthly, and yearly. Each asks what worked, what was hard, and what to change
- Goals can be paused or changed without being marked as failures

### 4.4 Today (home screen)

Greeting, mood check-in, today's few actions, one suggested lesson or practice, hard-day toggle, and a permanent Help button. Nothing else.

### 4.5 Break free (addictions and distractions)

- The user picks what to reduce or quit, their reasons, triggers, and replacement activities
- Log urges (strength, trigger, what helped) and lapses, without judgement
- **"I have an urge" button:** 10-minute timer, breathing, the user's own reasons, a focus game, or call the trusted contact
- Show total days free, urges ridden out, and estimated time or money regained. A lapse does not reset the totals
- Social media: manual time logging in version 1. Android usage access and iOS Screen Time need native modules and platform approval, so treat them as later work
- For alcohol, benzodiazepines, opioids, or other drugs, show clearly: **stopping suddenly can be dangerous; speak to a doctor first**

### 4.6 Games and practices

Each lasts 1 to 5 minutes, works offline, has a clear end, and offers at most one replay prompt.

| Name | Aim | How it works |
|---|---|---|
| Number Hunt | Focus | Tap 1 to 25 in order on a shuffled grid |
| Memory Pairs | Focus | Match cards using cultural art, nature, or festivals |
| Stillness | Focus | Leave the phone untouched while a plant grows |
| Breathe | Calm | Follow a shape: 4-4-4-4 or 4-6 patterns |
| 5-4-3-2-1 | Grounding | Guided use of the senses |
| Gratitude Jar | Gratitude | Add a note to a jar, shake it to revisit an old one |
| Kindness Quest | Connection | One small real-world kindness or message to someone |
| Culture Quiz | Culture | Stories, proverbs, festivals, and traditions |

Do not claim that games treat any condition or raise intelligence.

### 4.7 Prayer, gratitude, and culture

- The user chooses their own practice: prayer, meditation, chanting, scripture, silence, or none
- A practice timer, personal prayers or intentions, and optional reminders
- **Culture packs** as data files: stories, proverbs, festivals, music, food, crafts, and language words
- Activities such as "Call an elder and ask for a story" or "Cook a family recipe"
- Treat all traditions with equal respect: no ranking, converting, or political content
- Never suggest prayer as a replacement for medical care
- Have someone from each tradition review its pack. Use only public-domain, licensed, or original content

### 4.8 Journal and progress

- Free writing or prompts, with mood and tags, and an optional app lock (biometric or PIN)
- Weekly and monthly views: mood trend, actions done, practices, urges ridden out
- Describe patterns carefully: "You often feel better on days you walk", never "Walking fixed your mood". Require at least 14 days of data

### 4.9 Help and crisis support

- Help button on every main screen: call a helpline, contact the trusted person, breathing, grounding
- Helplines are bundled for offline use and stored by country with a `last_verified` date. Starting list, **to be verified against official sources before release**:
  - India: Tele-MANAS 14416, emergency 112
  - US: call or text 988, emergency 911
  - UK and Ireland: Samaritans 116 123, emergency 999 or 112
  - Elsewhere: findahelpline.com and the local emergency number
- If the user selects the lowest mood, gently offer support: "Are you safe right now?" with **I need help now**, **I'm safe, but struggling**, and **I'm okay**
- "I need help now" goes straight to call options, with no forms or lessons in the way
- An on-device phrase check on journals may show the Help card. It must not block saving, send the text anywhere, or be presented as reliable detection
- Never state or imply that a person is monitoring the user
- A personal safety plan: warning signs, things that help, people to call, reasons to live

### 4.10 Circles (talking to each other)

Small text-only groups where people support each other. Aim: less loneliness, without a social media feed.

**How it works**

- Topic circles of up to 12 people, such as "Less scrolling", "Feeling alone", "Building myself", in English or Hindi
- Sign-in and 18+ confirmation required. Users appear under a nickname and a built-in avatar, never a real name or photo
- Users accept short community rules before their first message
- No direct messages, images, links, voice, follower counts, or public like counts. Simple supportive reactions only: "I hear you", "Me too", "Proud of you"
- A gentle daily prompt starts conversation, for example "What was one small good thing today?"
- Messages load in pages with a clear end. Notifications are off by default

**Message checks (always on the server, before anyone else sees the message)**

1. **Block:** abusive language, slurs, sexual content, threats, and harassment. Tell the sender kindly and let them edit: "This may hurt someone. Want to reword it?"
2. **Block:** phone numbers, emails, addresses, links, social media handles, and payment requests, to prevent scams and grooming
3. **Hold for a moderator:** unclear cases, drug sourcing, and encouragement of self-harm or eating disorders
4. **Support:** if someone may be talking about harming themselves, show them the Help options immediately and privately, and flag the message for priority review. Never scold them or simply reject the message

Filter requirements:

- Cover English, Hindi in Devanagari, and Hindi written in Latin letters (Hinglish)
- Catch disguises: spacing, repeated letters, symbols and numbers used as letters, look-alike characters
- Combine a maintained word list, stored in the database and editable without an app update, with a moderation model that reads context. **A word list alone is not enough:** it misses polite-sounding abuse and wrongly blocks innocent messages
- Let people describe painful experiences. "I was abused as a child" must not be treated as abusive
- If the moderation service is unavailable, hold messages rather than publishing them unchecked
- Before choosing an external moderation service, check its data retention and disclose its use in the privacy policy

**People and enforcement**

- Report and block on every message. Blocking works immediately in both directions
- Steps: reminder → 24-hour mute → 7-day suspension → permanent removal. Threats and sexual exploitation mean immediate removal. Users can appeal
- Rate limits, plus stricter limits for new accounts
- A protected moderator web page: queue sorted by urgency, limited context, actions, and an audit log
- Circles open only while trained moderators are assigned. A remote switch can pause all Circles or a single one
- State clearly that Circles is peer support, that moderators are not therapists, and that messages are not watched live
- Meet Apple and Google rules for user-generated content: filtering, reporting, blocking, timely action, and a published contact

## 5. Data model (Postgres, mirrored in SQLite)

All user tables have `id uuid`, `user_id uuid`, `created_at`, `updated_at`, and `deleted_at`.

| Table | Key fields |
|---|---|
| `profiles` | display_name, locale, timezone, country, energy_level, reasons[], onboarding_done |
| `preferences` | faith_practice, culture_packs[], reminder settings, theme, app_lock |
| `visions` | statement, life_areas[] |
| `year_goals` | vision_id, year, title, why, success_criteria, life_area, status |
| `month_milestones` | year_goal_id, month (first day), title, target_value, unit, status |
| `actions` | milestone_id (nullable), title, tiny_version, duration_min, time_of_day, repeat_rule, active |
| `action_logs` | action_id, local_date, status (done / tiny / moved / let_go), note |
| `reviews` | period_type (day / month / year), period_start, worked, hard, change |
| `mood_logs` | logged_at, local_date, mood (1–5), energy (1–5), tags[] |
| `journal_entries` | local_date, body, prompt_id, tags[] |
| `gratitude_notes` | local_date, body |
| `recovery_goals` | type, mode (reduce / quit), reasons[], triggers[], replacements[], start_date |
| `urge_logs` | recovery_goal_id, intensity (1–10), trigger, helped_by, outcome |
| `practice_sessions` | type, duration_sec, local_date |
| `game_sessions` | game, duration_sec, result jsonb |
| `lesson_progress` | lesson_id, status, completed_at |
| `lessons`, `culture_packs`, `helplines` | public read-only content with version, language, and review fields |

Circles tables (server only, not mirrored for offline use):

| Table | Key fields |
|---|---|
| `community_profiles` | nickname, avatar_key, rules_accepted_at, status (active / muted / suspended / removed), status_until |
| `circles` | topic, language, max_members, is_open |
| `circle_members` | circle_id, user_id, joined_at, left_at |
| `circle_messages` | circle_id, author_id, body, status (visible / held / removed), created_at |
| `message_reactions` | message_id, user_id, type |
| `user_blocks` | blocker_id, blocked_id |
| `reports` | message_id, reporter_id, reason, status, priority |
| `moderation_actions` | moderator_id, target_user_id, message_id, action, reason, created_at |
| `blocked_terms` | term, language, category, severity, active |

Rules:

- Row Level Security on every personal table: users can access only their own rows. Write tests proving user A cannot read or change user B's data
- Members can read only visible messages in circles they belong to, excluding people they blocked or who blocked them
- The app cannot insert into `circle_messages` directly. Messages go through an Edge Function that checks membership, status, rate limits, and content
- Only moderators can read held messages, reports, and `blocked_terms`. Reporters stay anonymous to the person reported
- Circles must never expose a member's mood, journal, faith, goals, or addiction data
- Unique constraint on `(action_id, local_date)` in `action_logs`
- Store `local_date` with each log so travel and time zones do not shift history
- Index `(user_id, local_date)` on log tables
- Generate UUIDs on the device so records can be created offline
- Sync: queue local changes, last write wins by `updated_at`, soft deletes. If a journal entry conflicts, keep both copies
- The trusted contact and safety plan stay on the device and are not synced

## 6. Privacy and security

- Collect the minimum. No advertising SDKs, and no sale or sharing of data
- Analytics off by default. Never send journal text, mood, faith, or addiction data to analytics or crash reports
- Encrypt the local database and keep its key in secure storage
- Do not claim end-to-end encryption unless it is actually implemented
- Notification text is discreet: "Time for your check-in", never a condition or addiction
- Export all data as JSON, and delete the account and all data from inside the app
- Separate, clear consent for sensitive data. Prepare for India's DPDP Act, GDPR, and store health-app policies. Get legal review before launch
- Tell users plainly that Circles messages are visible to members and reviewable by moderators, unlike their private journal
- On account deletion, remove the user's Circles messages. Keep only the minimum safety records the law allows, for a stated period
- The Supabase service-role key must never be in the app

## 7. Design

- Feeling: a quiet morning. Warm, spacious, unhurried
- Soft neutral background, one deep green accent, one warm sunrise accent, plus dark mode
- One main action per screen, with body text of at least 16 px
- Five tabs: **Today, Plan, Learn, Practice, Circles**. Journal, Break free, and Progress open from Today and the profile
- Use a typeface that renders both Latin and Devanagari well, and test every screen in Hindi for length and line height
- Hindi text is written or reviewed by a fluent speaker, in everyday Hindi. Machine translation alone is not acceptable for health and crisis content
- WCAG 2.2 AA contrast, 48 dp touch targets, screen reader labels, and support for reduced motion and large text
- Tone: a kind, steady friend. Use simple words. Avoid "failed", "lazy", "clean/dirty", and "just be positive"

## 8. Project structure

```
app/            Expo Router screens
src/features/   onboarding, today, plan, learn, recovery, practice, games, journal, circles, help
src/components/ shared UI
src/db/         SQLite schema, migrations, sync
src/lib/        supabase, notifications, i18n, dates
src/theme/      colours, type, spacing
content/        lessons, culture packs, helplines (JSON/MDX)
supabase/       migrations, policies, functions (message checks), seed, tests
moderator/      protected web page for moderators
```

## 9. Build phases

Finish and verify each phase before starting the next. At the end of each, run type-check, lint, and tests, then summarise what works and what does not.

1. **Foundation:** project, theme, navigation, local database, English and Hindi i18n, **Help screen**
2. **Core loop:** onboarding, Vision → Year → Month → Day planner, Today, mood check-in
3. **Knowledge:** lesson engine and the first two paths (attention, loneliness)
4. **Practice:** Breathe, Gratitude Jar, Number Hunt, prayer/practice timer
5. **Break free:** recovery goals, urge button, logs
6. **Accounts and sync:** Supabase, security policies, sync, export, delete
7. **Circles:** message checks, reporting, blocking, and the moderator page first, then the chat screens
8. **Reflection:** journal, reviews, progress views, reminders
9. **More content:** remaining lessons, games, and the first culture packs
10. **Release readiness:** accessibility, performance, security check, expert content review, Hindi review, store listing

Phases 1 to 4 form an early build to test with a small group. Hide the Circles tab until Phase 7 is complete and moderators are in place.

## 10. Acceptance criteria

- A new user goes from opening the app to completing one action in under 3 minutes
- A user can create a vision, a year goal, a month milestone, and a daily action, and see how they connect
- Everything except sign-in, sync, and Circles works in airplane mode
- Every screen, lesson, and notification is available in English and Hindi
- A test set of English, Hindi, and Hinglish messages covers abuse, sexual content, disguised words, contact details, and innocent messages that must pass. Report missed and wrongly blocked messages separately
- No Circles message reaches another member without passing the server check, even if the app is modified
- A message suggesting self-harm shows Help options to its author immediately
- Help opens within two taps from any main screen, offline and signed out
- Missing 10 days produces a kind return screen and no lost history
- Skipping faith and culture leaves no religious content anywhere
- Cross-user data access tests pass
- Deleting an account removes all its server data
- Date logic is tested for month ends, leap years, time zones, and repeating actions

## 11. Not in version 1

Public feed, direct messages, image or voice sharing, AI therapist, diagnosis or clinical scoring, therapist marketplace, automatic app blocking, wearables, payments.

## 12. Start here

1. Reply with a brief summary of your understanding and any blocking questions.
2. List the files you will create in Phase 1.
3. Build Phase 1 only, verify it, and show how to run it.
4. Wait for approval before Phase 2.
