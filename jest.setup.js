/* eslint-env jest */
// Expo's native modules do not exist under Jest. Give the few the app relies on
// a real, in-memory behaviour so tests exercise the app's own code.

jest.mock('expo-crypto', () => {
  const crypto = require('node:crypto');
  return {
    randomUUID: () => crypto.randomUUID(),
    getRandomBytes: (count) => new Uint8Array(crypto.randomBytes(count)),
  };
});

jest.mock('expo-secure-store', () => {
  const store = new Map();
  return {
    getItemAsync: async (key) => (store.has(key) ? store.get(key) : null),
    setItemAsync: async (key, value) => {
      store.set(key, value);
    },
    deleteItemAsync: async (key) => {
      store.delete(key);
    },
  };
});
