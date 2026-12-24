import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceChips } from '@/components/ChoiceChips';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { ActivityScreen } from '@/features/journey/ActivityScreen';
import { Reflection } from '@/features/journey/Reflection';
import type { Activity } from '@/features/journey/repo';
import { createAction } from '@/features/plan/repo';
import { DoctorWarning } from '@/features/recovery/DoctorWarning';
import { today } from '@/lib/dates';
import { useLanguage } from '@/lib/i18n/useLanguage';
import { spacing } from '@/theme';

import { findLesson } from './lessons';
import { getReadLessonIds, markLessonRead } from './repo';

const GUIDES: Partial<Record<string, Activity>> = {
  'attention-3': 'focus', 'attention-4': 'scroll', 'loneliness-2': 'reflect',
  'loneliness-3': 'connect', 'loneliness-4': 'connect', 'lowMood-2': 'focus',
  'lowMood-4': 'focus', 'anxiety-4': 'reflect', 'lowMood-1': 'tiny',
};
const WRITING = new Set([
  'attention-1', 'attention-2', 'attention-5', 'loneliness-1', 'loneliness-5', 'lowMood-5',
  'anxiety-1', 'anxiety-3', 'addiction-1', 'addiction-2', 'addiction-4', 'building-1', 'building-3',
  'lowMood-3', 'building-2', 'building-5',
]);
const TOOLS = {
  'anxiety-2': 'breathe', 'anxiety-5': 'grounding', 'addiction-3': 'urge',
  'addiction-5': 'help', 'building-4': 'plan',
} as const;
export type LessonTool = (typeof TOOLS)[keyof typeof TOOLS];
const TOOL_BY_ID: Partial<Record<string, LessonTool>> = TOOLS;

interface Props {
  id: string;
  onClose: () => void;
  onTool?: (tool: LessonTool) => void;
}

export function LessonScreen({ id, onClose, onTool }: Props) {
  const db = useDb();
  const { t } = useTranslation();
  const language = useLanguage();
  const { data: read } = useDbQuery('lessons', getReadLessonIds);
  const [added, setAdded] = useState(false);
  const [size, setSize] = useState<'full' | 'tiny'>('full');
  const [reflecting, setReflecting] = useState(false);
  const [guided, setGuided] = useState(false);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const lesson = findLesson(id);

  if (!lesson) {
    return (
      <Screen>
        <AppText>{t('learn.missing')}</AppText>
        <Button label={t('learn.back')} onPress={onClose} />
      </Screen>
    );
  }

  if (reflecting) return <Reflection id={lesson.id} onDone={onClose} />;
  const guide = GUIDES[lesson.id];
  const tool = TOOL_BY_ID[lesson.id];
  if (guide && guided) return <ActivityScreen id={guide} lessonId={lesson.id} onDone={onClose} />;
  const text = lesson.text[language];
  const isRead = read?.has(lesson.id) ?? false;

  const write = async (task: () => Promise<unknown>, after?: () => void) => {
    try {
      await task();
      setProblem(null);
      after?.();
      bumpData();
    } catch {
      setProblem(t('common.saveFailed'));
    }
  };

  const section = (heading: string, body: string[]) => (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="heading">{heading}</AppText>
      {body.map((paragraph) => (
        <AppText key={paragraph}>{paragraph}</AppText>
      ))}
    </View>
  );

  return (
    <Screen>
      <AppText variant="title">{text.title}</AppText>
      {lesson.review_status === 'draft' ? (
        <AppText variant="caption" tone="muted" testID="draft-label">
          {t('learn.draft')}
        </AppText>
      ) : null}
      {lesson.path === 'addiction' && <DoctorWarning />}
      <Card>
        <AppText variant="heading">{t('learn.try')}</AppText>
        <ChoiceChips<'full' | 'tiny'>
          label={t('learn.try')}
          options={[{ value: 'full', label: t('journey.full') }, { value: 'tiny', label: t('journey.smaller') }]}
          value={size}
          onChange={setSize}
        />
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite">{size === 'tiny' ? text.action.tiny : text.action.title}</AppText>
        {size === 'full' && text.try.map((paragraph) => <AppText key={paragraph}>{paragraph}</AppText>)}
        {WRITING.has(lesson.id) && (
          <TextField label={t('journey.notes')} hint={t('journey.reflect.private')} value={draft}
            onChangeText={setDraft} multiline maxLength={500} testID="lesson-notes" />
        )}
        {guide && <Button label={t(`journey.${guide}.title`)} onPress={() => setGuided(true)} testID="lesson-guide" />}
        {tool && onTool && <Button label={t(`journey.tools.${tool}`)} onPress={() => onTool(tool)} testID="lesson-tool" />}
        <Button label={t('journey.tried')} variant={guide || tool ? 'secondary' : 'primary'} onPress={() => setReflecting(true)} testID="lesson-tried" />
        {added ? (
          <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
            {t('learn.added')}
          </AppText>
        ) : (
          <Button
            variant="secondary"
            label={t('learn.addToDay')}
            onPress={() =>
              void write(
                () =>
                  createAction(db, {
                    title: size === 'tiny' ? text.action.tiny : text.action.title,
                    tinyVersion: size === 'tiny' ? undefined : text.action.tiny,
                    repeatRule: { type: 'once', date: today() },
                  }),
                () => setAdded(true),
              )
            }
            testID="add-to-day"
          />
        )}
      </Card>
      {problem ? <AppText variant="bodyStrong">{problem}</AppText> : null}
      {section(t('learn.what'), text.what)}
      {section(t('learn.why'), text.why)}
      {isRead ? (
        <>
          <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
            {t('learn.finished')}
          </AppText>
          <Button variant="quiet" label={t('learn.back')} onPress={onClose} testID="lesson-close" />
        </>
      ) : (
        <Button label={t('learn.finish')} onPress={() => void write(() => markLessonRead(db, lesson.id))} testID="lesson-finish" />
      )}
      <View style={{ gap: spacing.xs }}>
        <AppText variant="bodyStrong">{t('learn.sources')}</AppText>
        {lesson.sources.map((source) => (
          <Button
            key={source.url}
            variant="quiet"
            label={source.title}
            accessibilityLabel={t('learn.sourceA11y', { title: source.title })}
            onPress={() => {
              Linking.openURL(source.url).catch(() => setProblem(t('help.linkFailed', { url: source.url })));
            }}
          />
        ))}
        <AppText variant="caption" tone="muted">
          {t('learn.notMedical')}
        </AppText>
      </View>
    </Screen>
  );
}
