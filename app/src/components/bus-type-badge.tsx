import React from 'react';
import { Text, View } from 'react-native';

import { BUS_TYPE_LABEL } from '@/lib/i18n';
import { busTypeColor, palette, radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

import { Chip } from './ui';

/** Bus type pill. `onDark` = solid white pill for use on the purple gradient headers. */
export function BusTypeBadge({ type, onDark }: { type: string; onDark?: boolean }) {
  const { settings } = useApp();
  const label = BUS_TYPE_LABEL[settings.lang][type] ?? type;
  const color = busTypeColor[type] ?? '#888';
  if (onDark) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#fff', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
        <Text style={{ color: palette.navy, fontWeight: '800', fontSize: 12, lineHeight: 19 }}>{label}</Text>
      </View>
    );
  }
  return <Chip small label={label} color={color} />;
}
