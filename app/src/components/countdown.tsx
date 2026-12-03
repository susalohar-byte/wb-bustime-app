import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { radius } from '@/lib/theme';
import { fmtDuration, minutesUntil } from '@/lib/time';
import { useApp } from '@/state/app-state';

import { Txt } from './ui';

/** "in 25m" pill that pulses when the bus is close. `now` is passed in so a parent ticker drives updates. */
export function Countdown({ min, now, runsToday }: { min: number | null; now: number; runsToday: boolean }) {
  const { t, n, theme } = useApp();
  const diff = min == null ? 0 : minutesUntil(min, now);
  const soon = min != null && runsToday && diff >= 0 && diff <= 30;
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.set(soon ? withRepeat(withTiming(0.35, { duration: 700 }), -1, true) : 1);
  }, [soon, pulse]);
  const dot = useAnimatedStyle(() => ({ opacity: pulse.get() }));

  // lime badge = leaving soon (the brand highlight); violet wash = later today; grey = not catchable
  let label: string;
  let bg = theme.cardAlt;
  let color = theme.textDim;
  if (min == null) {
    label = t('timeUnknown');
  } else if (!runsToday) {
    label = t('notToday');
  } else if (diff < 0) {
    label = t('departed');
  } else if (diff === 0) {
    label = t('now');
    bg = theme.highlight;
    color = theme.onHighlight;
  } else {
    label = `${t('leavesIn')} ${n(fmtDuration(diff))}`;
    if (diff <= 30) {
      bg = theme.highlight;
      color = theme.onHighlight;
    } else {
      bg = theme.tint;
      color = theme.dark ? '#CFC6FF' : theme.primary;
    }
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: bg,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: radius.pill,
      }}>
      {soon || (min != null && runsToday && diff === 0) ? (
        <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }, dot]} />
      ) : null}
      <Txt variant="caption" color={color} style={{ fontWeight: '800' }}>
        {label}
      </Txt>
    </View>
  );
}
