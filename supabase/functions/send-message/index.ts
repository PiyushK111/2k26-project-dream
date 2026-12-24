// The only way a message can get into a circle.
import { createClient } from '@supabase/supabase-js';

import type { Term } from '../_shared/moderation/decide.ts';
import { createClassifier } from '../_shared/moderation/model.ts';
import { sendMessage, type SendDeps } from '../_shared/sendMessage.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void };

const env = (name: string): string => Deno.env.get(name) ?? '';
const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const classify = createClassifier(Deno.env.get('ANTHROPIC_API_KEY'), Deno.env.get('MODERATION_MODEL') || undefined);

const TERMS_FRESH_MS = 60_000;
let cached: { at: number; terms: Term[] } | null = null;

const deps: SendDeps = {
  async begin(userId, circleId) {
    const { data, error } = await admin.rpc('begin_message', { p_user: userId, p_circle: circleId });
    if (error) throw new Error('begin failed');
    return String(data);
  },
  async loadTerms() {
    if (cached && Date.now() - cached.at < TERMS_FRESH_MS) return cached.terms;
    const terms: Term[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin.from('blocked_terms').select('term, category, severity').eq('active', true).order('id').range(from, from + 999);
      if (error) throw new Error('terms failed');
      terms.push(...(data as Term[]));
      if (data.length < 1000) break;
    }
    cached = { at: Date.now(), terms };
    return terms;
  },
  classify,
  async finish({ userId, circleId, body, status, priority, category }) {
    const { data, error } = await admin.rpc('finish_message', { p_user: userId, p_circle: circleId, p_body: body, p_status: status, p_priority: priority, p_category: category });
    if (error) throw new Error('finish failed');
    return data !== null;
  },
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  const token = request.headers.get('authorization')?.replace(/^Bearer /i, '') ?? '';
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return json({ error: 'sign_in' }, 401);
  try {
    const input = (await request.json()) as { circleId?: unknown; text?: unknown };
    return json(await sendMessage(deps, data.user.id, input));
  } catch {
    // Never log the message or who wrote it.
    console.error('send-message: could not finish');
    return json({ error: 'unavailable' }, 503);
  }
});
