import i18n from '@/lib/i18n';
import en from '@/lib/i18n/locales/en.json';
import hi from '@/lib/i18n/locales/hi.json';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out[path] = value;
    else Object.assign(out, flatten(value, path));
  }
  return out;
}

const placeholders = (text: string): string[] => (text.match(/{{\s*\w+\s*}}/g) ?? []).sort();

describe('English and Hindi text', () => {
  const english = flatten(en);
  const hindi = flatten(hi);

  it('has exactly the same keys in both languages', () => {
    expect(Object.keys(hindi).sort()).toEqual(Object.keys(english).sort());
  });

  it('has no empty strings', () => {
    for (const [key, value] of [...Object.entries(english), ...Object.entries(hindi)]) {
      expect(`${key}:${value.trim().length > 0}`).toBe(`${key}:true`);
    }
  });

  it('uses the same placeholders in both languages', () => {
    for (const key of Object.keys(english)) {
      expect(`${key}:${placeholders(hindi[key] ?? '').join()}`).toBe(`${key}:${placeholders(english[key] ?? '').join()}`);
    }
  });

  it('writes Hindi in Devanagari', () => {
    for (const [key, value] of Object.entries(hindi)) {
      if (key === 'grounding.title') continue; // "5-4-3-2-1" is the same everywhere
      expect(`${key}:${/[\u0900-\u097F]/.test(value)}`).toBe(`${key}:true`);
    }
  });

  it('avoids words the tone guide rules out', () => {
    for (const [key, value] of Object.entries(english)) {
      expect(`${key}:${/\b(failed|lazy|clean|dirty|streak)\b/i.test(value)}`).toBe(`${key}:false`);
    }
  });

  it('switches language at run time', async () => {
    await i18n.changeLanguage('hi');
    expect(i18n.t('help.button')).toBe('मदद');
    await i18n.changeLanguage('en');
    expect(i18n.t('help.button')).toBe('Help');
  });
});
