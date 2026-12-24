import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { STEPS, type Activity } from '@/features/journey/repo';
import { spacing, useTheme } from '@/theme';

interface Props {
  suggestion: Activity | null;
  helped: boolean;
  onOpen: (id: Activity) => void;
  onBreathe: () => void;
  onUrge: () => void;
}

export function NextStep({ suggestion, helped, onOpen, onBreathe, onUrge }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  return (
    <Card style={{ borderColor: colors.primary }}>
      <View style={styles.row}>
        <AppText variant="heading" style={styles.heading}>{t('journey.need')}</AppText>
        <View style={[styles.horizon, { borderColor: colors.primary }]}>
          <View style={[styles.sun, { backgroundColor: colors.sunrise }]} />
        </View>
      </View>
      {helped && <AppText variant="caption" tone="muted">{t('journey.helpedBefore')}</AppText>}
      {suggestion && (
        <Button label={t(`journey.${suggestion}.title`)} onPress={() => onOpen(suggestion)} testID={`start-${suggestion}`} />
      )}
      <View style={styles.row}>
        <Button style={styles.option} variant="secondary" label={t('journey.urge')} onPress={onUrge} testID="quick-urge" />
        <Button style={styles.option} variant="quiet" label={t(expanded ? 'journey.less' : 'journey.more')}
          onPress={() => setExpanded(!expanded)} testID="toggle-activities" />
      </View>
      {expanded && STEPS.filter((id) => id !== suggestion).map((id) => (
        <Button key={id} variant="secondary" label={t(`journey.${id}.title`)} onPress={() => onOpen(id)} testID={`start-${id}`} />
      ))}
      {(expanded || !suggestion) && (
        <Button label={t('today.suggestionBreathe')} variant="secondary" onPress={onBreathe} testID="suggestion" />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  heading: { flex: 1 },
  option: { flexGrow: 1, flexBasis: 120, paddingHorizontal: spacing.sm },
  horizon: { width: 48, height: 20, borderBottomWidth: 2, alignItems: 'center', overflow: 'hidden' },
  sun: { width: 32, height: 32, borderRadius: 16 },
});
