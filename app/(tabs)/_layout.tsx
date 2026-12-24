import { Redirect, Tabs, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text } from 'react-native';

import { HelpButton } from '@/components/HelpButton';
import { useProfile } from '@/features/profile/store';
import { FEATURES } from '@/lib/features';
import { fonts, minTouch, spacing, textVariants, useTheme } from '@/theme';

function MoreLink() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/more')}
      testID="more-link"
      style={styles.settings}
    >
      <Text style={[textVariants.label, { color: colors.primary }]}>{t('more.open')}</Text>
    </Pressable>
  );
}

export default function TabLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const onboardingDone = useProfile((state) => state.onboardingDone);

  if (!onboardingDone) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: fonts.semibold },
        headerShadowVisible: false,
        // Help is on every main screen: one tap to open, a second tap to call.
        headerRight: () => <HelpButton />,
        sceneStyle: { backgroundColor: colors.background },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, minHeight: 64 },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        // Text-only tabs for now; see DECISIONS.md.
        tabBarIcon: () => null,
        tabBarIconStyle: { display: 'none' },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 },
        tabBarItemStyle: { minHeight: minTouch, justifyContent: 'center' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.today'), headerLeft: () => <MoreLink /> }} />
      <Tabs.Screen name="plan" options={{ title: t('tabs.plan') }} />
      <Tabs.Screen name="learn" options={{ title: t('tabs.learn') }} />
      <Tabs.Screen name="practice" options={{ title: t('tabs.practice') }} />
      <Tabs.Screen
        name="circles"
        options={{ title: t('tabs.circles'), href: FEATURES.circles ? undefined : null }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  settings: {
    minHeight: minTouch,
    minWidth: minTouch,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
});
