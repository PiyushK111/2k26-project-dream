import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useDb } from '@/db/DbContext';
import { bumpData } from '@/db/useDbQuery';
import { BreatheScreen } from '@/features/help/BreatheScreen';
import { BREATH_PATTERNS, breathTotalSeconds, type BreathPatternId } from '@/features/help/breathing';

import { recordPractice } from './repo';

export function BreathePractice({ onDone }: { onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const [pattern, setPattern] = useState<BreathPatternId | null>(null);
  if (pattern) {
    return (
      <BreatheScreen
        patternId={pattern}
        closeLabel={t('practice.done')}
        onClose={onDone}
        onComplete={() => {
          recordPractice(db, 'breathe', breathTotalSeconds(BREATH_PATTERNS[pattern])).then(bumpData, () => undefined);
        }}
      />
    );
  }
  return (
    <Screen>
      <AppText variant="heading">{t('practice.breathe.choose')}</AppText>
      <Button label={t('practice.breathe.calm')} onPress={() => setPattern('calm')} testID="pattern-calm" />
      <Button variant="secondary" label={t('practice.breathe.box')} onPress={() => setPattern('box')} testID="pattern-box" />
      <AppText variant="caption" tone="muted">
        {t('practice.breathe.comfort')}
      </AppText>
    </Screen>
  );
}
