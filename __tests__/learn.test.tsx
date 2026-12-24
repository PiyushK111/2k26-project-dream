import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { getHistory, recordAttempt } from '@/features/journey/repo';
import { LearnScreen } from '@/features/learn/LearnScreen';
import { LessonScreen } from '@/features/learn/LessonScreen';
import { PATHS, allLessons, orderedPaths, parseLessons, suggestLesson, visibleLessons } from '@/features/learn/lessons';
import { getReadLessonIds } from '@/features/learn/repo';
import { useProfile } from '@/features/profile/store';
import { getTodayItems } from '@/features/today/repo';
import { today } from '@/lib/dates';

import { openTestDb } from './helpers/nodeDb';
import { renderWithDb, resetApp } from './helpers/renderWithDb';

describe('lesson content', () => {
  it('has five lessons, numbered 1 to 5, in every path that exists', () => {
    for (const path of PATHS) {
      const orders = allLessons.filter((lesson) => lesson.path === path).map((lesson) => lesson.order);
      if (orders.length > 0) expect(orders).toEqual([1, 2, 3, 4, 5]);
    }
    expect(new Set(allLessons.map((lesson) => lesson.id)).size).toBe(allLessons.length);
  });

  it('mirrors its structure in Hindi, in Devanagari', () => {
    for (const lesson of allLessons) {
      const { en, hi } = lesson.text;
      expect([lesson.id, hi.what.length, hi.why.length, hi.try.length]).toEqual([lesson.id, en.what.length, en.why.length, en.try.length]);
      for (const text of [hi.title, ...hi.what, ...hi.why, ...hi.try, hi.action.title, hi.action.tiny]) {
        expect(/[\u0900-\u097F]/.test(text)).toBe(true);
      }
    }
  });

  it('avoids shaming words and promises of a cure', () => {
    for (const lesson of allLessons) {
      const text = JSON.stringify(lesson.text.en);
      expect([lesson.id, /\b(lazy|dirty|cures?|guaranteed|just be positive|you failed)\b/i.test(text)]).toEqual([lesson.id, false]);
    }
  });

  it('shows only approved lessons in production', () => {
    expect(visibleLessons(false).every((lesson) => lesson.review_status === 'approved')).toBe(true);
    expect(visibleLessons(true)).toHaveLength(allLessons.length);
  });

  it('will not accept an approved lesson without a named reviewer', () => {
    const first = JSON.parse(JSON.stringify(allLessons[0]));
    first.review_status = 'approved';
    expect(() => parseLessons([first])).toThrow(/reviewer/);
  });

  it('puts paths that match the person\'s reasons first and suggests the next unread lesson', () => {
    expect(orderedPaths(['loneliness'])[0]).toEqual({ id: 'loneliness', suggested: true });
    expect(suggestLesson(['loneliness'], new Set())?.id).toBe('loneliness-1');
    expect(suggestLesson(['loneliness'], new Set(['loneliness-1']))?.id).toBe('loneliness-2');
    expect(suggestLesson([], new Set())).toBeNull();
  });
});

describe('learn screens', () => {
  beforeEach(resetApp);

  it('lists paths with progress', async () => {
    useProfile.setState({ reasons: ['loneliness'] });
    const onOpenPath = jest.fn();
    await renderWithDb(<LearnScreen onOpenPath={onOpenPath} onActivity={jest.fn()} />, await openTestDb());
    expect((await screen.findAllByText('0 of 5 read')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Chosen for you')).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('path-loneliness'));
    expect(onOpenPath).toHaveBeenCalledWith('loneliness');
  });

  it('shows a lesson, adds its action to today and remembers it was read', async () => {
    const db = await openTestDb();
    await renderWithDb(<LessonScreen id="attention-1" onClose={jest.fn()} />, db);
    for (const heading of ['What is happening', 'Why it happens', 'One thing to try today', 'Sources']) {
      expect(await screen.findByText(heading)).toBeTruthy();
    }
    expect(screen.getByTestId('draft-label')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('add-to-day'));
    expect(await screen.findByText('Added to today')).toBeTruthy();
    expect((await getTodayItems(db, today()))[0]?.action.title).toBe('Name my reason before opening a feed');
    await fireEvent.press(screen.getByTestId('lesson-finish'));
    await waitFor(async () => expect([...(await getReadLessonIds(db))]).toEqual(['attention-1']));
    expect(await screen.findByTestId('lesson-close')).toBeTruthy();
  });

  it('resumes a journey after trying steps out of order', async () => {
    const db = await openTestDb();
    await recordAttempt(db, 'tiny', 'notHelpful');
    await recordAttempt(db, 'focus', 'skip');
    const onActivity = jest.fn();
    await renderWithDb(<LearnScreen onOpenPath={jest.fn()} onActivity={onActivity} />, db);
    await fireEvent.press(await screen.findByTestId('journey-next'));
    expect(onActivity).toHaveBeenCalledWith('scroll');
    await fireEvent.press(screen.getByTestId('journey-list'));
    await fireEvent.press(screen.getByTestId('step-reflect'));
    expect(onActivity).toHaveBeenCalledWith('reflect');
  });

  it('lets someone try the tiny version without marking a lesson as read', async () => {
    const db = await openTestDb();
    await renderWithDb(<LessonScreen id="attention-1" onClose={jest.fn()} />, db);
    await fireEvent.press(screen.getByText('Tiny step'));
    expect(screen.getByText('Pause for one breath before opening a feed')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('lesson-tried'));
    await fireEvent.press(screen.getByTestId('feedback-helped'));
    await screen.findByTestId('activity-close');
    expect((await getHistory(db)).get('attention-1')).toBe('helped');
    expect((await getReadLessonIds(db)).size).toBe(0);
  });

  it('can practise reaching out in a lesson and record both steps with one answer', async () => {
    const db = await openTestDb();
    await renderWithDb(<LessonScreen id="loneliness-4" onClose={jest.fn()} />, db);
    await fireEvent.press(screen.getByTestId('lesson-guide'));
    await fireEvent.press(screen.getByTestId('draft-hello'));
    await fireEvent.press(screen.getByTestId('tried'));
    await fireEvent.press(screen.getByTestId('feedback-helped'));
    await screen.findByTestId('activity-close');
    const history = await getHistory(db);
    expect(history.get('connect')).toBe('helped');
    expect(history.get('loneliness-4')).toBe('helped');
  });

  it('opens the relevant tool directly from a lesson', async () => {
    const onTool = jest.fn();
    await renderWithDb(<LessonScreen id="anxiety-5" onClose={jest.fn()} onTool={onTool} />, await openTestDb());
    await fireEvent.press(screen.getByTestId('lesson-tool'));
    expect(onTool).toHaveBeenCalledWith('grounding');
  });

  it('handles an unknown lesson', async () => {
    await renderWithDb(<LessonScreen id="nope-1" onClose={jest.fn()} />, await openTestDb());
    expect(screen.getByText('This lesson is not available.')).toBeTruthy();
  });
});
