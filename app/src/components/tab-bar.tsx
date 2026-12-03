import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette, radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

import { haptic, Txt, type IconName } from './ui';

// Tab labels are always shown in English (product decision), whatever the app language.
const TABS: Record<string, { icon: IconName; iconActive: IconName; label: string }> = {
  index: { icon: 'home-outline', iconActive: 'home', label: 'Home' },
  routes: { icon: 'git-branch-outline', iconActive: 'git-branch', label: 'Routes' },
  stops: { icon: 'location-outline', iconActive: 'location', label: 'Stops' },
  saved: { icon: 'heart-outline', iconActive: 'heart', label: 'Saved' },
  settings: { icon: 'options-outline', iconActive: 'options', label: 'Settings' },
};

export const TAB_BAR_SPACE = 96;

interface TabBarProps {
  state: { index: number; routes: { key: string; name: string }[] };
  /** Expo Router's JS tabs pass `emitter` + `navigateToTab` (there is no `navigation` prop). */
  emitter: {
    emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented: boolean };
  };
  navigateToTab: (routeKey: string) => void;
}

export function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const { theme } = useApp();
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const count = state.routes.length;
  const tabW = w / Math.max(1, count);
  const x = useSharedValue(0);

  useEffect(() => {
    x.set(withSpring(state.index * tabW, { damping: 18, stiffness: 180 }));
  }, [state.index, tabW, x]);

  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View style={[styles.wrap, { bottom: Math.max(insets.bottom, 10) }]} pointerEvents="box-none">
      <View
        onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
        style={[
          styles.bar,
          {
            backgroundColor: theme.dark ? '#1A1438' : palette.navy,
            borderColor: theme.dark ? theme.border : palette.navy,
            shadowColor: theme.shadow,
          },
        ]}>
        {w > 0 ? (
          <Animated.View style={[styles.indicatorWrap, { width: tabW }, indicator]}>
            <View style={[styles.indicator, { backgroundColor: 'rgba(198,244,50,0.16)' }]} />
            <View style={styles.notch} />
          </Animated.View>
        ) : null}
        {state.routes.map((route, i) => {
          const cfg = TABS[route.name];
          if (!cfg) return null;
          const focused = state.index === i;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={cfg.label}
              onPress={() => {
                const ev = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !ev.defaultPrevented) {
                  haptic('light');
                  navigateToTab(route.key);
                }
              }}
              style={styles.tab}>
              <Ionicons
                name={focused ? cfg.iconActive : cfg.icon}
                size={22}
                color={focused ? palette.lime : 'rgba(255,255,255,0.68)'}
              />
              <Txt
                variant="caption"
                numberOfLines={1}
                style={{ fontSize: 11.5, lineHeight: 16, fontWeight: focused ? '800' : '600', marginTop: 2 }}
                color={focused ? palette.lime : 'rgba(255,255,255,0.68)'}>
                {cfg.label}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14 },
  bar: {
    flexDirection: 'row',
    height: 66,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
    overflow: 'hidden',
  },
  indicatorWrap: { position: 'absolute', top: 0, bottom: 0, left: 0, padding: 7 },
  indicator: { flex: 1, borderRadius: radius.lg },
  notch: { position: 'absolute', top: 0, alignSelf: 'center', width: 24, height: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: palette.lime },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
