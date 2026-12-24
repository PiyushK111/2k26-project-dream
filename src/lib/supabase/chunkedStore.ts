import * as SecureStore from 'expo-secure-store';

/**
 * Keeps the sign-in session in the phone's keystore. Some keystores refuse
 * values over about 2 KB, and a session is longer than that, so it is split up.
 */
const SIZE = 1800;
const safe = (key: string) => key.replace(/[^\w.-]/g, '_');

export const chunkedStore = {
  async getItem(key: string): Promise<string | null> {
    const count = Number(await SecureStore.getItemAsync(`${safe(key)}.count`));
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${safe(key)}.${i}`)));
    if (parts.some((part) => part === null)) return null;
    try {
      return decodeURIComponent(parts.join(''));
    } catch {
      return null; // half-written; the person signs in again
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    const text = encodeURIComponent(value);
    const before = Number(await SecureStore.getItemAsync(`${safe(key)}.count`));
    const count = Math.ceil(text.length / SIZE);
    for (let i = 0; i < count; i += 1) await SecureStore.setItemAsync(`${safe(key)}.${i}`, text.slice(i * SIZE, (i + 1) * SIZE));
    await SecureStore.setItemAsync(`${safe(key)}.count`, String(count));
    for (let i = count; i < before; i += 1) await SecureStore.deleteItemAsync(`${safe(key)}.${i}`);
  },
  async removeItem(key: string): Promise<void> {
    const count = Number(await SecureStore.getItemAsync(`${safe(key)}.count`));
    await SecureStore.deleteItemAsync(`${safe(key)}.count`);
    for (let i = 0; i < count; i += 1) await SecureStore.deleteItemAsync(`${safe(key)}.${i}`);
  },
};
