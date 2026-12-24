import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CultureScreen } from '@/features/culture/CultureScreen';
import { PackScreen } from '@/features/culture/PackScreen';
import { QUIZ_LENGTH, allPacks, chosenPacks, makeQuiz, parsePacks, visiblePacks } from '@/features/culture/packs';
import { CultureQuiz } from '@/features/games/CultureQuiz';
import { PracticeScreen } from '@/features/practice/PracticeScreen';
import { getCulturePacks, getFaithPractice, saveCulturePacks, saveFaithPractice } from '@/features/profile/repo';
import { useProfile } from '@/features/profile/store';
import { getTodayItems } from '@/features/today/repo';
import { today } from '@/lib/dates';

import { openTestDb } from './helpers/nodeDb';
import { renderWithDb, resetApp } from './helpers/renderWithDb';

const festivals = allPacks.find((pack) => pack.id === 'festivals')!;
const india = allPacks.find((pack) => pack.id === 'india-everyday')!;

describe('culture packs', () => {
  it('has unique ids and the same paragraphs in Devanagari', () => {
    const ids = allPacks.flatMap((pack) => pack.items.map((item) => item.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const pack of allPacks) {
      for (const item of pack.items) {
        expect([item.id, item.title.hi, ...item.body.hi].every((text, i) => i === 0 || /[\u0900-\u097F]/.test(text))).toBe(true);
        // A Hindi saying needs no translation line, so only its explanation is compared.
        if (item.kind !== 'proverb') expect([item.id, item.body.hi.length]).toEqual([item.id, item.body.en.length]);
      }
      expect(new Set(pack.quiz.map((question) => question.id)).size).toBe(pack.quiz.length);
    }
  });

  it('lists festivals alphabetically, so none is ranked, and compares no religions', () => {
    const titles = festivals.items.map((item) => item.title.en);
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));
    expect(/\b(best|greatest|superior|true religion|convert|heals?|cures?)\b/i.test(JSON.stringify(allPacks))).toBe(false);
  });

  it('keeps religion out of packs that do not declare it', () => {
    const plain = allPacks.filter((pack) => !pack.contains_faith);
    expect(plain.length).toBeGreaterThan(0);
    for (const pack of plain) {
      const said = JSON.stringify({ ...pack, items: pack.items.map(({ source: _source, ...item }) => item) });
      expect([pack.id, /\b(gods?|goddess|prayers?|temple|mosque|church|hindus?|muslims?|christians?|sikhs?|buddhists?)\b/i.exec(said)?.[0]]).toEqual([pack.id, undefined]);
    }
    const hidden = JSON.parse(JSON.stringify(festivals));
    hidden.contains_faith = false;
    expect(() => parsePacks([hidden])).toThrow(/faith/);
  });

  it('shows only approved packs in production, and approval needs a reviewer', () => {
    expect(visiblePacks(false).every((pack) => pack.review_status === 'approved')).toBe(true);
    expect(() => parsePacks([{ ...india, review_status: 'approved' }])).toThrow(/reviewer/);
  });

  it('makes a quiz only from chosen packs, with one right answer each', () => {
    expect(chosenPacks([])).toEqual([]);
    expect(chosenPacks(['not-a-pack'])).toEqual([]);
    const quiz = makeQuiz([india]);
    expect(quiz).toHaveLength(QUIZ_LENGTH);
    for (const round of quiz) {
      expect(india.quiz.some((question) => question.id === round.id)).toBe(true);
      expect(round.options.filter((option) => option.right)).toHaveLength(1);
    }
  });

  it('saves packs and practice side by side without one overwriting the other', async () => {
    const db = await openTestDb();
    expect(await getCulturePacks(db)).toEqual([]);
    await saveCulturePacks(db, ['festivals']);
    await saveFaithPractice(db, 'silence');
    expect(await getCulturePacks(db)).toEqual(['festivals']);
    await saveCulturePacks(db, []);
    expect(await getFaithPractice(db)).toBe('silence');
  });
});

describe('culture screens', () => {
  beforeEach(resetApp);

  it('shows no quiz until a pack is chosen, then remembers the choice', async () => {
    const db = await openTestDb();
    const practice = await renderWithDb(<PracticeScreen onOpen={jest.fn()} />, db);
    expect(screen.queryByTestId('practice-cultureQuiz')).toBeNull();
    await practice.unmount();

    const onOpenPack = jest.fn();
    const culture = await renderWithDb(<CultureScreen onOpenPack={onOpenPack} />, db);
    expect(screen.queryByTestId('pack-festivals')).toBeNull();
    expect(screen.getByText(/This one speaks about religions/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: festivals.title.en }));
    await fireEvent.press(await screen.findByTestId('pack-festivals'));
    expect(onOpenPack).toHaveBeenCalledWith('festivals');
    await waitFor(async () => expect(await getCulturePacks(db)).toEqual(['festivals']));
    await culture.unmount();

    await renderWithDb(<PracticeScreen onOpen={jest.fn()} />, db);
    expect(screen.getByTestId('practice-cultureQuiz')).toBeTruthy();
  });

  it('adds a cultural activity to today', async () => {
    const db = await openTestDb();
    await renderWithDb(<PackScreen pack={india} />, db);
    expect(screen.getByTestId('draft-label')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('activity-elder-story'));
    expect(await screen.findByText('Added to today')).toBeTruthy();
    expect((await getTodayItems(db, today())).map((item) => item.action.title)).toEqual(['Call an elder and ask for a story']);
  });

  it('plays five questions, ends, offers one replay and records the game', async () => {
    const db = await openTestDb();
    useProfile.setState({ culturePacks: ['india-everyday'] });
    const onDone = jest.fn();
    await renderWithDb(<CultureQuiz packs={[india]} onDone={onDone} />, db);
    const play = async (firstRight: boolean) => {
      for (let i = 0; i < QUIZ_LENGTH; i += 1) {
        if (i === 0 && !firstRight) {
          await fireEvent.press(screen.getAllByTestId(/^quiz-other-/)[0]!);
          expect(screen.getByText('Now you know:')).toBeTruthy();
        } else {
          await fireEvent.press(screen.getByTestId('quiz-right'));
          expect(screen.getByText('Yes.')).toBeTruthy();
        }
        await fireEvent.press(screen.getByTestId('quiz-next'));
      }
    };
    await play(false);
    expect(screen.getByText(/You knew 4 of 5/)).toBeTruthy();
    await waitFor(async () => {
      const row = await db.getFirstAsync<{ result: string }>("SELECT result FROM game_sessions WHERE game = 'culture_quiz'", []);
      expect(JSON.parse(row?.result ?? '{}')).toEqual({ known: 4, total: 5 });
    });
    await fireEvent.press(screen.getByTestId('end-again'));
    await play(true);
    expect(screen.getByText(/You knew 5 of 5/)).toBeTruthy();
    expect(screen.queryByTestId('end-again')).toBeNull();
    await fireEvent.press(screen.getByTestId('end-done'));
    expect(onDone).toHaveBeenCalled();
  });
});
