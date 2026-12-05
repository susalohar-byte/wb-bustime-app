import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { View } from 'react-native';

import { stopArea } from '@/lib/geo';
import type { Stop } from '@/lib/types';
import { useApp } from '@/state/app-state';

import { IconTile, ListCard, Txt } from './ui';

export function StopRow({ stop, onPress, right }: { stop: Stop; onPress: () => void; right?: React.ReactNode }) {
  const { theme, stopName, settings, districtName, n } = useApp();
  const secondary = settings.lang === 'bn' ? stop.name : stop.name_bn;
  return (
    <ListCard onPress={onPress} style={{ paddingVertical: 10, marginBottom: 8 }}>
      <IconTile icon={stop.is_popular ? 'star' : 'location'} tone={stop.is_popular ? 'pink' : 'tint'} size={40} />
      <View style={{ flex: 1 }}>
        <Txt variant="heading" numberOfLines={1}>
          {stopName(stop)}
        </Txt>
        <Txt variant="caption" dim numberOfLines={1}>
          {[secondary, districtName(stop.district), stopArea(stop).pincode ? n(stopArea(stop).pincode ?? '') : null].filter(Boolean).join(' • ')}
        </Txt>
      </View>
      {right ?? <Ionicons name="chevron-forward" size={18} color={theme.textFaint} />}
    </ListCard>
  );
}
