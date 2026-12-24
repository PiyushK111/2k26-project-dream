import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';

const STEPS = ['grounding.see', 'grounding.touch', 'grounding.hear', 'grounding.smell', 'grounding.taste'] as const;

/** The 5-4-3-2-1 senses exercise: five steps, then a clear end. */
export function GroundingScreen({ onClose, closeLabel }: { onClose: () => void; closeLabel?: string }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const step = STEPS[index];

  if (step === undefined) {
    return (
      <Screen>
        <AppText variant="title">{t('grounding.doneTitle')}</AppText>
        <AppText>{t('grounding.doneBody')}</AppText>
        <Button label={closeLabel ?? t('breathe.backToHelp')} onPress={onClose} testID="grounding-close" />
      </Screen>
    );
  }

  return (
    <Screen>
      {index === 0 ? <AppText tone="muted">{t('grounding.intro')}</AppText> : null}
      <AppText variant="caption" tone="muted">
        {t('grounding.stepOf', { current: index + 1, total: STEPS.length })}
      </AppText>
      <AppText variant="heading" accessibilityLiveRegion="polite">
        {t(step)}
      </AppText>
      <Button label={t('common.next')} onPress={() => setIndex(index + 1)} testID="grounding-next" />
    </Screen>
  );
}
