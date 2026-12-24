import * as Crypto from 'expo-crypto';

/** UUID v4 made on the device, so records can be created offline. */
export function newId(): string {
  return Crypto.randomUUID();
}
