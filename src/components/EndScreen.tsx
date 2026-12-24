import { useTranslation } from 'react-i18next';

import { AppText } from './AppText';
import { Button } from './Button';
import { Screen } from './Screen';

interface Props {
  title: string;
  body: string;
  onDone: () => void;
  /** Leave out once the person has already replayed: one replay prompt at most. */
  onReplay?: () => void;
}

/** The clear ending every game and practice shares. */
export function EndScreen({ title, body, onDone, onReplay }: Props) {
  const { t } = useTranslation();
  return (
    <Screen>
      <AppText variant="title" accessibilityLiveRegion="polite">
        {title}
      </AppText>
      <AppText>{body}</AppText>
      <Button label={t('practice.done')} onPress={onDone} testID="end-done" />
      {onReplay ? <Button variant="quiet" label={t('practice.again')} onPress={onReplay} testID="end-again" /> : null}
    </Screen>
  );
}
