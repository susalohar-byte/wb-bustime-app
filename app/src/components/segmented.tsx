import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

import { haptic, Txt } from './ui';

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { theme } = useApp();
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const segW = (w - 8) / options.length;
  const x = useSharedValue(0);
  useEffect(() => {
    x.set(withSpring(idx * segW, { damping: 18, stiffness: 200 }));
  }, [idx, segW, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={[styles.wrap, { backgroundColor: theme.cardAlt }]}>
      {w > 0 ? (
        <Animated.View style={[styles.thumb, { width: segW, backgroundColor: theme.active, shadowColor: theme.shadow }, style]} />
      ) : null}
      {options.map((o) => (
        <Pressable
          key={o.value}
          style={styles.opt}
          onPress={() => {
            haptic('light');
            onChange(o.value);
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.value === value }}>
          <Txt
            variant="label"
            numberOfLines={2}
            color={o.value === value ? theme.onActive : theme.textDim}
            style={[{ paddingHorizontal: 6, textAlign: 'center' }, o.label.length > 12 ? { fontSize: 12, lineHeight: 16 } : null]}>
            {o.label}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', borderRadius: radius.md, padding: 4, height: 48 },
  thumb: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: radius.sm + 2,
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  opt: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
