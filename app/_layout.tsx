import { Mukta_400Regular } from '@expo-google-fonts/mukta/400Regular';
import { Mukta_600SemiBold } from '@expo-google-fonts/mukta/600SemiBold';
import { Mukta_700Bold } from '@expo-google-fonts/mukta/700Bold';
import { useFonts } from 'expo-font';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { HelpButton } from '@/components/HelpButton';
import { DatabaseProvider } from '@/db/DatabaseProvider';
import { AccountSync } from '@/features/account/AccountSync';
import { DatabaseErrorScreen } from '@/features/help/DatabaseErrorScreen';
import { loadTrustedContact } from '@/features/help/trustedContact';
import { AppLock } from '@/features/lock/AppLock';
import '@/lib/i18n';
import { fonts, useTheme } from '@/theme';

void SplashScreen.preventAutoHideAsync();

/** Server data for Circles only. Everything personal is read from the phone's own database. */
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 5000 } } });

function AppStack() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  useEffect(() => {
    SplashScreen.hide();
  }, []);

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: fonts.semibold },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background },
        // Every screen keeps Help one tap away; the Help screens themselves turn this off.
        headerRight: () => <HelpButton />,
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="help/index" options={{ title: t('help.title'), headerRight: undefined }} />
      <Stack.Screen name="help/breathe" options={{ title: t('breathe.title'), headerRight: undefined }} />
      <Stack.Screen name="help/grounding" options={{ title: t('grounding.title'), headerRight: undefined }} />
      <Stack.Screen name="more" options={{ title: t('more.title') }} />
      <Stack.Screen name="activity/[id]" options={{ title: t('journey.header') }} />
      <Stack.Screen name="account" options={{ title: t('account.title') }} />
      <Stack.Screen name="safety-plan" options={{ title: t('safety.title') }} />
      <Stack.Screen name="recovery/index" options={{ title: t('recovery.title') }} />
      <Stack.Screen name="recovery/edit" options={{ title: t('recovery.title') }} />
      <Stack.Screen name="recovery/urge" options={{ title: t('recovery.title') }} />
      <Stack.Screen name="circle/[id]" options={{ title: t('tabs.circles') }} />
      <Stack.Screen name="journal/index" options={{ title: t('journal.title') }} />
      <Stack.Screen name="journal/entry" options={{ title: t('journal.title') }} />
      <Stack.Screen name="progress" options={{ title: t('progress.title') }} />
      <Stack.Screen name="reviews" options={{ title: t('reviews.title') }} />
      <Stack.Screen name="culture/index" options={{ title: t('culture.title') }} />
      <Stack.Screen name="culture/[pack]" options={{ title: t('culture.title') }} />
      <Stack.Screen name="settings" options={{ title: t('settings.title') }} />
      <Stack.Screen
        name="onboarding"
        options={{ title: '', headerBackVisible: false, gestureEnabled: false }}
      />
      <Stack.Screen name="learn/[path]" options={{ title: t('tabs.learn') }} />
      <Stack.Screen name="learn/lesson/[id]" options={{ title: t('tabs.learn') }} />
      <Stack.Screen name="plan/wizard" options={{ title: t('plan.wizard.title') }} />
      <Stack.Screen name="plan/vision" options={{ title: t('plan.visionForm.title') }} />
      <Stack.Screen name="plan/goal" options={{ title: t('plan.goalForm.title') }} />
      <Stack.Screen name="plan/milestone" options={{ title: t('plan.milestoneForm.title') }} />
      <Stack.Screen name="plan/action" options={{ title: t('plan.actionForm.title') }} />
    </Stack>
  );
}

export default function RootLayout() {
  const { scheme } = useTheme();
  // If the font cannot load, carry on with the system font rather than block the app.
  const [fontsLoaded, fontError] = useFonts({ Mukta_400Regular, Mukta_600SemiBold, Mukta_700Bold });

  // Kept outside the database, so Help can show the trusted person even if the database fails.
  useEffect(() => {
    void loadTrustedContact();
  }, []);

  if (!fontsLoaded && !fontError) return null;

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <DatabaseProvider fallback={<DatabaseErrorScreen />}>
        <QueryClientProvider client={queryClient}>
          <AppLock>
            <AppStack />
          </AppLock>
        </QueryClientProvider>
        <AccountSync />
      </DatabaseProvider>
    </>
  );
}
