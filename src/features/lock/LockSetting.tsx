import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ChoiceChips } from '@/components/ChoiceChips';
import { useDb } from '@/db/DbContext';
import { setSetting } from '@/db/settingsRepo';
import { spacing } from '@/theme';

import { askToUnlock, useLock } from './store';

export function LockSetting() {
  const db = useDb();
  const { t } = useTranslation();
  const enabled = useLock((state) => state.enabled);
  const [problem, setProblem] = useState<'unavailable' | 'failed' | null>(null);

  const change = async (on: boolean) => {
    if (on === enabled) return;
    try {
      const result = await askToUnlock(t('lock.prompt'));
      if (result === 'unavailable' && on) return setProblem('unavailable');
      if (result === 'cancelled') return;
      await setSetting(db, 'app_lock', on ? '1' : '0');
      useLock.setState({ enabled: on });
      setProblem(null);
    } catch {
      setProblem('failed');
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="heading">{t('lock.setting')}</AppText>
      <AppText variant="caption" tone="muted">
        {t('lock.settingBody')}
      </AppText>
      <ChoiceChips label={t('lock.setting')} options={[{ value: 'off', label: t('lock.off') }, { value: 'on', label: t('lock.on') }]} value={enabled ? 'on' : 'off'} onChange={(value) => void change(value === 'on')} />
      {problem ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
          {t(problem === 'unavailable' ? 'lock.unavailable' : 'common.saveFailed')}
        </AppText>
      ) : null}
    </View>
  );
}
