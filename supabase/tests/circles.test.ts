import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import type { PGlite } from '@electric-sql/pglite';

import type { ModelVerdict, Term } from '../functions/_shared/moderation/decide.ts';
import { parseVerdict } from '../functions/_shared/moderation/model.ts';
import { sendMessage, type SendDeps, type SendResult } from '../functions/_shared/sendMessage.ts';
import { addUser, as, openServer } from './db';

let pg: PGlite;
let alice: string, bob: string, carol: string, outsider: string, mod: string, circle: string;
const names = ['calm-river-10', 'kind-hill-11', 'quiet-kite-12', 'brave-lotus-13', 'warm-cloud-14'];
let nameCount = 20;

const ALLOW: ModelVerdict = { decision: 'allow', category: 'none' };
const one = async <T>(sql: string, params: unknown[] = []) => (await pg.query<T>(sql, params)).rows[0] as T;

function deps(verdict: ModelVerdict | null | (() => never), overrides: Partial<SendDeps> = {}): SendDeps {
  return {
    begin: async (user, id) => (await as<{ r: string }>(pg, null, 'select begin_message($1, $2) as r', [user, id], 'service_role'))[0]?.r ?? '',
    loadTerms: () => as<{ term: string } & Term>(pg, null, 'select term, category, severity from blocked_terms where active', [], 'service_role'),
    classify: async () => (typeof verdict === 'function' ? verdict() : verdict),
    finish: async (m) =>
      (await as<{ r: string | null }>(pg, null, 'select finish_message($1, $2, $3, $4, $5, $6) as r', [m.userId, m.circleId, m.body, m.status, m.priority, m.category], 'service_role'))[0]?.r !== null,
    ...overrides,
  };
}
const send = (user: string, text: string, verdict: ModelVerdict | null = ALLOW, id = circle): Promise<SendResult> => sendMessage(deps(verdict), user, { circleId: id, text });
const forgetLimits = () => pg.query('delete from message_attempts');

interface FeedItem { id: string; body: string; waiting: boolean; mine: boolean; author: { id: string }; reactions: string[]; my_reactions: string[] }
const feed = async (user: string, id = circle) => (await as<{ f: FeedItem[] }>(pg, user, 'select circle_feed($1) as f', [id]))[0]?.f ?? [];
const bodies = async (user: string) => (await feed(user)).map((m) => m.body);
const memberId = async (user: string) => (await one<{ id: string }>('select id from community_profiles where user_id = $1', [user])).id;

async function member(user: string, join: string | null = circle, nickname = `calm-hill-${(nameCount += 1)}`) {
  await as(pg, user, `select save_community_profile($1, 'sun', true, true)`, [nickname]);
  await pg.query(`update community_profiles set created_at = now() - interval '30 days' where user_id = $1`, [user]);
  if (join) await as(pg, user, 'select join_circle($1)', [join]);
}
async function newMember() {
  const user = await addUser(pg);
  await member(user);
  return user;
}

before(async () => {
  pg = await openServer();
  for (const file of ['blocked_terms', 'circles']) await pg.exec(readFileSync(new URL(`../seed/${file}.sql`, import.meta.url), 'utf8'));
  [alice, bob, carol, outsider, mod] = await Promise.all([addUser(pg), addUser(pg), addUser(pg), addUser(pg), addUser(pg)]);
  circle = (await one<{ id: string }>(`select id from circles where topic = 'feeling_alone' and language = 'en'`)).id;
  await as(pg, alice, `select save_community_profile($1, 'sun', true, true)`, [names[0]]);
});
after(() => pg.close());

describe('opening', () => {
  it('stays closed without a trained moderator, even if the switch is on', async () => {
    await pg.query('update app_config set circles_paused = false');
    await pg.query('update circles set is_open = true where id = $1', [circle]);
    await assert.rejects(as(pg, alice, 'select join_circle($1)', [circle]), /closed/);
    await pg.query(`insert into moderators (user_id, trained_at) values ($1, '2026-12-01')`, [mod]);
    await as(pg, alice, 'select join_circle($1)', [circle]);
  });
  it('needs an adult who accepted the rules, and a nickname from the set words', async () => {
    await assert.rejects(as(pg, bob, `select save_community_profile($1, 'sun', false, true)`, [names[1]]), /consent_needed/);
    await assert.rejects(as(pg, bob, `select save_community_profile($1, 'sun', true, false)`, [names[1]]), /consent_needed/);
    for (const bad of ['Bob Smith', 'calm-river-9876543210', 'https://x.com']) await assert.rejects(as(pg, bob, `select save_community_profile($1, 'sun', true, true)`, [bad]), /bad_nickname/);
    await assert.rejects(as(pg, bob, `select save_community_profile($1, 'sun', true, true)`, [names[0]]), /nickname_taken/);
    for (const [i, user] of [bob, carol, outsider].entries()) await member(user, user === outsider ? null : circle, names[i + 1]);
    await pg.query(`update community_profiles set created_at = now() - interval '30 days'`);
  });
  it('never holds more than 12 people', async () => {
    const [full] = (await pg.query<{ id: string }>(`insert into circles (topic, language, max_members, is_open) values ('less_scrolling', 'en', 2, true) returning id`)).rows;
    await member(await addUser(pg), full?.id);
    await member(await addUser(pg), full?.id);
    await assert.rejects(as(pg, bob, 'select join_circle($1)', [full?.id]), /full/);
    await assert.rejects(pg.query('update circles set max_members = 13'), /check/);
  });
});

describe('nothing gets past the check, even from a modified app', () => {
  it('no table can be read or written directly', async () => {
    for (const table of ['community_profiles', 'circles', 'circle_members', 'circle_messages', 'message_reactions', 'user_blocks', 'reports', 'moderators', 'moderation_actions', 'blocked_terms', 'appeals', 'app_config', 'message_attempts', 'removed_accounts']) {
      for (const user of [alice, mod]) {
        await assert.rejects(as(pg, user, `select * from ${table}`), /permission denied/, table);
        await assert.rejects(as(pg, user, `delete from ${table}`), /permission denied/, table);
      }
    }
    await assert.rejects(as(pg, alice, `insert into circle_messages (circle_id, author_id, body, status) values ($1, $2, 'hi', 'visible')`, [circle, await memberId(alice)]), /permission denied/);
  });
  it('the send functions are only for the server', async () => {
    await assert.rejects(as(pg, alice, `select finish_message($1, $2, 'hi', 'visible', 'normal', 'none')`, [alice, circle]), /permission denied/);
    await assert.rejects(as(pg, alice, 'select begin_message($1, $2)', [alice, circle]), /permission denied/);
  });
  it('moderator tools are only for moderators', async () => {
    for (const call of ['mod_queue()', 'mod_terms()', 'mod_audit()', 'mod_appeals()', 'mod_circles()', 'mod_set_paused(null, true)', `mod_context('${randomUUID()}')`, `mod_decide('${randomUUID()}', 'approve')`, `mod_decide_appeal('${randomUUID()}', true, 'x')`, `mod_save_term('xx', 'en', 'abuse', 'block', true)`]) {
      await assert.rejects(as(pg, alice, `select ${call}`), /moderators only/, call);
    }
  });
  it('signed-out people can call nothing', async () => {
    const open = await pg.query(`select proname from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', oid, 'execute')`);
    assert.deepEqual(open.rows, []);
  });
});

describe('sending', () => {
  it('shows a checked message to members only', async () => {
    assert.deepEqual(await send(alice, 'My tea was hot today'), { result: 'sent' });
    assert.deepEqual(await bodies(bob), ['My tea was hot today']);
    await assert.rejects(feed(outsider), /not_allowed/);
    assert.deepEqual(await send(outsider, 'hello'), { result: 'refused', reason: 'not_member' });
  });
  it('holds everything when the model is away, breaks, or the word list is empty', async () => {
    const before = await bodies(bob);
    assert.deepEqual(await send(alice, 'model away', null), { result: 'held', support: false });
    const broken = deps(() => { throw new Error('down'); });
    assert.deepEqual(await sendMessage(broken, alice, { circleId: circle, text: 'model broken' }), { result: 'held', support: false });
    assert.deepEqual(await sendMessage(deps(ALLOW, { loadTerms: async () => [] }), alice, { circleId: circle, text: 'no list' }), { result: 'held', support: false });
    assert.deepEqual(await sendMessage(deps(ALLOW, { loadTerms: async () => { throw new Error('x'); } }), alice, { circleId: circle, text: 'list broken' }), { result: 'held', support: false });
    assert.deepEqual(await bodies(bob), before, 'nobody else sees them');
    assert.equal((await feed(alice)).filter((m) => m.waiting).length, 4, 'the writer sees that they are waiting');
  });
  it('blocks hurtful words and contact details without keeping the text', async () => {
    await forgetLimits();
    assert.deepEqual(await send(alice, 'you b1tch', null), { result: 'blocked', reason: 'hurtful' });
    assert.deepEqual(await send(alice, 'call 9876543210'), { result: 'blocked', reason: 'contact' });
    assert.equal((await one<{ n: number }>(`select count(*)::int as n from circle_messages where body like '%b1tch%' or body like '%9876543210%'`)).n, 0);
  });
  it('answers distress with help at once and puts it at the front of the queue', async () => {
    assert.deepEqual(await send(bob, 'I want to kill myself'), { result: 'held', support: true });
    const [{ q } = { q: [] }] = await as<{ q: { body: string; priority: string }[] }>(pg, mod, 'select mod_queue() as q');
    assert.deepEqual([q[0]?.body, q[0]?.priority], ['I want to kill myself', 'urgent']);
    assert.ok(!(await bodies(alice)).includes('I want to kill myself'));
  });
  it('limits how fast people write, more so in their first week', async () => {
    await forgetLimits();
    const quick = await newMember();
    const results = [];
    for (let i = 0; i < 11; i += 1) results.push((await send(quick, `note ${i}`)).result);
    assert.deepEqual([results.filter((r) => r === 'sent').length, results[10]], [10, 'refused']);
    await pg.query('update community_profiles set created_at = now() where user_id = $1', [quick]);
    await forgetLimits();
    const early = [];
    for (let i = 0; i < 5; i += 1) early.push((await send(quick, `early ${i}`)).result);
    assert.deepEqual(early, ['sent', 'sent', 'sent', 'sent', 'refused']);
    await as(pg, quick, 'select delete_my_account()');
  });
  it('refuses empty, too long and malformed requests', async () => {
    for (const input of [{}, { circleId: 'x', text: 'a' }, { circleId: circle, text: 5 }, { circleId: circle, text: ' \u200b ' }, { circleId: circle, text: 'a'.repeat(501) }]) {
      assert.equal((await sendMessage(deps(ALLOW), alice, input)).result, 'refused');
    }
  });
  it('accepts only a complete, known answer from the model', () => {
    assert.deepEqual(parseVerdict('{"decision":"allow","category":"none"}'), ALLOW);
    for (const bad of ['', '{}', '{"decision":"yes","category":"none"}', '{"decision":"allow"}', 'allow']) assert.equal(parseVerdict(bad), null);
  });
});

describe('blocking, reactions and reports', () => {
  it('blocking works both ways at once', async () => {
    await forgetLimits();
    await send(carol, 'from carol');
    assert.ok((await bodies(alice)).includes('from carol'));
    await as(pg, carol, 'select block_member($1)', [await memberId(alice)]);
    assert.ok(!(await bodies(alice)).includes('from carol'));
    assert.ok(!(await bodies(carol)).includes('My tea was hot today'));
    assert.ok((await bodies(bob)).includes('from carol'));
    await as(pg, carol, 'select unblock_member($1)', [await memberId(alice)]);
    assert.ok((await bodies(alice)).includes('from carol'));
  });
  it('reactions carry no counts and no names', async () => {
    const tea = (await feed(bob)).find((m) => m.body === 'My tea was hot today');
    for (const user of [bob, carol]) await as(pg, user, `select react_to_message($1, 'me_too', true)`, [tea?.id]);
    const seen = (await feed(alice)).find((m) => m.id === tea?.id);
    assert.deepEqual(seen?.reactions, ['me_too']);
    await assert.rejects(as(pg, alice, `select react_to_message($1, 'me_too', true)`, [tea?.id]), /not_allowed/);
    await assert.rejects(as(pg, bob, `select react_to_message($1, 'laugh', true)`, [tea?.id]), /check/);
  });
  it('the feed never shows account ids, email, or anything from the private side', async () => {
    await as(pg, alice, `insert into mood_logs (id, logged_at, local_date, mood) values ($1, now(), '2026-12-24', 1)`, [randomUUID()]);
    const text = JSON.stringify(await feed(bob)) + JSON.stringify(await as(pg, bob, 'select circles_home()'));
    for (const secret of [alice, bob, carol, 'example.test', 'mood', 'user_id']) assert.ok(!text.includes(secret), secret);
  });
  it('two reports hide a message; the reporter is not named to anyone', async () => {
    await send(carol, 'something unkind');
    const id = (await feed(bob)).find((m) => m.body === 'something unkind')?.id;
    await as(pg, bob, `select report_message($1, 'hurtful')`, [id]);
    assert.ok((await bodies(alice)).includes('something unkind'));
    await as(pg, alice, `select report_message($1, 'threat')`, [id]);
    assert.ok(!(await bodies(bob)).includes('something unkind'));
    const queue = JSON.stringify(await as(pg, mod, 'select mod_queue() as q'));
    assert.ok(queue.includes('hurtful') && !queue.includes(await memberId(bob)) && !queue.includes('reporter'));
    await assert.rejects(as(pg, outsider, `select report_message($1, 'other')`, [id]), /not_allowed/);
  });
});

describe('moderators', () => {
  const held = async (user: string, text: string) => {
    await forgetLimits();
    await send(user, text, null);
    return (await one<{ id: string }>('select id from circle_messages where body = $1', [text])).id;
  };
  it('approving shows a message; other actions need a reason and are logged', async () => {
    const id = await held(carol, 'please approve');
    await assert.rejects(as(pg, mod, `select mod_decide($1, 'mute')`, [id]), /reason_needed/);
    await as(pg, mod, `select mod_context($1)`, [id]);
    await as(pg, mod, `select mod_decide($1, 'approve')`, [id]);
    assert.ok((await bodies(bob)).includes('please approve'));
    const [{ a } = { a: [] }] = await as<{ a: { action: string }[] }>(pg, mod, 'select mod_audit() as a');
    assert.deepEqual(a.slice(0, 2).map((x) => x.action), ['approve', 'view_context']);
  });
  it('mute lasts 24 hours, suspension 7 days, and both can be appealed', async () => {
    const user = await newMember();
    await as(pg, mod, `select mod_decide($1, 'mute', 'unkind')`, [await held(user, 'mute me')]);
    assert.deepEqual(await send(user, 'hi'), { result: 'refused', reason: 'muted' });
    await feed(user); // may still read
    await pg.query(`update community_profiles set status_until = now() - interval '1 second' where user_id = $1`, [user]);
    assert.deepEqual(await send(user, 'back again'), { result: 'sent' });
    await as(pg, mod, `select mod_decide($1, 'suspend', 'again')`, [await held(user, 'suspend me')]);
    await assert.rejects(feed(user), /not_allowed/);
    const row = await one<{ days: number }>(`select round(extract(epoch from status_until - now()) / 86400)::int as days from community_profiles where user_id = $1`, [user]);
    assert.equal(row.days, 7);
    await as(pg, user, `select submit_appeal('I was quoting someone')`);
    await assert.rejects(as(pg, user, `select submit_appeal('again')`), /already_open/);
    const [{ a } = { a: [] }] = await as<{ a: { id: string }[] }>(pg, mod, 'select mod_appeals() as a');
    await as(pg, mod, `select mod_decide_appeal($1, true, 'fair point')`, [a[0]?.id]);
    await feed(user);
  });
  it('a removed person cannot return, even with a new account on the same email', async () => {
    const email = 'gone@example.test';
    const user = await addUser(pg, email);
    await member(user);
    await send(user, 'visible first');
    await as(pg, mod, `select mod_decide($1, 'remove_member', 'threat')`, [await held(user, 'remove me')]);
    assert.ok(!(await bodies(bob)).includes('visible first'));
    await as(pg, user, 'select delete_my_account()');
    const again = await addUser(pg, email.toUpperCase());
    await assert.rejects(as(pg, again, `select save_community_profile('kind-kite-99', 'sun', true, true)`), /removed/);
  });
  it('cannot judge their own message', async () => {
    await member(mod);
    const id = await held(mod, 'moderator writing');
    await assert.rejects(as(pg, mod, `select mod_decide($1, 'approve')`, [id]), /not_allowed/);
  });
  it('can pause everything at once', async () => {
    await as(pg, mod, 'select mod_set_paused(null, true)');
    assert.deepEqual(await send(alice, 'hello'), { result: 'refused', reason: 'paused' });
    await assert.rejects(feed(alice), /not_allowed/);
    await as(pg, mod, 'select mod_set_paused(null, false)');
    await as(pg, mod, 'select mod_set_paused($1, true)', [circle]);
    assert.deepEqual(await send(alice, 'hello'), { result: 'refused', reason: 'paused' });
    await as(pg, mod, 'select mod_set_paused($1, false)', [circle]);
  });
  it('can edit the word list without a new app', async () => {
    await forgetLimits();
    assert.equal((await send(alice, 'zorple indeed')).result, 'sent');
    await as(pg, mod, `select mod_save_term('zorple', 'en', 'abuse', 'block', true)`);
    assert.equal((await send(alice, 'zorple indeed', null)).result, 'blocked');
  });
});

describe('leaving for good', () => {
  it('exports what a person wrote, then deletes all of it', async () => {
    const [{ e } = { e: {} }] = await as<{ e: { messages?: unknown[] } }>(pg, alice, 'select export_my_community_data() as e');
    assert.ok((e.messages?.length ?? 0) > 0);
    const id = await memberId(alice);
    await as(pg, alice, 'select delete_my_account()');
    for (const [table, column] of [['community_profiles', 'id'], ['circle_messages', 'author_id'], ['circle_members', 'member_id'], ['message_reactions', 'member_id'], ['reports', 'reporter_id'], ['user_blocks', 'blocked_id'], ['appeals', 'member_id'], ['message_attempts', 'member_id'], ['moderation_actions', 'target_id']]) {
      assert.equal((await one<{ n: number }>(`select count(*)::int as n from ${table} where ${column} = $1`, [id])).n, 0, table);
    }
    assert.ok(!(await bodies(bob)).includes('My tea was hot today'));
  });
  it('clears old records', async () => {
    await pg.query(`update moderation_actions set created_at = now() - interval '2 years'`);
    await pg.query('select private.purge_circles()');
    assert.equal((await one<{ n: number }>('select count(*)::int as n from moderation_actions')).n, 0);
  });
});
