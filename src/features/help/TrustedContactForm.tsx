import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { FormTextField } from '@/components/TextField';
import { spacing } from '@/theme';

import {
  removeTrustedContact,
  saveTrustedContact,
  trustedContactSchema,
  useTrustedContact,
  type TrustedContact,
} from './trustedContact';

/** Add, change or remove the trusted person. Used in onboarding and in Settings. */
export function TrustedContactForm({ onSaved }: { onSaved?: () => void }) {
  const { t } = useTranslation();
  const existing = useTrustedContact((state) => state.contact);
  const [failed, setFailed] = useState(false);
  const { control, handleSubmit, reset } = useForm<TrustedContact>({
    resolver: zodResolver(trustedContactSchema),
    defaultValues: existing ?? { name: '', phone: '' },
  });

  const save = handleSubmit(async (values) => {
    try {
      await saveTrustedContact(values);
      setFailed(false);
      onSaved?.();
    } catch {
      setFailed(true);
    }
  });

  const remove = async () => {
    try {
      await removeTrustedContact();
      reset({ name: '', phone: '' });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <FormTextField control={control} name="name" label={t('trusted.name')} maxLength={40} testID="trusted-name" />
      <FormTextField
        control={control}
        name="phone"
        label={t('trusted.phone')}
        keyboardType="phone-pad"
        maxLength={20}
        testID="trusted-phone"
      />
      {failed ? <AppText variant="bodyStrong">{t('common.saveFailed')}</AppText> : null}
      <Button label={t('common.save')} onPress={() => void save()} testID="trusted-save" />
      {existing ? <Button variant="quiet" label={t('trusted.remove')} onPress={() => void remove()} testID="trusted-remove" /> : null}
    </View>
  );
}
