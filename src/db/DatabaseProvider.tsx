import { SQLiteProvider, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState, type ReactNode } from 'react';

import { getCulturePacks, getFaithPractice, getProfile } from '@/features/profile/repo';
import { useProfile, useSession } from '@/features/profile/store';
import { useLock } from '@/features/lock/store';
import { recordOpen } from '@/features/today/repo';
import { today } from '@/lib/dates';
import { setSettingsPersister, useSettings } from '@/lib/settings';

import { DbProvider } from './DbContext';
import { DATABASE_NAME, initializeDatabase } from './init';
import { getAllSettings, getSetting, setSetting } from './settingsRepo';

async function onInit(db: SQLiteDatabase): Promise<void> {
  await initializeDatabase(db);
  useSettings.getState().hydrate(await getAllSettings(db));
  setSettingsPersister((key, value) => setSetting(db, key, value));

  const lockOn = (await getSetting(db, 'app_lock')) === '1';
  useLock.setState({ enabled: lockOn, locked: lockOn });

  const profile = await getProfile(db);
  useProfile.setState({ ...profile, faithPractice: await getFaithPractice(db), culturePacks: await getCulturePacks(db) });
  if (profile.onboardingDone) useSession.setState({ returnGapDays: await recordOpen(db, today()) });
}

/** Hands the opened database to the app through its own small interface. */
function Bridge({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  return <DbProvider db={db}>{children}</DbProvider>;
}

interface Props {
  children: ReactNode;
  /** Shown instead of the app if the database cannot be opened. Must not need the database. */
  fallback: ReactNode;
}

export function DatabaseProvider({ children, fallback }: Props) {
  const [failed, setFailed] = useState(false);

  const onError = useCallback((error: Error) => {
    if (__DEV__) console.warn('Local database could not be opened:', error.message);
    setSettingsPersister(null);
    setFailed(true);
  }, []);

  if (failed) return <>{fallback}</>;

  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={onInit} onError={onError}>
      <Bridge>{children}</Bridge>
    </SQLiteProvider>
  );
}
