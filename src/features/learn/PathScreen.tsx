import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { useDbQuery } from '@/db/useDbQuery';
import { getHistory } from '@/features/journey/repo';
import { useLanguage } from '@/lib/i18n/useLanguage';

import { visibleLessons, type PathId } from './lessons';
import { getReadLessonIds } from './repo';

export function PathScreen({ path, onOpenLesson }: { path: PathId; onOpenLesson: (id: string) => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { data: read } = useDbQuery('lessons', getReadLessonIds);
  const { data: history } = useDbQuery('attempts', getHistory);
  return (
    <Screen>
      <AppText variant="title">{t(`learn.paths.${path}`)}</AppText>
      {visibleLessons()
        .filter((lesson) => lesson.path === path)
        .map((lesson) => (
          <Card key={lesson.id}>
            <Button
              variant="secondary"
              label={`${lesson.order}. ${lesson.text[language].title}`}
              onPress={() => onOpenLesson(lesson.id)}
              testID={`lesson-${lesson.id}`}
            />
            <AppText variant="caption" tone="muted">
              {[t('learn.minutes', { count: lesson.minutes }), read?.has(lesson.id) ? t('learn.read') : null,
                history?.has(lesson.id) ? t('journey.attempted') : null]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          </Card>
        ))}
    </Screen>
  );
}
