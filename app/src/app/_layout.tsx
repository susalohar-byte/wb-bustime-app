import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AdsProvider } from '@/ads/ads-provider';
import { currentVersionCode, MaintenanceGate, Onboarding, UpdateGate } from '@/components/gates';
import { AppProvider, useApp } from '@/state/app-state';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { ready, theme, settings, config } = useApp();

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
        <Stack.Screen name="trip/[id]" />
        <Stack.Screen name="route/[id]" />
        <Stack.Screen name="stop/[id]" />
        <Stack.Screen name="pick-stop" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="report" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack>
    );

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={theme.dark || !settings.onboarded || config.maintenance_mode ? 'light' : 'dark'} />
      {Platform.OS === 'web' ? (
        // Website on a desktop screen: keep the phone-sized layout centred.
        <View style={{ flex: 1, alignItems: 'center', backgroundColor: theme.bgAlt }}>
          <View style={{ flex: 1, width: '100%', maxWidth: 520, backgroundColor: theme.bg }}>{content}</View>
        </View>
      ) : (
        content
      )}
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
