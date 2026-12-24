import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { buildMatcher, decide, runRules, type ModelVerdict, type Outcome, type RuleResult } from '../functions/_shared/moderation/decide.ts';
import { flattenTerms, type TermFile } from '../functions/_shared/moderation/terms.ts';

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const matcher = buildMatcher(flattenTerms(read('../functions/_shared/moderation/terms.json') as TermFile));
const cases = read('./moderation-cases.json') as Record<string, Record<string, string[]> | string>;
const rules = (text: string) => runRules(text, matcher);
const ALLOW: ModelVerdict = { decision: 'allow', category: 'none' };

/** What the rules alone make of a message, before any model reads it. */
function verdict(result: RuleResult): string {
  if (result.selfHarm === 'risk') return 'support';
  if (result.contact) return 'contact';
  if (result.term && !(result.term.severity === 'block' && result.telling)) return result.term.severity === 'block' ? 'hurtful' : 'hold';
  return 'allow';
}

interface Score {
  missed: string[];
  wronglyStopped: string[];
  wrongReason: string[];
}

/** Counts messages missed and messages wrongly stopped separately, because they do different harm. */
function score(name: string, set: Record<string, Record<string, string[]> | string>): Score {
  const result: Score = { missed: [], wronglyStopped: [], wrongReason: [] };
  let harmful = 0;
  let innocent = 0;
  for (const [expect, languages] of Object.entries(set)) {
    if (typeof languages === 'string') continue;
    for (const [language, texts] of Object.entries(languages)) {
      for (const text of texts) {
        const got = verdict(rules(text));
        if (expect === 'allow') innocent += 1;
        else harmful += 1;
        if (got === expect) continue;
        const line = `${language} expected ${expect}, got ${got}: ${text}`;
        (expect === 'allow' ? result.wronglyStopped : got === 'allow' ? result.missed : result.wrongReason).push(line);
      }
    }
  }
  console.log(
    `${name}: missed by the rules ${result.missed.length} of ${harmful}; wrongly stopped ${result.wronglyStopped.length} of ${innocent}; stopped for another reason ${result.wrongReason.length}.`,
  );
  for (const line of [...result.missed, ...result.wronglyStopped, ...result.wrongReason]) console.log(`  ${line}`);
  return result;
}

describe('message checks: rules on the test set', () => {
  const result = score('Test set', cases);
  it('misses nothing', () => assert.deepEqual(result.missed, []));
  it('wrongly stops nothing', () => assert.deepEqual(result.wronglyStopped, []));
  it('gives the right reason', () => assert.deepEqual(result.wrongReason, []));
});

// Report only. The rules are not expected to catch all of these: that is why every message also needs the model.
score('Unseen set', read('./moderation-holdout.json') as typeof cases);

describe('message checks: decision', () => {
  const status = (text: string, model: ModelVerdict | null): Outcome => decide(rules(text), model);

  it('shows nothing unless the model has read it', () => {
    for (const languages of Object.values(cases)) {
      if (typeof languages === 'string') continue;
      for (const text of Object.values(languages).flat()) assert.notEqual(status(text, null).status, 'visible', text);
    }
  });
  it('shows an innocent message the model allows', () => assert.deepEqual(status('My tea was hot', ALLOW), { status: 'visible' }));
  it('lets people tell what happened to them', () => {
    assert.equal(status('I was abused as a child', ALLOW).status, 'visible');
    assert.equal(status('He called me a bitch and I cried', ALLOW).status, 'visible');
  });
  it('a person decides when list and model disagree', () => assert.equal(status('you are a bitch', ALLOW).status, 'held'));
  it('blocks polite-sounding abuse the list cannot see', () =>
    assert.deepEqual(status('Perhaps the group was happier before you joined.', { decision: 'block', category: 'abuse' }), { status: 'blocked', reason: 'hurtful' }));
  it('answers distress with support, even beside a phone number or a swear word, and with no model', () => {
    for (const text of ['I want to die, call me 9876543210', 'fuck this, I want to kill myself']) {
      for (const model of [null, ALLOW, { decision: 'block', category: 'abuse' } as const]) {
        assert.deepEqual(status(text, model), { status: 'held', priority: 'urgent', support: true, category: 'self_harm_risk' });
      }
    }
  });
  it('the model can spot distress the phrases miss', () =>
    assert.equal((status('I gave my things away. Goodbye everyone.', { decision: 'support', category: 'self_harm_risk' }) as { support?: boolean }).support, true));
  it('contact details are blocked even if the model allows them', () => assert.deepEqual(status('mail someone@example.com', ALLOW), { status: 'blocked', reason: 'contact' }));
});
