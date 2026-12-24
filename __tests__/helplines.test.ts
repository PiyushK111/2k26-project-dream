import raw from '@content/helplines.json';

import { OTHER_COUNTRY, findCountry, helplines, isCountryChoice, parseHelplines } from '@/features/help/helplines';

describe('bundled helplines', () => {
  it('passes validation', () => {
    expect(() => parseHelplines(raw)).not.toThrow();
  });

  it('has the starting numbers from the build prompt', () => {
    expect(findCountry('IN')?.lines[0]?.phone).toBe('14416');
    expect(findCountry('IN')?.emergency).toEqual(['112']);
    expect(findCountry('US')?.lines[0]).toMatchObject({ phone: '988', sms: '988' });
    expect(findCountry('US')?.emergency).toEqual(['911']);
    expect(findCountry('GB')?.lines[0]?.phone).toBe('116123');
    expect(findCountry('GB')?.emergency).toEqual(['999', '112']);
    expect(findCountry('IE')?.lines[0]?.phone).toBe('116123');
    expect(helplines.directory_url).toBe('https://findahelpline.com');
  });

  it('has every name and description in English and Hindi', () => {
    for (const country of helplines.countries) {
      expect(country.name.en && country.name.hi).toBeTruthy();
      for (const line of country.lines) {
        expect(line.name.en && line.name.hi && line.description.en && line.description.hi).toBeTruthy();
      }
    }
  });

  it('has unique line ids', () => {
    const ids = helplines.countries.flatMap((country) => country.lines.map((line) => line.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('falls back to "other" for countries without a number', () => {
    expect(findCountry('FR')).toBeNull();
    expect(findCountry(OTHER_COUNTRY)).toBeNull();
    expect(isCountryChoice(OTHER_COUNTRY)).toBe(true);
    expect(isCountryChoice('IN')).toBe(true);
    expect(isCountryChoice('FR')).toBe(false);
  });

  it('rejects numbers that cannot be dialled', () => {
    const broken = JSON.parse(JSON.stringify(raw));
    broken.countries[0].lines[0].phone = '14416 (toll free)';
    expect(() => parseHelplines(broken)).toThrow();
  });
});
