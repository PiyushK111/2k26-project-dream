import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { useDbQuery } from '@/db/useDbQuery';

import { SAFETY_FIELDS, getSafetyPlan, saveSafetyPlan, type SafetyPlan } from './plan';

export function SafetyPlanScreen({ onDone }: { onDone: () => void }) {
  const { data } = useDbQuery('safety-plan', getSafetyPlan);
  if (!data) return <Screen>{null}</Screen>;
  return <Form initial={data} onDone={onDone} />;
}

function Form({ initial, onDone }: { initial: SafetyPlan; onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const [plan, setPlan] = useState(initial);
  const [failed, setFailed] = useState(false);
  return (
    <Screen>
      <AppText>{t('safety.intro')}</AppText>
      {SAFETY_FIELDS.map((name) => (
        <TextField
          key={name}
          label={t(`safety.${name}`)}
          hint={t(`safety.${name}Hint`)}
          value={plan[name]}
          onChangeText={(value) => setPlan({ ...plan, [name]: value })}
          multiline
          maxLength={1000}
          testID={`safety-${name}`}
        />
      ))}
      {failed ? <AppText variant="bodyStrong">{t('common.saveFailed')}</AppText> : null}
      <Button label={t('common.save')} onPress={() => saveSafetyPlan(db, plan).then(onDone, () => setFailed(true))} testID="safety-save" />
    </Screen>
  );
}
