# Release checklist

`npm run release:check` lists what is still open and fails until everything is signed off.
Sign-offs go in `content/reviews.json`, and in the `review_status` / `reviewed_by` /
`last_verified` fields of the content files.

## People

- [ ] A mental health professional approves each lesson (`content/lessons/`). In a public build, unapproved lessons are hidden.
- [ ] Review the five guided activities, lesson shortcuts and feedback wording in both languages, including the no-goal urge flow.
- [ ] Someone from the traditions described approves each culture pack (`content/culture/`). The festivals pack needs several people.
- [ ] A fluent Hindi speaker reviews all Hindi text, starting with Help, Break free and the safety plan.
- [ ] Each helpline is checked against its official source and called once.
- [ ] A lawyer reviews the privacy policy, the age gate, consent and moderation (DPDP Act, GDPR, store rules).
- [ ] Name and app id decided (`app.json`, `.maestro/*.yml`).

## On a real phone (nobody has done this yet)

- [ ] Onboarding to one finished action in under 3 minutes.
- [ ] Try quick onboarding, a low-energy day, a skipped feedback question and resuming the journey after reopening the app.
- [ ] Lock the phone during a quiet timer. Cancel message sharing and confirm no message was sent. Confirm drafts and thought notes aren't in the data export.
- [ ] Airplane mode: everything except sign-in, backup and Circles.
- [ ] Help within two taps from each tab; numbers open the dialler.
- [ ] TalkBack and VoiceOver through onboarding, Today, Help, Break free.
- [ ] Largest text size, in Hindi, on a small phone.
- [ ] Reduce motion on: the breathing circle stays still.
- [ ] Reminders arrive with the discreet text; app lock with fingerprint and after failure.
- [ ] Release build: `PRAGMA cipher_version` returns a value, and the database file does not open without its key.
- [ ] Smooth on an inexpensive Android phone; opening takes under 3 seconds.
- [ ] Export, then delete everything.
- [ ] `maestro test .maestro/first-run.yml`, then the other two.

## Builds

`npx eas-cli@latest build --profile preview` gives an installable test build that shows drafts.
`--profile production` is for the stores and shows only approved content.
