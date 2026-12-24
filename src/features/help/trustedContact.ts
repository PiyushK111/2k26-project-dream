import * as SecureStore from 'expo-secure-store';
import { z } from 'zod';
import { create } from 'zustand';

/**
 * The trusted contact lives in the phone's keystore only. It is not in the
 * database, so it is never synced and Help can show it without the database.
 */
const KEY = 'uday.trusted_contact.v1';

export const trustedContactSchema = z.object({
  name: z.string().trim().min(1, 'required').max(40, 'tooLong'),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 ()-]{3,19}$/, 'invalidPhone'),
});

export type TrustedContact = z.infer<typeof trustedContactSchema>;

export const useTrustedContact = create<{ contact: TrustedContact | null }>(() => ({ contact: null }));

/** Strips spaces and punctuation so the number can go in a tel: link. */
export function dialable(phone: string): string {
  return phone.replace(/[^0-9+]/g, '');
}

export async function loadTrustedContact(): Promise<void> {
  try {
    const stored = await SecureStore.getItemAsync(KEY);
    const parsed = stored ? trustedContactSchema.safeParse(JSON.parse(stored)) : null;
    useTrustedContact.setState({ contact: parsed?.success ? parsed.data : null });
  } catch {
    useTrustedContact.setState({ contact: null });
  }
}

export async function saveTrustedContact(input: TrustedContact): Promise<void> {
  const contact = trustedContactSchema.parse(input);
  await SecureStore.setItemAsync(KEY, JSON.stringify(contact));
  useTrustedContact.setState({ contact });
}

export async function removeTrustedContact(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
  useTrustedContact.setState({ contact: null });
}
