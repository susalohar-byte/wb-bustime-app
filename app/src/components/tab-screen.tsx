import React from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/state/app-state';

import { Txt } from './ui';

/** Title block used at the top of each tab. */
export function TabHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Animated.View
      entering={FadeInDown.springify()}
      style={{ paddingTop: insets.top + 14, paddingHorizontal: 16, paddingBottom: 12, flexDirection: 'row', alignItems: 'flex-end' }}>
      <View style={{ flex: 1 }}>
        <Txt variant="display">{title}</Txt>
        {subtitle ? (
          <Txt dim style={{ marginTop: 2 }}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {right}
    </Animated.View>
  );
}

export function TabRoot({ children }: { children: React.ReactNode }) {
  const { theme } = useApp();
  return <View style={{ flex: 1, backgroundColor: theme.bg }}>{children}</View>;
}
