import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useDb } from '@/db/DbContext';
import { useLanguage } from '@/lib/i18n/useLanguage';
import { PRIVACY_URL } from '@/lib/features';
import { getSupabase } from '@/lib/supabase/client';

import { deleteEverything, exportMyData } from './myData';
import { OtherAccountError, signOut, syncNow, turnBackupOff, turnBackupOn, useAccount } from './store';

type Problem = 'failed' | 'badEmail' | 'badCode' | 'otherAccount' | 'needsConnection' | null;

export function AccountScreen({ onDeleted }: { onDeleted: () => void }) {
  const { t } = useTranslation();
  const userId = useAccount((state) => state.userId);
  const configured = getSupabase() !== null;
  return (
    <Screen>
      {!configured ? (
        <Card>
          <AppText>{t('account.notSetUp')}</AppText>
        </Card>
      ) : userId ? (
        <Backup />
      ) : (
        <SignIn />
      )}
      <MyData onDeleted={onDeleted} />
      {PRIVACY_URL ? (
        <Button variant="quiet" label={t('account.privacyPolicy')} onPress={() => void Linking.openURL(PRIVACY_URL ?? '').catch(() => undefined)} testID="privacy-policy" />
      ) : null}
    </Screen>
  );
}

function ProblemText({ problem }: { problem: Problem }) {
  const { t } = useTranslation();
  if (!problem) return null;
  return (
    <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
      {t(`account.problem.${problem}`)}
    </AppText>
  );
}

function SignIn() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const address = email.trim().toLowerCase();

  const run = async (task: () => Promise<Problem>) => {
    setBusy(true);
    setProblem(await task().catch((): Problem => 'needsConnection'));
    setBusy(false);
  };

  const send = () => {
    if (!/^\S+@\S+\.\S+$/.test(address)) return setProblem('badEmail');
    void run(async () => {
      const result = await getSupabase()?.auth.signInWithOtp({ email: address, options: { shouldCreateUser: true } });
      if (!result || result.error) return 'needsConnection';
      setSent(true);
      return null;
    });
  };

  const verify = () =>
    run(async () => {
      const result = await getSupabase()?.auth.verifyOtp({ email: address, token: code.trim(), type: 'email' });
      return !result || result.error ? 'badCode' : null;
    });

  return (
    <Card>
      <AppText variant="heading">{t('account.signIn')}</AppText>
      <AppText>{t('account.signInBody')}</AppText>
      {!sent ? (
        <>
          <TextField label={t('account.email')} value={email} onChangeText={setEmail} keyboardType="email-address" maxLength={254} testID="account-email" />
          <Button label={t('account.sendCode')} onPress={send} disabled={busy} testID="account-send" />
        </>
      ) : (
        <>
          <AppText>{t('account.codeSent', { email: address })}</AppText>
          <TextField label={t('account.code')} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={10} testID="account-code" />
          <Button label={t('account.confirmCode')} onPress={() => void verify()} disabled={busy} testID="account-verify" />
          <Button variant="quiet" label={t('account.changeEmail')} onPress={() => setSent(false)} />
        </>
      )}
      <ProblemText problem={problem} />
    </Card>
  );
}

function Backup() {
  const db = useDb();
  const { t } = useTranslation();
  const language = useLanguage();
  const { email, backupOn, status, lastSyncedAt } = useAccount();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await task();
      setAsking(false);
    } catch (error) {
      setProblem(error instanceof OtherAccountError ? 'otherAccount' : 'needsConnection');
    }
    setBusy(false);
  };

  return (
    <Card>
      <AppText variant="heading">{t('account.backup')}</AppText>
      <AppText tone="muted">{t('account.signedInAs', { email })}</AppText>
      {backupOn ? (
        <>
          <AppText accessibilityLiveRegion="polite">
            {status === 'syncing'
              ? t('account.syncing')
              : status === 'failed'
                ? t('account.syncFailed')
                : lastSyncedAt
                  ? t('account.lastSynced', {
                      time: new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(lastSyncedAt)),
                    })
                  : t('account.backupOn')}
          </AppText>
          <Button variant="secondary" label={t('account.syncNow')} onPress={() => void syncNow(db)} disabled={busy || status === 'syncing'} testID="account-sync" />
          {asking ? (
            <>
              <AppText>{t('account.turnOffBody')}</AppText>
              <Button label={t('account.turnOffConfirm')} onPress={() => void run(() => turnBackupOff(db))} disabled={busy} testID="account-off-confirm" />
              <Button variant="quiet" label={t('account.keep')} onPress={() => setAsking(false)} />
            </>
          ) : (
            <Button variant="quiet" label={t('account.turnOff')} onPress={() => setAsking(true)} testID="account-off" />
          )}
        </>
      ) : (
        <>
          <AppText variant="bodyStrong">{t('account.consentTitle')}</AppText>
          <AppText>{t('account.consentWhat')}</AppText>
          <AppText>{t('account.consentHow')}</AppText>
          <AppText>{t('account.consentNever')}</AppText>
          <Button label={t('account.consentYes')} onPress={() => void run(() => turnBackupOn(db))} disabled={busy} testID="account-consent" />
        </>
      )}
      <ProblemText problem={problem} />
      <Button variant="quiet" label={t('account.signOut')} onPress={() => void run(signOut)} disabled={busy} testID="account-sign-out" />
      <AppText variant="caption" tone="muted">
        {t('account.signOutNote')}
      </AppText>
    </Card>
  );
}

function MyData({ onDeleted }: { onDeleted: () => void }) {
  const db = useDb();
  const { t } = useTranslation();
  const signedIn = useAccount((state) => state.userId !== null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await task();
    } catch {
      setProblem(signedIn ? 'needsConnection' : 'failed');
    }
    setBusy(false);
  };

  return (
    <Card>
      <AppText variant="heading">{t('account.myData')}</AppText>
      <AppText>{t('account.exportBody')}</AppText>
      <Button variant="secondary" label={t('account.export')} onPress={() => void run(() => exportMyData(db))} disabled={busy} testID="account-export" />
      {asking ? (
        <>
          <AppText variant="bodyStrong">{t(signedIn ? 'account.deleteBodySignedIn' : 'account.deleteBodyGuest')}</AppText>
          <Button
            label={t('account.deleteConfirm')}
            onPress={() =>
              void run(async () => {
                await deleteEverything(db);
                onDeleted();
              })
            }
            disabled={busy}
            testID="account-delete-confirm"
          />
          <Button variant="quiet" label={t('account.keep')} onPress={() => setAsking(false)} testID="account-delete-cancel" />
        </>
      ) : (
        <Button variant="quiet" label={t(signedIn ? 'account.deleteAccount' : 'account.deleteGuest')} onPress={() => setAsking(true)} testID="account-delete" />
      )}
      <ProblemText problem={problem} />
    </Card>
  );
}
