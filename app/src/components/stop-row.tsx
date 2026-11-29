import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Stop } from '@/lib/types';
import { useApp } from '@/state/app-state';

import { Txt } from './ui';

export function StopRow({ stop, onPress, right }: { stop: Stop; onPress: () => void; right?: React.ReactNode }) {
  const { theme, stopName, settings } = useApp();
  const secondary = settings.lang === 'bn' ? stop.name : stop.name_bn;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderColor: theme.border, opacity: pressed ? 0.6 : 1 }]}
      accessibilityRole="button">
      <View style={[styles.icon, { backgroundColor: (stop.is_popular ? theme.accent : theme.primary) + '1C' }]}>
        <Ionicons name={stop.is_popular ? 'star' : 'location'} size={17} color={stop.is_popular ? theme.accent : theme.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="heading" numberOfLines={1}>
          {stopName(stop)}
        </Txt>
        <Txt variant="caption" faint numberOfLines={1}>
          {[secondary, stop.district].filter(Boolean).join(' • ')}
        </Txt>
      </View>
      {right ?? <Ionicons name="chevron-forward" size={18} color={theme.textFaint} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
