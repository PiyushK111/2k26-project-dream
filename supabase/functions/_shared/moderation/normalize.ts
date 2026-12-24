// Plain TypeScript with no imports from npm, so it runs in Deno, Node and the app alike.

const LOOKALIKES: Record<string, string> = {
  а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ѕ: 's', ј: 'j', ԁ: 'd', ɡ: 'g',
  α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ı: 'i',
};
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't' };
const MATRA_START = 0x0900;

/** Lower case, one form for each letter, no accents, no invisible characters. Keeps Hindi vowel signs. */
export function fold(text: string): string {
  return [...text.normalize('NFKC').normalize('NFD').toLowerCase()]
    // Accents, invisible characters, direction marks, and the Hindi dot that people often leave out.
    .filter((char) => !/[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u00ad\ufe0f\u093c]/.test(char))
    .map((char) => (char >= '०' && char <= '९' ? String(char.charCodeAt(0) - 0x0966) : (LOOKALIKES[char] ?? char)))
    .join('')
    .replace(/ँ/g, 'ं');
}

const LETTER = /[\p{L}\p{M}]/u;
const unleet = (chunk: string): string => (LETTER.test(chunk) ? chunk.replace(/[0134578@$!|+]/g, (char) => LEET[char] ?? char) : chunk);
const lettersOnly = (text: string): string => text.replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/**
 * Words as a reader would see them. Undoes number-for-letter swaps, symbols put
 * inside words ("f.u.c.k") and spaced-out letters ("f u c k"). A star is kept: it
 * stands for a hidden letter.
 */
export function words(text: string): string[] {
  const result: string[] = [];
  let singles = '';
  let before = '';
  const flush = () => {
    if (singles.length > 1) result.push(singles);
    // "ch u t i y a": the first piece is often longer than one letter.
    if (singles.length > 2 && before.length <= 3) result.push(before + singles);
    singles = '';
  };
  for (const raw of fold(text).split(/\s+/)) {
    const chunk = raw.replace(/^[^\p{L}\p{M}\p{N}@$*]+|[^\p{L}\p{M}\p{N}*$@]+$/gu, '');
    if (!chunk) continue;
    // The plain reading first ("don't", "well-known"), then the disguised ones.
    const parts = chunk.split(/[^\p{L}\p{M}\p{N}*@$!]+/u).filter(Boolean);
    for (const part of parts) {
      const bare = lettersOnly(part);
      if (bare) result.push(bare);
      const swapped = unleet(part.replace(/!+$/, '')).replace(/[^\p{L}\p{M}\p{N}*]/gu, '');
      if (swapped && swapped !== bare) result.push(swapped);
    }
    if (parts.length > 1 && parts.every((part) => [...part].length <= 2)) result.push(unleet(lettersOnly(chunk)));
    else if (parts.length > 1) result.push(lettersOnly(unleet(chunk)));

    const only = lettersOnly(unleet(chunk));
    if (only.length === 1 && only.charCodeAt(0) < MATRA_START) singles += only;
    else {
      flush();
      before = only;
    }
  }
  flush();
  return result;
}

/** The text as single-spaced plain words, for finding phrases. */
export function plain(text: string): string {
  return ` ${fold(text)
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .map(unleet)
    .filter(Boolean)
    .join(' ')
    .replace(/([a-z])\1{2,}/g, '$1$1')} `;
}

const escape = (char: string) => char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Matches a whole word, allowing stretched letters ("fuuuck") and one starred letter ("f*ck"). */
export function wordPattern(term: string): RegExp {
  const letters = [...fold(term)];
  let body = '';
  for (let i = 0; i < letters.length; ) {
    let run = 1;
    while (letters[i + run] === letters[i]) run += 1;
    const char = escape(letters[i] ?? '');
    body += i === 0 ? `${char}{${run},}` : `(?:${char}{${run},}|\\*+)`;
    i += run;
  }
  const latin = /^[a-z]+$/.test(letters.join(''));
  return new RegExp(`^${body}${latin ? '(?:s|es|ed|er|ers|in|ing|z)?' : '(?:ों|ो|ें)?'}$`, 'u');
}
