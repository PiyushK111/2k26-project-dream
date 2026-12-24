import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const KEY_NAME = 'uday.db.key.v1';
const HEX_256 = /^[0-9a-f]{64}$/;

/**
 * The 256-bit database key, kept in the platform keystore. It is created once
 * and never logged. A stored key that looks wrong is never replaced, because
 * replacing it would make an existing encrypted database unreadable.
 */
export async function getOrCreateDbKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(KEY_NAME);
  if (existing !== null) {
    if (!HEX_256.test(existing)) throw new Error('Stored database key is not valid');
    return existing;
  }
  const bytes = Crypto.getRandomBytes(32);
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY_NAME, key);
  return key;
}
