import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { useTheme } from '@/theme';

export function DoctorWarning() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Card testID="doctor-warning" style={{ borderColor: colors.sunriseText, borderWidth: 2 }}>
      <AppText variant="bodyStrong">{t('recovery.warningTitle')}</AppText>
      <AppText>{t('recovery.warningBody')}</AppText>
    </Card>
  );
}
