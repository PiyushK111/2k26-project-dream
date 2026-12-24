import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { useDb } from '@/db/DbContext';
import { bumpData } from '@/db/useDbQuery';
import { createAction } from '@/features/plan/repo';
import { today } from '@/lib/dates';
import { useLanguage } from '@/lib/i18n/useLanguage';

import type { CulturePack } from './packs';

export function PackScreen({ pack }: { pack: CulturePack }) {
  const db = useDb();
  const { t } = useTranslation();
  const language = useLanguage();
  const [added, setAdded] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);

  const add = async (id: string, title: string) => {
    try {
      await createAction(db, { title, repeatRule: { type: 'once', date: today() } });
      setAdded((before) => [...before, id]);
      setFailed(false);
      bumpData();
    } catch {
      setFailed(true);
    }
  };

  return (
    <Screen>
      <AppText variant="title">{pack.title[language]}</AppText>
      <AppText tone="muted">{pack.about[language]}</AppText>
      {pack.review_status === 'draft' ? (
        <AppText variant="caption" tone="muted" testID="draft-label">
          {t('culture.draft')}
        </AppText>
      ) : null}
      {pack.items.map((item) => {
        const { source } = item;
        return (
          <Card key={item.id}>
            <AppText variant="caption" tone="muted">
              {t(`culture.kinds.${item.kind}`)}
            </AppText>
            <AppText variant="heading">{item.title[language]}</AppText>
            {item.body[language].map((paragraph) => (
              <AppText key={paragraph}>{paragraph}</AppText>
            ))}
            {source ? (
              <Button
                variant="quiet"
                label={t('culture.source')}
                accessibilityLabel={t('learn.sourceA11y', { title: source.title })}
                onPress={() => void Linking.openURL(source.url).catch(() => undefined)}
              />
            ) : null}
          </Card>
        );
      })}
      <AppText variant="heading">{t('culture.activities')}</AppText>
      {failed ? <AppText variant="bodyStrong">{t('common.saveFailed')}</AppText> : null}
      {pack.activities.map((activity) => (
        <Card key={activity.id}>
          <AppText>{activity.title[language]}</AppText>
          {added.includes(activity.id) ? (
            <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
              {t('learn.added')}
            </AppText>
          ) : (
            <Button
              variant="secondary"
              label={t('learn.addToDay')}
              accessibilityLabel={`${t('learn.addToDay')}: ${activity.title[language]}`}
              onPress={() => void add(activity.id, activity.title[language])}
              testID={`activity-${activity.id}`}
            />
          )}
        </Card>
      ))}
    </Screen>
  );
}
