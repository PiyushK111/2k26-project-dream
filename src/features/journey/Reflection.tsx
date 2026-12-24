import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { useDb } from '@/db/DbContext';
import { bumpData } from '@/db/useDbQuery';

import { recordAttempt, type Feedback } from './repo';

export function Reflection({ id, lessonId, onDone }: { id: string; lessonId?: string; onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const [status, setStatus] = useState<'idle' | 'saving' | 'error' | Feedback>('idle');

  const finish = async (feedback: Feedback) => {
    setStatus('saving');
    try {
      await recordAttempt(db, id, feedback, lessonId);
      bumpData();
      setStatus(feedback);
    } catch {
      setStatus('error');
    }
  };

  if (status === 'helped' || status === 'notHelpful' || status === 'skip') {
    return (
      <Screen>
        <AppText variant="title" accessibilityLiveRegion="polite">{t(`journey.reply.${status}`)}</AppText>
        <Button label={t('common.close')} onPress={onDone} testID="activity-close" />
      </Screen>
    );
  }
  return (
    <Screen>
      <AppText variant="title">{t('journey.helpful')}</AppText>
      <Card>
        <AppText tone="muted">{t('journey.privacy')}</AppText>
        {(['helped', 'notHelpful', 'skip'] as const).map((option) => (
          <Button
            key={option}
            label={t(`journey.feedback.${option}`)}
            variant={option === 'skip' ? 'quiet' : 'secondary'}
            disabled={status === 'saving'}
            onPress={() => void finish(option)}
            testID={`feedback-${option}`}
          />
        ))}
        {status === 'error' ? <AppText accessibilityLiveRegion="polite">{t('common.saveFailed')}</AppText> : null}
      </Card>
    </Screen>
  );
}
