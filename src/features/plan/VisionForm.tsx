import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { MultiChips } from '@/components/MultiChips';
import { Screen } from '@/components/Screen';
import { FormTextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { bumpData, useDbQuery } from '@/db/useDbQuery';
import { useProfile } from '@/features/profile/store';
import { requiredText } from '@/lib/validation';

import { getVision, saveVision } from './repo';
import { lifeAreasFor, type LifeArea, type Vision } from './types';

const schema = z.object({ statement: requiredText(300) });
type Values = z.infer<typeof schema>;

export function VisionForm({ onDone }: { onDone: () => void }) {
  const { data } = useDbQuery('vision', getVision);
  if (data === undefined) return <Screen>{null}</Screen>;
  return <Form initial={data} onDone={onDone} />;
}

function Form({ initial, onDone }: { initial: Vision | null; onDone: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const faithPractice = useProfile((state) => state.faithPractice);
  const [areas, setAreas] = useState<LifeArea[]>(initial?.lifeAreas ?? []);
  const [failed, setFailed] = useState(false);
  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { statement: initial?.statement ?? '' },
  });

  const save = handleSubmit(async ({ statement }) => {
    try {
      await saveVision(db, { statement, lifeAreas: areas });
      bumpData();
      onDone();
    } catch {
      setFailed(true);
    }
  });

  return (
    <Screen>
      <FormTextField
        control={control}
        name="statement"
        label={t('plan.visionForm.label')}
        hint={t('plan.visionForm.hint')}
        multiline
        maxLength={300}
        testID="vision-statement"
      />
      <AppText variant="label">{t('plan.visionForm.areas')}</AppText>
      <MultiChips
        label={t('plan.visionForm.areas')}
        options={lifeAreasFor(faithPractice).map((area) => ({ value: area, label: t(`plan.areas.${area}`) }))}
        values={areas}
        onChange={setAreas}
      />
      {failed ? <AppText variant="bodyStrong">{t('common.saveFailed')}</AppText> : null}
      <Button label={t('common.save')} onPress={() => void save()} testID="vision-save" />
    </Screen>
  );
}
