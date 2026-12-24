import { Redirect, useLocalSearchParams } from 'expo-router';

import { PackScreen } from '@/features/culture/PackScreen';
import { chosenPacks } from '@/features/culture/packs';
import { useProfile } from '@/features/profile/store';

export default function PackRoute() {
  const { pack: id } = useLocalSearchParams<{ pack: string }>();
  const pack = chosenPacks(useProfile((state) => state.culturePacks)).find((item) => item.id === id);
  return pack ? <PackScreen pack={pack} /> : <Redirect href="/culture" />;
}
