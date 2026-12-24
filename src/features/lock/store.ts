import * as LocalAuthentication from 'expo-local-authentication';
import { create } from 'zustand';

/** Uses the phone's own fingerprint, face or PIN. The app never sees or stores any of them. */
export const useLock = create<{ enabled: boolean; locked: boolean }>(() => ({ enabled: false, locked: false }));

export type UnlockResult = 'ok' | 'cancelled' | 'unavailable';

export async function askToUnlock(promptMessage: string): Promise<UnlockResult> {
  if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) return 'unavailable';
  const result = await LocalAuthentication.authenticateAsync({ promptMessage, disableDeviceFallback: false });
  return result.success ? 'ok' : 'cancelled';
}
