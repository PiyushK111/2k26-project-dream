import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';

const ITEMS = [
  { id: 'journal', href: '/journal' },
  { id: 'recovery', href: '/recovery' },
  { id: 'progress', href: '/progress' },
  { id: 'reviews', href: '/reviews' },
  { id: 'culture', href: '/culture' },
  { id: 'safety', href: '/safety-plan' },
  { id: 'account', href: '/account' },
  { id: 'settings', href: '/settings' },
] as const satisfies readonly { id: string; href: Href }[];

export default function MoreRoute() {
  const router = useRouter();
  const { t } = useTranslation();
  return (
    <Screen>
      {ITEMS.map(({ id, href }) => (
        <Card key={id}>
          <Button variant="secondary" label={t(`more.${id}`)} onPress={() => router.push(href)} testID={`more-${id}`} />
          <AppText variant="caption" tone="muted">
            {t(`more.${id}Body`)}
          </AppText>
        </Card>
      ))}
    </Screen>
  );
}
