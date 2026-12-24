import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { selfHarmSignal } from '@shared/moderation/selfHarm';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceChips } from '@/components/ChoiceChips';
import { MultiChips } from '@/components/MultiChips';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { MOODS, isMood } from '@/features/mood/repo';
import { useToday } from '@/features/today/useToday';
import type { LocalDate } from '@/lib/dates';

import { PROMPTS, TAGS, deleteEntry, getEntry, saveEntry, type JournalEntry, type PromptId, type TagId } from './repo';

interface Props {
  id: string | null;
  onDone: () => void;
  onOpenHelp: () => void;
}

export function JournalEditor({ id, onDone, onOpenHelp }: Props) {
  const date = useToday();
  const { data } = useDbQuery(`journal-entry:${id ?? 'new'}`, async (db) => (id ? getEntry(db, id) : null));
  if (data === undefined) return <Screen>{null}</Screen>;
  return <Editor initial={data} date={date} onDone={onDone} onOpenHelp={onOpenHelp} />;
}

function Editor({ initial, date, onDone, onOpenHelp }: { initial: JournalEntry | null; date: LocalDate } & Omit<Props, 'id'>) {
  const db = useDb();
  const { t } = useTranslation();
  const [body, setBody] = useState(initial?.body ?? '');
  const [promptId, setPromptId] = useState<PromptId | null>(initial?.promptId ?? null);
  const [mood, setMood] = useState<string>(initial?.mood ? String(initial.mood) : '');
  const [tags, setTags] = useState<TagId[]>(initial?.tags ?? []);
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState(false);

  const nextPrompt = () => setPromptId(PROMPTS[(promptId ? PROMPTS.indexOf(promptId) + 1 : new Date().getDate()) % PROMPTS.length] ?? null);

  const save = async () => {
    if (!body.trim()) return setProblem(t('journal.nothing'));
    const value = Number(mood);
    try {
      await saveEntry(db, initial?.id ?? null, { date: initial?.date ?? date, body, promptId, mood: isMood(value) ? value : null, tags });
      bumpData();
      // Always saved first. The check runs on this phone and only decides whether to show a kind card.
      if (selfHarmSignal(body) !== null || value === 1) setSaved(true);
      else onDone();
    } catch {
      setProblem(t('common.saveFailed'));
    }
  };

  const remove = async () => {
    if (!initial) return;
    try {
      await deleteEntry(db, initial.id);
      bumpData();
      onDone();
    } catch {
      setProblem(t('common.saveFailed'));
    }
  };

  if (saved) {
    return (
      <Screen>
        <AppText variant="title">{t('journal.savedTitle')}</AppText>
        <Card testID="journal-help">
          <AppText>{t('journal.savedCare')}</AppText>
          <Button variant="sunrise" label={t('today.safeNeedHelp')} onPress={onOpenHelp} testID="journal-open-help" />
          <Button variant="quiet" label={t('today.safeOkay')} onPress={onDone} testID="journal-okay" />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      {promptId ? (
        <AppText variant="heading" accessibilityLiveRegion="polite">
          {t(`journal.prompts.${promptId}`)}
        </AppText>
      ) : null}
      <Button variant="quiet" label={t(promptId ? 'journal.anotherPrompt' : 'journal.givePrompt')} onPress={nextPrompt} testID="journal-prompt" />
      <TextField label={t('journal.body')} hint={t('journal.bodyHint')} value={body} onChangeText={setBody} multiline maxLength={20000} testID="journal-body" />
      <AppText variant="label">{t('journal.mood')}</AppText>
      <ChoiceChips label={t('journal.mood')} options={MOODS.map((value) => ({ value: String(value), label: t(`today.mood.${value}`) }))} value={mood} onChange={(value) => setMood(value === mood ? '' : value)} />
      <AppText variant="label">{t('journal.tags')}</AppText>
      <MultiChips label={t('journal.tags')} options={TAGS.map((value) => ({ value, label: t(`journal.tag.${value}`) }))} values={tags} onChange={setTags} />
      {problem ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
          {problem}
        </AppText>
      ) : null}
      <Button label={t('common.save')} onPress={() => void save()} testID="journal-save" />
      {initial && !asking ? <Button variant="quiet" label={t('journal.delete')} onPress={() => setAsking(true)} testID="journal-delete" /> : null}
      {asking ? (
        <Card>
          <AppText>{t('journal.deleteAsk')}</AppText>
          <Button variant="secondary" label={t('journal.deleteYes')} onPress={() => void remove()} testID="journal-delete-yes" />
          <Button variant="quiet" label={t('common.back')} onPress={() => setAsking(false)} />
        </Card>
      ) : null}
    </Screen>
  );
}
