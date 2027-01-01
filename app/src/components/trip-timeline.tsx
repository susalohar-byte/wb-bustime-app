import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInLeft,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { palette } from '@/lib/theme';
import { DAY, fmtDuration } from '@/lib/time';
import type { TripStop } from '@/lib/types';
import { useApp } from '@/state/app-state';

import { Txt } from './ui';

export const ROW_H = 64;
const LINE_X = 86;

export interface Progress {
  /** -1 = not started, stops.length = finished, otherwise fractional index of bus position */
  pos: number;
  /** 'unknown' = some stop times are not published, so no live position */
  state: 'before' | 'running' | 'after' | 'unknown';
}

const stopTime = (s: TripStop) => s.dep_min ?? s.arr_min ?? 0;
const hasTime = (s: TripStop) => s.dep_min != null || s.arr_min != null;

export function computeProgress(stops: TripStop[], now: number): Progress {
  if (stops.length === 0) return { pos: -1, state: 'before' };
  if (stops.some((s) => s.arr_min == null && s.dep_min == null)) return { pos: -1, state: 'unknown' };
  const times = stops.map((s, i) => (i === 0 ? stopTime(s) : s.arr_min ?? s.dep_min ?? 0));
  // trips that cross midnight: shift "now" into the trip's day if needed
  let t = now;
  if (times[times.length - 1] >= DAY && now < times[0] - DAY / 2) t = now + DAY;
  if (t < times[0]) return { pos: -1, state: 'before' };
  if (t >= times[times.length - 1]) return { pos: stops.length - 1, state: 'after' };
  for (let i = 0; i < times.length - 1; i++) {
    const a = stopTime(stops[i]);
    const b = times[i + 1];
    if (t >= times[i] && t < b) {
      if (t < a) return { pos: i, state: 'running' }; // waiting at stop i
      const f = b > a ? (t - a) / (b - a) : 0;
      return { pos: i + f, state: 'running' };
    }
  }
  return { pos: -1, state: 'before' };
}

export function TripTimeline({
  stops,
  progress,
  live,
  fromId,
  toId,
  onStopPress,
}: {
  stops: TripStop[];
  progress: Progress;
  live: boolean;
  fromId?: string;
  toId?: string;
  onStopPress?: (stopId: string) => void;
}) {
  const { theme, time, stopName, t, n, districtName } = useApp();
  const y = useSharedValue(Math.max(0, progress.pos) * ROW_H);
  const fill = useSharedValue(0);
  const pulse = useSharedValue(1);

  useEffect(() => {
    const target = Math.max(0, progress.pos) * ROW_H;
    y.set(withTiming(target, { duration: 1200, easing: Easing.out(Easing.cubic) }));
    fill.set(withTiming(progress.state === 'before' ? 0 : target, { duration: 1200, easing: Easing.out(Easing.cubic) }));
  }, [progress.pos, progress.state, y, fill]);

  useEffect(() => {
    pulse.set(withRepeat(withTiming(1.9, { duration: 1100, easing: Easing.out(Easing.quad) }), -1, false));
  }, [pulse]);

  const busStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const fillStyle = useAnimatedStyle(() => ({ height: fill.get() }));
  const ringStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }], opacity: 2 - pulse.get() }));

  const fromIdx = fromId ? stops.findIndex((s) => s.stop.id === fromId) : -1;
  const toIdx = toId ? stops.findIndex((s) => s.stop.id === toId) : -1;
  const totalH = (stops.length - 1) * ROW_H;
  const showBus = live && progress.state === 'running';

  return (
    <View style={{ position: 'relative', paddingVertical: 4 }}>
      {/* base line */}
      <View style={[styles.line, { left: LINE_X, top: ROW_H / 2, height: totalH, backgroundColor: theme.border }]} />
      {/* passed line */}
      {live ? (
        <Animated.View
          style={[styles.line, { left: LINE_X, top: ROW_H / 2, backgroundColor: theme.primary }, fillStyle]}
        />
      ) : null}

      {stops.map((s, i) => {
        const passed = live && (progress.state === 'after' || i <= Math.floor(progress.pos));
        const isEnd = i === 0 || i === stops.length - 1;
        const inJourney = fromIdx >= 0 && toIdx >= 0 && i >= fromIdx && i <= toIdx;
        const isFromTo = i === fromIdx || i === toIdx;
        const tm = !hasTime(s) ? null : i === 0 ? stopTime(s) : s.arr_min ?? s.dep_min;
        const halt = i > 0 && i < stops.length - 1 && s.arr_min != null && s.dep_min != null ? s.dep_min - s.arr_min : 0;
        return (
          <Animated.View key={`${s.seq}-${s.stop.id}`} entering={FadeInLeft.delay(Math.min(i, 12) * 40).duration(220)}>
            <Pressable
              onPress={onStopPress ? () => onStopPress(s.stop.id) : undefined}
              style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
              accessibilityRole={onStopPress ? 'button' : undefined}>
              <View style={{ width: LINE_X - 16, alignItems: 'flex-end' }}>
                <Txt variant="mono" style={{ fontSize: 14 }} color={isFromTo ? theme.primary : passed ? theme.textFaint : theme.text}>
                  {tm == null && s.est_min != null ? `≈ ${time(s.est_min)}` : time(tm)}
                </Txt>
              </View>
              <View style={{ width: 32, alignItems: 'center' }}>
                <View
                  style={[
                    styles.dot,
                    {
                      width: isEnd || isFromTo ? 18 : 12,
                      height: isEnd || isFromTo ? 18 : 12,
                      borderColor: isFromTo ? theme.accent : passed ? theme.primary : theme.textFaint,
                      backgroundColor: passed ? theme.primary : theme.card,
                    },
                  ]}
                />
              </View>
              <View
                style={[
                  styles.label,
                  inJourney && { backgroundColor: theme.tint },
                ]}>
                <Txt
                  variant={isEnd || isFromTo ? 'heading' : 'body'}
                  numberOfLines={1}
                  color={passed && !isFromTo ? theme.textDim : undefined}>
                  {stopName(s.stop)}
                </Txt>
                {halt > 0 || s.stop.district || s.inferred ? (
                  <Txt variant="caption" dim numberOfLines={1}>
                    {[halt > 0 ? `${t('halts')} ${n(fmtDuration(halt))}, ${t('abLeaves')} ${time(s.dep_min)}` : districtName(s.stop.district), s.inferred ? t('onTheRoad') : null].filter(Boolean).join(' • ')}
                  </Txt>
                ) : null}
              </View>
            </Pressable>
          </Animated.View>
        );
      })}

      {showBus ? (
        <Animated.View style={[styles.busMarker, { left: LINE_X - 15, top: ROW_H / 2 - 15 + 4 }, busStyle]} pointerEvents="none">
          <Animated.View style={[styles.ring, { backgroundColor: palette.lime }, ringStyle]} />
          <View style={[styles.busIcon, { backgroundColor: palette.lime }]}>
            <Ionicons name="bus" size={16} color={palette.navy} />
          </View>
        </Animated.View>
      ) : null}

      {live ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, marginLeft: 4 }}>
          <Ionicons name="information-circle-outline" size={15} color={theme.textDim} />
          <Txt variant="caption" dim>
            {t('liveHint')}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { position: 'absolute', width: 4, marginLeft: -2, borderRadius: 2 },
  row: { height: ROW_H, flexDirection: 'row', alignItems: 'center' },
  dot: { borderRadius: 10, borderWidth: 3 },
  label: { flex: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, marginRight: 4 },
  busMarker: { position: 'absolute', width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 30, height: 30, borderRadius: 15 },
  busIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#1D1640' },
});
