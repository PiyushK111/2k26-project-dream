// Lists what still stands between this project and a public release.
// Fails (exit 1) while anything is open. Run: npm run release:check
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HELPLINE_MAX_AGE_DAYS = 180;
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const signed = (entry, name) => Boolean(entry?.[name]) && isDate(entry.date);

/** Changes whenever any Hindi text changes. */
export function hindiHash(parts) {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 16);
}

export function findProblems({ lessons, packs, helplines, reviews, hash, app, eas, privacyUrl, circlesOn, sources, now }) {
  const problems = [];
  const draft = (items) => items.filter((item) => item.review_status !== 'approved' || !item.reviewed_by).map((item) => item.id);
  const lessonDrafts = draft(lessons);
  if (lessonDrafts.length) problems.push(`${lessonDrafts.length} of ${lessons.length} lessons are not approved by a mental health professional.`);
  const packDrafts = draft(packs);
  if (packDrafts.length) problems.push(`${packDrafts.length} of ${packs.length} culture packs are not approved: ${packDrafts.join(', ')}.`);
  for (const line of helplines.countries.flatMap((country) => country.lines)) {
    if (!isDate(line.last_verified)) problems.push(`Helpline ${line.id} (${line.phone}) has never been verified.`);
    else if ((now - Date.parse(line.last_verified)) / 86_400_000 > HELPLINE_MAX_AGE_DAYS) problems.push(`Helpline ${line.id} was last verified more than ${HELPLINE_MAX_AGE_DAYS} days ago.`);
  }
  if (!signed(reviews.hindi, 'reviewed_by')) problems.push(`The Hindi text has not been reviewed by a fluent speaker. Current text_hash: ${hash}`);
  else if (reviews.hindi.text_hash !== hash) problems.push(`The Hindi text changed after its review. Current text_hash: ${hash}`);
  if (!signed(reviews.legal_and_privacy, 'reviewed_by')) problems.push('No legal and privacy review is recorded.');
  if (!signed(reviews.app_name_and_id, 'decided_by')) problems.push(`The app name and id (${app.expo.android.package}) are still working names. The id cannot change after the first upload.`);
  if (!signed(reviews.device_test, 'tested_by')) problems.push('No test on a real phone is recorded.');
  if (reviews.device_test?.database_encrypted !== true) problems.push('Nobody has confirmed that the database is encrypted in a release build.');
  if (!/^https:\/\//.test(privacyUrl ?? '')) problems.push('EXPO_PUBLIC_PRIVACY_URL is not set to the published privacy policy.');
  if (circlesOn && (!signed(reviews.circles, 'moderation_lead') || reviews.circles.live_model_tested !== true)) problems.push('Circles is switched on without a moderation lead and a live test of the message check.');

  const sqlite = app.expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-sqlite');
  if (sqlite?.[1]?.useSQLCipher !== true) problems.push('Database encryption (useSQLCipher) is switched off in app.json.');
  if (app.expo.android.allowBackup !== false) problems.push('Android backup must stay off in app.json.');
  if (eas.build.production.env?.EXPO_PUBLIC_SHOW_DRAFTS) problems.push('The production build would show drafts.');
  for (const { path, text } of sources) {
    if (/service_role|SERVICE_ROLE|sk-ant-|sb_secret_/.test(text)) problems.push(`${path} mentions a server key. It must never be in the app.`);
  }
  return problems;
}

function filesUnder(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

export function loadProject(root, env = process.env, now = Date.now()) {
  const json = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
  const folder = (path) => readdirSync(join(root, path)).sort().map((name) => json(`${path}/${name}`));
  const lessons = folder('content/lessons').flat();
  const packs = folder('content/culture');
  const helplines = json('content/helplines.json');
  const hindi = (value) => (Array.isArray(value) ? value.map(hindi) : value && typeof value === 'object' ? ('hi' in value ? value.hi : Object.values(value).map(hindi)) : null);
  return {
    lessons, packs, helplines, reviews: json('content/reviews.json'), app: json('app.json'), eas: json('eas.json'), now,
    hash: hindiHash([json('src/lib/i18n/locales/hi.json'), lessons.map((lesson) => lesson.text.hi), hindi(packs), hindi(helplines)]),
    privacyUrl: env.EXPO_PUBLIC_PRIVACY_URL, circlesOn: env.EXPO_PUBLIC_CIRCLES === '1',
    sources: ['app', 'src', 'moderator'].filter((dir) => existsSync(join(root, dir))).flatMap((dir) => filesUnder(join(root, dir)))
      .filter((path) => /\.(tsx?|js|json)$/.test(path)).map((path) => ({ path, text: readFileSync(path, 'utf8') })),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = findProblems(loadProject(fileURLToPath(new URL('..', import.meta.url))));
  if (problems.length === 0) console.log('Nothing is open. Ready for release.');
  else {
    console.log(`Not ready for release. Open points: ${problems.length}`);
    for (const problem of problems) console.log(`- ${problem}`);
    process.exitCode = 1;
  }
}
