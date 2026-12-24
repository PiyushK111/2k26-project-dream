import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { useDbQuery } from '@/db/useDbQuery';
import { getHistory, STEPS, type Activity } from '@/features/journey/repo';
import { useProfile } from '@/features/profile/store';
import { spacing, useTheme } from '@/theme';

import { orderedPaths, visibleLessons, type PathId } from './lessons';
import { getReadLessonIds } from './repo';

interface Props {
  onOpenPath: (path: PathId) => void;
  onActivity: (id: Activity) => void;
}

export function LearnScreen({ onOpenPath, onActivity }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const reasons = useProfile((state) => state.reasons);
  const { data: read } = useDbQuery('lessons', getReadLessonIds);
  const { data: history } = useDbQuery('attempts', getHistory);
  const lessons = visibleLessons();
  const next = STEPS.find((step) => !history?.has(step));
  const done = STEPS.filter((step) => history?.has(step)).length;

  return (
    <Screen>
      <AppText variant="title">{t('journey.title')}</AppText>
      <Card>
        <AppText>{t('journey.intro')}</AppText>
        {history && (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.xs }}>
              {STEPS.map((step) => (
                <View key={step} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: history.has(step) ? colors.primary : colors.surfaceMuted }} />
              ))}
            </View>
            <AppText variant="label">{t('journey.progress', { done, total: STEPS.length })}</AppText>
            {next ? (
              <Button label={t('journey.next', { title: t(`journey.${next}.title`) })} onPress={() => onActivity(next)} testID="journey-next" />
            ) : <AppText>{t('journey.complete')}</AppText>}
          </>
        )}
        <Button variant="quiet" label={t(expanded ? 'journey.less' : 'journey.all')} onPress={() => setExpanded(!expanded)} testID="journey-list" />
        {expanded && STEPS.map((step) => (
          <Button key={step} variant="secondary" onPress={() => onActivity(step)} testID={`step-${step}`}
            label={[t(`journey.${step}.title`), history?.has(step) ? t('journey.attempted') : null].filter(Boolean).join(' · ')} />
        ))}
      </Card>
      <AppText variant="heading">{t('learn.title')}</AppText>
      <AppText tone="muted">{t(lessons.length ? 'learn.body' : 'learn.empty')}</AppText>
      {orderedPaths(reasons).map(({ id, suggested }) => {
        const inPath = lessons.filter((lesson) => lesson.path === id);
        return (
          <Card key={id}>
            {suggested ? (
              <AppText variant="caption" tone="muted">
                {t('learn.forYou')}
              </AppText>
            ) : null}
            <Button
              variant="secondary"
              label={t(`learn.paths.${id}`)}
              onPress={() => onOpenPath(id)}
              testID={`path-${id}`}
            />
            <AppText variant="caption" tone="muted">
              {t('journey.progress', { done: inPath.filter((lesson) => history?.has(lesson.id)).length, total: inPath.length })}
            </AppText>
            <AppText variant="caption" tone="muted">
              {t('learn.progress', { done: inPath.filter((lesson) => read?.has(lesson.id)).length, total: inPath.length })}
            </AppText>
          </Card>
        );
      })}
    </Screen>
  );
}
