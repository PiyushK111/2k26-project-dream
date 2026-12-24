import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceChips } from '@/components/ChoiceChips';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { bumpData } from '@/db/useDbQuery';
import { createAction } from '@/features/plan/repo';
import { today } from '@/lib/dates';
import { clockText, timestamp, useElapsed } from '@/lib/useElapsed';
import { spacing, useTheme } from '@/theme';

import { Reflection } from './Reflection';
import type { Activity } from './repo';

export function ActivityScreen({ id, onDone, lessonId }: { id: Activity; onDone: () => void; lessonId?: string }) {
  const { t } = useTranslation();
  const [reflecting, setReflecting] = useState(false);
  const finish = () => setReflecting(true);
  if (reflecting) return <Reflection id={id} lessonId={lessonId} onDone={onDone} />;
  return (
    <Screen>
      <AppText variant="title">{t(`journey.${id}.title`)}</AppText>
      {id === 'connect' && <Connect onFinish={finish} />}
      {id === 'reflect' && <SortThought onFinish={finish} />}
      {id === 'focus' && <Focus onFinish={finish} />}
      {(id === 'tiny' || id === 'scroll') && <ChooseAction id={id} onFinish={finish} />}
      <Button label={t('journey.stop')} variant="quiet" onPress={onDone} />
    </Screen>
  );
}

type ExerciseProps = { onFinish: () => void };

function Connect({ onFinish }: ExerciseProps) {
  const { t } = useTranslation();
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  return (
    <>
      <AppText>{t('journey.connect.prompt')}</AppText>
      {message === '' && (['hello', 'talk', 'walk'] as const).map((idea) => (
        <Button
          key={idea}
          variant="secondary"
          label={t(`journey.connect.${idea}`)}
          onPress={() => setMessage(t(`journey.connect.${idea}`))}
          testID={`draft-${idea}`}
        />
      ))}
      <TextField
        label={t('journey.connect.draft')}
        hint={t('journey.connect.hint')}
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={500}
        testID="draft"
      />
      <Button
        label={t('journey.connect.share')}
        disabled={!message.trim()}
        onPress={() => {
          setError(false);
          void Share.share({ message: message.trim() }).catch(() => setError(true));
        }}
        testID="share-draft"
      />
      {error && <AppText accessibilityLiveRegion="polite">{t('journey.connect.error')}</AppText>}
      <Button variant="secondary" label={t('journey.tried')} onPress={onFinish} testID="tried" />
    </>
  );
}

function SortThought({ onFinish }: ExerciseProps) {
  const { t } = useTranslation();
  const fields = ['fact', 'guess', 'next'] as const;
  const [notes, setNotes] = useState({ fact: '', guess: '', next: '' });
  const [index, setIndex] = useState(0);
  const field = fields[index];
  return (
    <>
      <AppText tone="muted">{t('journey.reflect.private')}</AppText>
      {field ? (
        <Card>
          <TextField
            key={field}
            label={t(`journey.reflect.${field}`)}
            hint={t(`journey.reflect.${field}Hint`)}
            value={notes[field]}
            onChangeText={(text) => setNotes({ ...notes, [field]: text })}
            multiline
            maxLength={300}
            testID={`note-input-${field}`}
          />
          <Button label={t('common.next')} onPress={() => setIndex(index + 1)} testID="note-next" />
        </Card>
      ) : (
        <>
          {fields.map((name) => notes[name].trim() ? (
            <Card key={name}>
              <AppText variant="label">{t(`journey.reflect.${name}`)}</AppText>
              <AppText>{notes[name]}</AppText>
            </Card>
          ) : null)}
          <Button label={t('journey.tried')} onPress={onFinish} testID="tried" />
        </>
      )}
      {index > 0 && <Button variant="quiet" label={t('common.back')} onPress={() => setIndex(index - 1)} />}
    </>
  );
}

function Focus({ onFinish }: ExerciseProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [started, setStarted] = useState<number | null>(null);
  const [minutes, setMinutes] = useState('2');
  const total = Number(minutes) * 60;
  const elapsed = useElapsed(started, total);
  const left = Math.max(0, total - elapsed);
  return (
    <Card>
      {started === null ? (
        <>
          <AppText>{t('journey.focus.prompt')}</AppText>
          <ChoiceChips
            label={t('practice.quiet.length')}
            options={['1', '2', '5'].map((value) => ({ value, label: t('today.minutes', { count: Number(value) }) }))}
            value={minutes}
            onChange={setMinutes}
          />
          <Button label={t('journey.focus.start')} onPress={() => setStarted(timestamp())} testID="focus-start" />
        </>
      ) : (
        <>
          <AppText variant="title" testID="focus-clock">{clockText(left)}</AppText>
          <View style={{ height: spacing.sm, backgroundColor: colors.surfaceMuted }}>
            <View style={{ height: spacing.sm, width: `${100 * (1 - left / total)}%`, backgroundColor: colors.primary }} />
          </View>
          <AppText accessibilityLiveRegion="polite">{t(left ? 'journey.focus.away' : 'journey.focus.done')}</AppText>
          <Button label={t('journey.tried')} onPress={onFinish} testID="tried" />
        </>
      )}
    </Card>
  );
}

const CUES = ['bored', 'waiting', 'bed'] as const;
const OPTIONS = ['one', 'two', 'three'] as const;

function ChooseAction({ id, onFinish }: ExerciseProps & { id: 'tiny' | 'scroll' }) {
  const db = useDb();
  const { t } = useTranslation();
  const [cue, setCue] = useState<(typeof CUES)[number] | null>(null);
  const [choice, setChoice] = useState<(typeof OPTIONS)[number] | null>(null);
  const [save, setSave] = useState<'idle' | 'saving' | 'added' | 'error'>('idle');
  const action = choice ? t(`journey.${id}.${choice}`) : '';
  const title = cue ? t('journey.scroll.plan', { cue: t(`journey.scroll.${cue}`), action }) : action;

  const add = async () => {
    setSave('saving');
    try {
      await createAction(db, { title, repeatRule: { type: 'once', date: today() } });
      bumpData();
      setSave('added');
    } catch {
      setSave('error');
    }
  };

  if (id === 'scroll' && !cue) {
    return (
      <>
        <AppText>{t('journey.scroll.trigger')}</AppText>
        {CUES.map((key) => (
          <Button key={key} variant="secondary" label={t(`journey.scroll.${key}`)}
            onPress={() => setCue(key)} testID={`cue-${key}`} />
        ))}
      </>
    );
  }
  if (!choice) {
    return (
      <>
        <AppText>{t(`journey.${id}.prompt`)}</AppText>
        {OPTIONS.map((key) => (
          <Button key={key} variant="secondary" label={t(`journey.${id}.${key}`)}
            onPress={() => setChoice(key)} testID={`choice-${key}`} />
        ))}
        {cue && <Button variant="quiet" label={t('common.back')} onPress={() => setCue(null)} />}
      </>
    );
  }
  return (
    <Card>
      <AppText variant="heading" accessibilityLiveRegion="polite">{title}</AppText>
      <Button label={t('journey.tried')} onPress={onFinish} disabled={save === 'saving'} testID="tried" />
      {save === 'added' ? (
        <AppText accessibilityLiveRegion="polite">{t('learn.added')}</AppText>
      ) : (
        <>
          <Button variant="secondary" label={t('learn.addToDay')} disabled={save === 'saving'} onPress={() => void add()} testID="activity-add" />
          <Button variant="quiet" label={t('common.back')} disabled={save === 'saving'} onPress={() => { setSave('idle'); setChoice(null); }} />
        </>
      )}
      {save === 'error' && <AppText accessibilityLiveRegion="polite">{t('common.saveFailed')}</AppText>}
    </Card>
  );
}
