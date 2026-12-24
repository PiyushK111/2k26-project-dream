import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { useDbQuery } from '@/db/useDbQuery';
import { dayLabel } from '@/lib/dates';
import { useLanguage } from '@/lib/i18n/useLanguage';

import { PAGE_SIZE, listEntries } from './repo';

export function JournalScreen({ onOpen }: { onOpen: (id: string | null) => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [count, setCount] = useState(PAGE_SIZE);
  const { data } = useDbQuery(`journal:${count}`, (db) => listEntries(db, count + PAGE_SIZE));
  if (!data) return <Screen>{null}</Screen>;
  const shown = data.entries.slice(0, count);
  return (
    <Screen>
      <AppText tone="muted">{t('journal.intro')}</AppText>
      <Button label={t('journal.write')} onPress={() => onOpen(null)} testID="journal-write" />
      {shown.length === 0 ? <AppText>{t('journal.empty')}</AppText> : null}
      {shown.map((entry) => (
        <Card key={entry.id}>
          <AppText variant="label">{dayLabel(entry.date, language)}</AppText>
          {entry.mood !== null ? <AppText tone="muted">{t(`today.mood.${entry.mood}`)}</AppText> : null}
          <AppText numberOfLines={3}>{entry.body}</AppText>
          <Button
            variant="quiet"
            label={t('journal.open')}
            accessibilityLabel={`${t('journal.open')}: ${dayLabel(entry.date, language)}`}
            onPress={() => onOpen(entry.id)}
            testID={`journal-${entry.id}`}
          />
        </Card>
      ))}
      {data.entries.length > count ? (
        <Button variant="secondary" label={t('journal.older')} onPress={() => setCount(count + PAGE_SIZE)} testID="journal-older" />
      ) : null}
    </Screen>
  );
}
