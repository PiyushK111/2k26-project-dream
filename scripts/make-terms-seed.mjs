// Writes supabase/seed/blocked_terms.sql and the first circles from the starting word list.
import { readFileSync, writeFileSync } from 'node:fs';

const file = JSON.parse(readFileSync(new URL('../supabase/functions/_shared/moderation/terms.json', import.meta.url), 'utf8'));
const q = (text) => `'${text.replaceAll("'", "''")}'`;
const rows = Object.entries(file).flatMap(([language, groups]) =>
  typeof groups === 'string' ? [] : Object.entries(groups).flatMap(([key, list]) => {
    const [category, severity] = key.split(':');
    return list.map((term) => `  (${[term, language, category, severity].map(q).join(', ')})`);
  }));
writeFileSync(new URL('../supabase/seed/blocked_terms.sql', import.meta.url),
  `-- Made by scripts/make-terms-seed.mjs. Safe to run again: it never changes a term a moderator has edited.\ninsert into public.blocked_terms (term, language, category, severity) values\n${rows.join(',\n')}\non conflict (term, language) do nothing;\n`);
