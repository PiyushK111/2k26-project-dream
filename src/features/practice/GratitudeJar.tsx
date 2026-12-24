import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { dayLabel } from '@/lib/dates';

import { addGratitude, listGratitude, removeGratitude } from './repo';

export function GratitudeJar() {
  const db = useDb();
  const { t, i18n } = useTranslation();
  const { data: notes } = useDbQuery('gratitude', listGratitude);
  const [text, setText] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const shown = notes?.find((note) => note.id === openId);

  const write = async (task: () => Promise<void>, success: string | null) => {
    try {
      await task();
      setMessage(success);
      bumpData();
    } catch {
      setMessage(t('common.saveFailed'));
    }
  };

  const shake = () => {
    if (!notes?.length) return;
    // Prefer a different note from the one already out.
    const pool = notes.length > 1 ? notes.filter((note) => note.id !== openId) : notes;
    setMessage(null);
    setOpenId(pool[Math.floor(Math.random() * pool.length)]?.id ?? null);
  };

  return (
    <Screen>
      <TextField
        label={t('practice.jar.label')}
        hint={t('practice.jar.hint')}
        value={text}
        onChangeText={setText}
        multiline
        maxLength={280}
        testID="jar-text"
      />
      <Button
        label={t('practice.jar.add')}
        onPress={() => {
          if (!text.trim()) return setMessage(t('form.required'));
          void write(async () => {
            await addGratitude(db, text);
            setText('');
          }, t('practice.jar.saved'));
        }}
        testID="jar-add"
      />
      {message ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
          {message}
        </AppText>
      ) : null}
      {notes && notes.length === 0 ? <AppText tone="muted">{t('practice.jar.empty')}</AppText> : null}
      {notes && notes.length > 0 ? (
        <>
          <AppText tone="muted">{t('practice.jar.count', { count: notes.length })}</AppText>
          <Button variant="secondary" label={t('practice.jar.shake')} onPress={shake} testID="jar-shake" />
        </>
      ) : null}
      {shown ? (
        <Card accessibilityLiveRegion="polite" testID="jar-note">
          <AppText variant="heading">{shown.body}</AppText>
          <AppText variant="caption" tone="muted">
            {t('practice.jar.from', { date: dayLabel(shown.date, i18n.language) })}
          </AppText>
          <Button
            variant="quiet"
            label={t('practice.jar.remove')}
            onPress={() => {
              setOpenId(null);
              void write(() => removeGratitude(db, shown.id), null);
            }}
            testID="jar-remove"
          />
        </Card>
      ) : null}
    </Screen>
  );
}
