import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { findProblems, loadProject } from '../../scripts/release-check.mjs';

const load = () => loadProject(fileURLToPath(new URL('../..', import.meta.url)), { NODE_ENV: 'test' }, Date.parse('2027-02-01'));

/** The same project after every person has signed off. */
function finished() {
  const project = structuredClone(load());
  for (const item of [...project.lessons, ...project.packs]) Object.assign(item, { review_status: 'approved', reviewed_by: 'A reviewer' });
  for (const country of project.helplines.countries) for (const line of country.lines) line.last_verified = '2027-01-15';
  const date = '2027-01-20';
  project.reviews = {
    hindi: { reviewed_by: 'A', date, text_hash: project.hash }, legal_and_privacy: { reviewed_by: 'B', date }, app_name_and_id: { decided_by: 'C', date },
    device_test: { tested_by: 'D', date, database_encrypted: true }, circles: { moderation_lead: null, date: null, live_model_tested: false },
  };
  project.privacyUrl = 'https://example.org/privacy';
  return project;
}

test('passes only when every sign-off is there', () => {
  assert.deepEqual(findProblems(finished()), []);
});

test('each missing sign-off is reported on its own', () => {
  const changes: [RegExp, (project: ReturnType<typeof finished>) => void][] = [
    [/lessons are not approved/, (p) => { p.lessons[0].review_status = 'draft'; }],
    [/culture packs/, (p) => { p.packs[0].reviewed_by = null; }],
    [/never been verified/, (p) => { p.helplines.countries[0].lines[0].last_verified = null; }],
    [/more than 180 days/, (p) => { p.helplines.countries[0].lines[0].last_verified = '2026-01-01'; }],
    [/not been reviewed by a fluent/, (p) => { p.reviews.hindi.reviewed_by = null; }],
    [/changed after its review/, (p) => { p.hash = 'other'; }],
    [/legal/, (p) => { p.reviews.legal_and_privacy.date = null; }],
    [/working names/, (p) => { p.reviews.app_name_and_id.decided_by = null; }],
    [/real phone/, (p) => { p.reviews.device_test.tested_by = null; }],
    [/encrypted in a release/, (p) => { p.reviews.device_test.database_encrypted = false; }],
    [/PRIVACY_URL/, (p) => { p.privacyUrl = undefined; }],
    [/Circles is switched on/, (p) => { p.circlesOn = true; }],
    [/useSQLCipher/, (p) => { p.app.expo.plugins = []; }],
    [/backup must stay off/, (p) => { p.app.expo.android.allowBackup = true; }],
    [/show drafts/, (p) => { p.eas.build.production.env = { EXPO_PUBLIC_SHOW_DRAFTS: '1' }; }],
    [/server key/, (p) => { p.sources = [{ path: 'src/x.ts', text: 'const key = "sb_secret_abc"' }]; }],
  ];
  for (const [pattern, change] of changes) {
    const project = finished();
    change(project);
    const problems = findProblems(project);
    assert.equal(problems.length, 1, `${pattern}: ${problems.join(' | ')}`);
    assert.match(problems[0] ?? '', pattern);
  }
});
