import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EndScreen } from '@/components/EndScreen';
import { Screen } from '@/components/Screen';
import { useDb } from '@/db/DbContext';
import { bumpData } from '@/db/useDbQuery';
import { makeQuiz, type CulturePack } from '@/features/culture/packs';
import { recordGame } from '@/features/practice/repo';
import { useLanguage } from '@/lib/i18n/useLanguage';
import { timestamp } from '@/lib/useElapsed';

/** Five questions from the packs the person chose. Every answer is explained; none is scolded. */
export function CultureQuiz({ packs, onDone }: { packs: readonly CulturePack[]; onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const language = useLanguage();
  const [rounds, setRounds] = useState(() => makeQuiz(packs));
  const [startedAt, setStartedAt] = useState(timestamp);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [known, setKnown] = useState(0);
  const [replayed, setReplayed] = useState(false);
  const round = rounds[index];

  if (!round) {
    return (
      <EndScreen
        title={t('practice.cultureQuiz.doneTitle')}
        body={t('practice.cultureQuiz.doneBody', { known, total: rounds.length })}
        onDone={onDone}
        onReplay={
          replayed
            ? undefined
            : () => {
                setReplayed(true);
                setRounds(makeQuiz(packs));
                setStartedAt(timestamp());
                setIndex(0);
                setKnown(0);
              }
        }
      />
    );
  }

  const pick = (option: number) => {
    setPicked(option);
    if (round.options[option]?.right) setKnown(known + 1);
  };
  const next = () => {
    setPicked(null);
    setIndex(index + 1);
    if (index + 1 === rounds.length) {
      recordGame(db, 'culture_quiz', (timestamp() - startedAt) / 1000, { known, total: rounds.length }).then(bumpData, () => undefined);
    }
  };
  const answer = round.options.find((option) => option.right);

  return (
    <Screen>
      <AppText variant="caption" tone="muted">
        {t('practice.cultureQuiz.count', { number: index + 1, total: rounds.length })}
      </AppText>
      <AppText variant="heading" accessibilityLiveRegion="polite">
        {round.question[language]}
      </AppText>
      {picked === null ? (
        round.options.map((option, i) => (
          <Button
            key={option.text.en}
            variant="secondary"
            label={option.text[language]}
            onPress={() => pick(i)}
            testID={option.right ? 'quiz-right' : `quiz-other-${i}`}
          />
        ))
      ) : (
        <>
          <Card accessibilityLiveRegion="polite">
            <AppText variant="bodyStrong">{t(round.options[picked]?.right ? 'practice.cultureQuiz.yes' : 'practice.cultureQuiz.other')}</AppText>
            <AppText variant="heading">{answer?.text[language]}</AppText>
            <AppText>{round.why[language]}</AppText>
          </Card>
          <Button label={t('common.continue')} onPress={next} testID="quiz-next" />
        </>
      )}
    </Screen>
  );
}
