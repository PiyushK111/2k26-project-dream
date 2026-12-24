import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EndScreen } from '@/components/EndScreen';
import { Screen } from '@/components/Screen';
import { useDb } from '@/db/DbContext';
import { bumpData } from '@/db/useDbQuery';
import { createAction } from '@/features/plan/repo';
import { today } from '@/lib/dates';
import { shuffle } from '@/lib/shuffle';

const IDEAS = ['thank', 'listen', 'message', 'help', 'water', 'neighbour', 'praise', 'elder'] as const;

export function KindnessQuest({ onDone }: { onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const [ideas] = useState(() => shuffle(IDEAS));
  const [index, setIndex] = useState(0);
  const [added, setAdded] = useState(false);
  const [failed, setFailed] = useState(false);
  const idea = t(`practice.kindness.ideas.${ideas[index % ideas.length] ?? 'thank'}`);

  if (added) return <EndScreen title={idea} body={t('practice.kindness.added')} onDone={onDone} />;

  const add = async () => {
    try {
      await createAction(db, { title: idea, repeatRule: { type: 'once', date: today() } });
      bumpData();
      setAdded(true);
    } catch {
      setFailed(true);
    }
  };

  return (
    <Screen>
      <AppText>{t('practice.kindness.intro')}</AppText>
      <Card>
        <AppText variant="heading" accessibilityLiveRegion="polite" testID="kindness-idea">
          {idea}
        </AppText>
      </Card>
      {failed ? <AppText variant="bodyStrong">{t('common.saveFailed')}</AppText> : null}
      <Button label={t('practice.kindness.add')} onPress={() => void add()} testID="kindness-add" />
      <Button variant="quiet" label={t('practice.kindness.another')} onPress={() => setIndex(index + 1)} testID="kindness-another" />
    </Screen>
  );
}
