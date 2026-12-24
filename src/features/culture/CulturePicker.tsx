import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { MultiChips } from '@/components/MultiChips';
import { useDb } from '@/db/DbContext';
import { bumpData } from '@/db/useDbQuery';
import { saveCulturePacks } from '@/features/profile/repo';
import { useProfile } from '@/features/profile/store';
import { useLanguage } from '@/lib/i18n/useLanguage';

import { visiblePacks } from './packs';

/** Choose any packs, or none. With `save`, each change is stored at once; onboarding saves at the end instead. */
export function CulturePicker({ save }: { save: boolean }) {
  const db = useDb();
  const { t } = useTranslation();
  const language = useLanguage();
  const values = useProfile((state) => state.culturePacks);
  const [failed, setFailed] = useState(false);
  const packs = visiblePacks();

  const change = (next: string[]) => {
    useProfile.setState({ culturePacks: next });
    if (!save) return;
    saveCulturePacks(db, next).then(
      () => {
        setFailed(false);
        bumpData();
      },
      () => setFailed(true),
    );
  };

  return (
    <>
      <MultiChips
        label={t('culture.choose')}
        options={packs.map((pack) => ({ value: pack.id, label: pack.title[language] }))}
        values={values}
        onChange={change}
      />
      {packs.some((pack) => pack.contains_faith) ? (
        <AppText variant="caption" tone="muted">
          {t('culture.faithNote', { packs: packs.filter((pack) => pack.contains_faith).map((pack) => pack.title[language]).join(', ') })}
        </AppText>
      ) : null}
      {failed ? <AppText variant="bodyStrong">{t('common.saveFailed')}</AppText> : null}
    </>
  );
}
