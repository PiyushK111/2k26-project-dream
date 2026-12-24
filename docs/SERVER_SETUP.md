# Server setup

The app works without a server. This is needed only for backup and Circles. None of it has
been run on a live Supabase project yet; the SQL was tested on PostgreSQL in memory (PGlite).

1. **Project.** Create a Supabase project in a region that suits your users. With the
   Supabase CLI: `supabase link`, then `supabase db push` (runs `supabase/migrations`).
2. **Seeds.** Run `supabase/seed/blocked_terms.sql` and `supabase/seed/circles.sql` in the
   SQL editor. After editing `terms.json`, run `node scripts/make-terms-seed.mjs` first.
3. **Email.** Sign-in uses a code. In Authentication → Email templates, the "Magic link" and
   "Confirm signup" templates must contain `{{ .Token }}`. Set up your own SMTP sender.
4. **Message check.**
   `supabase functions deploy send-message`, then
   `supabase secrets set ANTHROPIC_API_KEY=...` (optional: `MODERATION_MODEL`, default
   `claude-opus-5-6`). This model needs 30-day data retention switched on for the Anthropic
   organisation; without it every request is refused and every message is held.
   Never put this key or the service-role key in the app or in `moderator/config.js`.
5. **Daily clean-up.** Turn on the `pg_cron` extension, then:
   ```sql
   select cron.schedule('purge-deleted', '10 2 * * *', 'select private.purge_deleted()');
   select cron.schedule('purge-circles', '20 2 * * *', 'select private.purge_circles()');
   ```
   The retention periods in the privacy policy are only true if these run.
6. **Moderators.** The person signs in once in the app. Then add them by hand:
   ```sql
   insert into public.moderators (user_id, trained_at)
   select id, date '2027-01-31' from auth.users where email = '...'; -- the day their training ended
   ```
   Host the `moderator/` folder on an address of its own, behind your organisation's access
   control. Put the project address and the public ("anon") key in `config.js`.
7. **App.** Set these for the build (`eas env:create`):

   | Name | Value |
   |---|---|
   | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | from the project's API settings |
   | `EXPO_PUBLIC_PRIVACY_URL` | the published privacy policy |
   | `EXPO_PUBLIC_CIRCLES` | `1` only when moderators are ready |

Circles starts paused and every circle starts closed. A moderator opens them.

**Before opening Circles, test the live check:** send the messages from
`supabase/tests/moderation-holdout.json` through a test circle and count, separately, what
was missed and what was wrongly stopped. So far only the word list has been measured.
