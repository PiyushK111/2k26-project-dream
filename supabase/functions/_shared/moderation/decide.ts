import { contactKind, type ContactKind } from './contact.ts';
import { fold, plain, wordPattern, words } from './normalize.ts';
import { selfHarmSignal, type SelfHarmSignal } from './selfHarm.ts';

export const MAX_LENGTH = 500;

export type TermCategory = 'abuse' | 'slur' | 'sexual' | 'threat' | 'drugs' | 'self_harm_encouragement';
export interface Term {
  term: string;
  category: TermCategory;
  /** 'block' sends it back to the writer. 'hold' waits for a moderator. */
  severity: 'block' | 'hold';
}

export interface RuleResult {
  contact: ContactKind | null;
  selfHarm: SelfHarmSignal;
  term: Term | null;
  /** The writer seems to be telling what happened to them or quoting someone. */
  telling: boolean;
}

/** What the context model says. Null means it could not be reached or its answer was unusable. */
export interface ModelVerdict {
  decision: 'allow' | 'block' | 'hold' | 'support';
  category: 'none' | 'abuse' | 'sexual' | 'threat' | 'contact' | 'drugs' | 'self_harm_encouragement' | 'self_harm_risk' | 'other';
}

export type Outcome =
  | { status: 'visible' }
  | { status: 'blocked'; reason: 'hurtful' | 'contact' }
  | { status: 'held'; priority: 'normal' | 'high' | 'urgent'; support: boolean; category: string };

export interface Matcher {
  find(text: string): Term | null;
}

export function buildMatcher(terms: readonly Term[]): Matcher {
  const single = terms.filter(({ term }) => !/\s/.test(term.trim())).map((term) => ({ term, pattern: wordPattern(term.term.trim()) }));
  const phrases = terms.filter(({ term }) => /\s/.test(term.trim())).map((term) => ({ term, text: plain(term.term) }));
  return {
    find(text) {
      const line = plain(text);
      const list = words(text);
      const hits = [
        ...phrases.filter(({ text: phrase }) => line.includes(phrase)).map(({ term }) => term),
        ...single.filter(({ pattern }) => list.some((word) => pattern.test(word))).map(({ term }) => term),
      ];
      return hits.find((term) => term.severity === 'block') ?? hits[0] ?? null;
    },
  };
}

const TELLING =
  / (called|calls|calling|told|tells|said|says|named|shouted|yelled|abused|raped|assaulted|molested|harassed|bullied) (me|us|at me|that i|i was|i am|im) | (i was|i got|i have been|ive been|was being|when i was) (sexually )?(abused|raped|assaulted|molested|harassed|bullied|beaten|threatened|called) | (mujhe|mujhko|mere ko|hume) .*(kaha|kehta|kehti|kehte|bola|bolta|bolte|bulaya|gali|gaali|maara|dhamki) | (मुझे|मुझको|मेरे साथ|हमें) .*(कहा|कहता|कहती|कहते|बोला|बोलते|बुलाया|गाली|मारा|धमकी|शोषण|बलात्कार) /;

export function runRules(text: string, matcher: Matcher): RuleResult {
  return { contact: contactKind(text), selfHarm: selfHarmSignal(text), term: matcher.find(text), telling: TELLING.test(plain(text)) };
}

/**
 * One rule above all: a message is shown only when the model has read it and
 * the rules do not object. Without the model, nothing is shown unchecked.
 */
export function decide(rules: RuleResult, model: ModelVerdict | null): Outcome {
  const blockTerm = rules.term?.severity === 'block' ? rules.term : null;

  // Someone in distress is never told off, whatever else the message holds.
  if (rules.selfHarm === 'risk' || model?.decision === 'support' || model?.category === 'self_harm_risk') {
    return { status: 'held', priority: 'urgent', support: true, category: 'self_harm_risk' };
  }
  if (rules.contact) return { status: 'blocked', reason: 'contact' };
  if (!model) {
    if (blockTerm && !rules.telling && rules.selfHarm === null) return { status: 'blocked', reason: 'hurtful' };
    return { status: 'held', priority: blockTerm?.category === 'threat' ? 'high' : 'normal', support: rules.selfHarm !== null, category: rules.term?.category ?? 'unchecked' };
  }
  if (model.decision === 'block') return { status: 'blocked', reason: model.category === 'contact' ? 'contact' : 'hurtful' };
  if (model.decision === 'hold') {
    return { status: 'held', priority: model.category === 'threat' || model.category === 'self_harm_encouragement' ? 'high' : 'normal', support: false, category: model.category };
  }
  // The model says it is fine but the list disagrees: a person decides, unless the writer is telling their own story.
  if (rules.term && !(blockTerm && rules.telling)) return { status: 'held', priority: 'normal', support: false, category: rules.term.category };
  return { status: 'visible' };
}

export function isEmpty(text: string): boolean {
  return fold(text).trim() === '';
}
