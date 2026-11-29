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
  const dot = useAnimatedStyle(() => ({ opacity: pulse.value }));

  let label: string;
  let color: string;
  if (min == null) {
    label = t('timeUnknown');
    color = theme.textFaint;
  } else if (!runsToday) {
    label = t('notToday');
    color = theme.textFaint;
  } else if (diff < 0) {
    label = t('departed');
    color = theme.textFaint;
  } else if (diff === 0) {
    label = t('now');
    color = theme.success;
  } else {
    label = `${t('leavesIn')} ${n(fmtDuration(diff))}`;
    color = diff <= 30 ? theme.success : theme.primary;
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: color + '1E',
        paddingHorizontal: 10,
        paddingVertical: 5,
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
