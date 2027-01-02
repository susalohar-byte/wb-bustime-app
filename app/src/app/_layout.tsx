import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AdsProvider } from '@/ads/ads-provider';
import { currentVersionCode, MaintenanceGate, UpdateGate } from '@/components/gates';
import { IntroSplash, shouldPlayIntro } from '@/components/intro-splash';
import { Onboarding } from '@/components/onboarding';
import { SafeBoundary } from '@/components/safe-boundary';
import { AppProvider, useApp } from '@/state/app-state';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { ready, theme, settings, config } = useApp();
  const reduceMotion = useReducedMotion();
  // Branded intro after the native splash: native only, once per cold start, skipped with reduced motion.
  const [intro, setIntro] = useState(() => Platform.OS !== 'web' && shouldPlayIntro(reduceMotion));
  const endIntro = useCallback(() => setIntro(false), []);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  const navTheme = {
    ...(theme.dark ? DarkTheme : DefaultTheme),
    colors: {
      ...(theme.dark ? DarkTheme : DefaultTheme).colors,
      background: theme.bg,
      card: theme.bg,
      text: theme.text,
      primary: theme.primary,
      border: theme.border,
    },
  };

  let content: React.ReactNode;
  if (config.maintenance_mode) content = <MaintenanceGate />;
  else if (config.min_version_code > currentVersionCode()) content = <UpdateGate />;
  // Website visitors (often arriving from Google) go straight to the content.
  else if (!settings.onboarded && Platform.OS !== 'web') content = <Onboarding />;
  else
    content = (
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="search" />
        <Stack.Screen name="buses" />
        <Stack.Screen name="nearby" />
        <Stack.Screen name="trip/[id]" />
        <Stack.Screen name="route/[id]" />
        <Stack.Screen name="stop/[id]" />
        <Stack.Screen name="pick-stop" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="add-bus" />
        <Stack.Screen name="voice" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="report" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack>
    );

  return (
    <ThemeProvider value={navTheme}>
      {/* headers sit on the page background now: dark icons on light, light icons on dark */}
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      {Platform.OS === 'web' ? (
        // Website on a desktop screen: keep the phone-sized layout centred.
        <View style={{ flex: 1, alignItems: 'center', backgroundColor: theme.bgAlt }}>
          <View style={{ flex: 1, width: '100%', maxWidth: 520, backgroundColor: theme.bg }}>{content}</View>
        </View>
      ) : (
        content
      )}
      {intro && ready ? (
        <SafeBoundary onError={endIntro}>
          <IntroSplash onDone={endIntro} />
        </SafeBoundary>
      ) : null}
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <AdsProvider>
            <Root />
          </AdsProvider>
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
