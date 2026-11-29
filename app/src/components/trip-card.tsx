import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { busTypeColor, radius } from '@/lib/theme';
import { fmtDuration, runsOn, todayWeekday } from '@/lib/time';
import type { SearchResult } from '@/lib/types';
import { useApp } from '@/state/app-state';

import { BusTypeBadge } from './bus-type-badge';
import { Countdown } from './countdown';
import { PressableScale, Txt } from './ui';

export function TripCard({ r, now, onPress }: { r: SearchResult; now: number; onPress: () => void }) {
  const { theme, time, t, n, isTripSaved } = useApp();
  const today = runsOn(r.days, todayWeekday());
  const dur = r.arr_min != null && r.dep_min != null ? r.arr_min - r.dep_min : null;
  const color = busTypeColor[r.bus_type] ?? theme.primary;
  const saved = isTripSaved(r.trip_id);

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.97}
      accessibilityRole="button"
      style={[
        styles.card,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
          shadowColor: theme.shadow,
          shadowOpacity: theme.dark ? 0.3 : 0.07,
        },
      ]}>
      <View style={[styles.accent, { backgroundColor: color }]} />
      <View style={{ flex: 1 }}>
        <View style={styles.headerRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Txt variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
              {r.bus_name || r.route_name}
            </Txt>
            <BusTypeBadge type={r.bus_type} />
          </View>
          {saved ? <Ionicons name="heart" size={16} color={theme.accent} /> : null}
        </View>

        <View style={styles.timesRow}>
          <View>
            <Txt variant="mono" style={{ fontSize: 22 }}>
              {time(r.dep_min)}
            </Txt>
          </View>
          <View style={styles.middle}>
            <Txt variant="caption" faint>
              {dur != null ? n(fmtDuration(dur)) : ' '}
            </Txt>
            <View style={styles.lineWrap}>
              <View style={[styles.endDot, { borderColor: theme.primary }]} />
              <View style={[styles.line, { backgroundColor: theme.border }]} />
              <Ionicons name="bus" size={14} color={theme.primary} />
              <View style={[styles.line, { backgroundColor: theme.border }]} />
              <View style={[styles.endDot, { borderColor: theme.accent, backgroundColor: theme.accent }]} />
            </View>
            <Txt variant="caption" faint>
              {r.stops_between > 0 ? `${n(r.stops_between)} ${t('stopsBetween')}` : t('nonStop')}
            </Txt>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt variant="mono" style={{ fontSize: 22 }}>
              {time(r.arr_min)}
            </Txt>
          </View>
        </View>

        <View style={styles.footer}>
          <Txt variant="caption" dim numberOfLines={1} style={{ flex: 1 }}>
            {r.origin_name} → {r.destination_name}
            {r.fare != null ? `  •  ₹${n(r.fare)}` : ''}
          </Txt>
          <Countdown min={r.dep_min} now={now} runsToday={today} />
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
    marginBottom: 12,
  },
  accent: { width: 5 },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 14, gap: 8 },
  timesRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 10, gap: 10 },
  middle: { flex: 1, alignItems: 'center', gap: 2 },
  lineWrap: { flexDirection: 'row', alignItems: 'center', width: '100%', gap: 4 },
  line: { flex: 1, height: 2, borderRadius: 1 },
  endDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
});
