import { MAX_LENGTH, buildMatcher, decide, isEmpty, runRules, type ModelVerdict, type Term } from './moderation/decide.ts';

/** What the app is told. The words are chosen in the app, in the person's language. */
export type SendResult =
  | { result: 'sent' }
  | { result: 'held'; support: boolean }
  | { result: 'blocked'; reason: 'hurtful' | 'contact' }
  | { result: 'refused'; reason: string };

export interface SendDeps {
  /** Membership, status and rate limits. Returns 'ok' or the reason. */
  begin(userId: string, circleId: string): Promise<string>;
  /** The live word list. */
  loadTerms(): Promise<Term[]>;
  classify(text: string): Promise<ModelVerdict | null>;
  /** Saves the message. False if the person may no longer post. */
  finish(input: { userId: string; circleId: string; body: string; status: 'visible' | 'held'; priority: string; category: string }): Promise<boolean>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function sendMessage(deps: SendDeps, userId: string, input: { circleId?: unknown; text?: unknown }): Promise<SendResult> {
  const { circleId, text } = input;
  if (typeof circleId !== 'string' || !UUID.test(circleId) || typeof text !== 'string') return { result: 'refused', reason: 'bad_request' };
  const body = text.trim();
  if (isEmpty(body)) return { result: 'refused', reason: 'empty' };
  if (body.length > MAX_LENGTH) return { result: 'refused', reason: 'too_long' };

  const allowed = await deps.begin(userId, circleId);
  if (allowed !== 'ok') return { result: 'refused', reason: allowed };

  // An empty or missing list means the check is not complete, so nothing may be shown.
  const terms = await deps.loadTerms().catch(() => []);
  const rules = runRules(body, buildMatcher(terms));
  const settled = rules.selfHarm === 'risk' || rules.contact !== null;
  const model = settled || terms.length === 0 ? null : await deps.classify(body).catch(() => null);
  const outcome = decide(rules, model);

  if (outcome.status === 'blocked') return { result: 'blocked', reason: outcome.reason }; // the text is not kept
  const saved = await deps.finish({
    userId,
    circleId,
    body,
    status: outcome.status,
    priority: outcome.status === 'held' ? outcome.priority : 'normal',
    category: outcome.status === 'held' ? outcome.category : 'none',
  });
  // Help is offered even if the message could not be saved.
  if (outcome.status === 'held' && outcome.support) return { result: 'held', support: true };
  if (!saved) return { result: 'refused', reason: 'not_member' };
  return outcome.status === 'visible' ? { result: 'sent' } : { result: 'held', support: false };
}
