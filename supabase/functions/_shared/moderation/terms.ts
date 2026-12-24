import type { Term, TermCategory } from './decide.ts';

export type TermFile = Record<string, string | Record<string, string[]>>;

/** Flattens terms.json. Used for the first fill of the blocked_terms table and in tests. */
export function flattenTerms(file: TermFile): (Term & { language: string })[] {
  return Object.entries(file).flatMap(([language, groups]) =>
    typeof groups === 'string'
      ? []
      : Object.entries(groups).flatMap(([key, list]) => {
          const [category, severity] = key.split(':') as [TermCategory, Term['severity']];
          return list.map((term) => ({ term, language, category, severity }));
        }),
  );
}
