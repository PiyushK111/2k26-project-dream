import { useTranslation } from 'react-i18next';

/** The same words the server accepts. People choose from these, so a nickname cannot hold a real name. */
export const ADJECTIVES = ['calm', 'kind', 'quiet', 'brave', 'gentle', 'bright', 'steady', 'warm', 'patient', 'hopeful'] as const;
export const NOUNS = ['river', 'sparrow', 'mango', 'lantern', 'hill', 'cloud', 'banyan', 'lotus', 'monsoon', 'kite'] as const;
export const AVATARS = { sun: '☀️', leaf: '🍃', river: '🌊', hill: '⛰️', bird: '🐦', lamp: '🪔', moon: '🌙', tree: '🌳', cloud: '☁️', boat: '⛵', flower: '🌼', star: '⭐' } as const;
export type AvatarKey = keyof typeof AVATARS;
export const AVATAR_KEYS = Object.keys(AVATARS) as AvatarKey[];

export function avatarOf(key: string): string {
  return AVATAR_KEYS.includes(key as AvatarKey) ? AVATARS[key as AvatarKey] : AVATARS.leaf;
}

const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)] as T;

export function randomNickname(): string {
  return `${pick(ADJECTIVES)}-${pick(NOUNS)}-${10 + Math.floor(Math.random() * 990)}`;
}

/** "calm-river-27" shown as "Calm River 27", or in Hindi. */
export function useNickname(): (nickname: string) => string {
  const { t } = useTranslation();
  return (nickname) => {
    const [first, second, number] = nickname.split('-');
    const adjective = ADJECTIVES.find((word) => word === first);
    const noun = NOUNS.find((word) => word === second);
    return adjective && noun ? `${t(`circles.adjectives.${adjective}`)} ${t(`circles.nouns.${noun}`)} ${number}` : t('circles.someone');
  };
}
