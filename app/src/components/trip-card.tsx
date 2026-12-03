import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { busTypeColor } from '@/lib/theme';
import { fmtDuration, runsOn, todayWeekday } from '@/lib/time';
import type { SearchResult } from '@/lib/types';
import { useApp } from '@/state/app-state';

import { BusTypeBadge } from './bus-type-badge';
import { Countdown } from './countdown';
import { PressableScale, surface, Txt } from './ui';

export function TripCard({ r, now, onPress }: { r: SearchResult; now: number; onPress: () => void }) {
  const { theme, time, t, n, isTripSaved, place, routeLabel, busLabel } = useApp();
  const today = runsOn(r.days, todayWeekday());
  const dur = r.arr_min != null && r.dep_min != null ? r.arr_min - r.dep_min : null;
  const color = busTypeColor[r.bus_type] ?? theme.primary;
  const saved = isTripSaved(r.trip_id);

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.97}
      accessibilityRole="button"
      style={[surface(theme, 1), styles.card]}>
      <View style={[styles.accent, { backgroundColor: color }]} />
      <View style={{ flex: 1 }}>
        <View style={styles.headerRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Txt variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
              {busLabel(r)}
            </Txt>
            <BusTypeBadge type={r.bus_type} />
          </View>
          {saved ? <Ionicons name="heart" size={16} color={theme.accent} /> : null}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 }}>
          <Ionicons name="git-branch-outline" size={13} color={theme.textDim} />
          <Txt variant="caption" dim numberOfLines={2} style={{ flex: 1 }}>
            {routeLabel(r)}
          </Txt>
        </View>

        <View style={styles.timesRow}>
          <View>
            <Txt variant="mono" style={{ fontSize: 22, lineHeight: 30 }}>
              {time(r.dep_min)}
            </Txt>
          </View>
          <View style={styles.middle}>
            <Txt variant="caption" dim>
              {dur != null ? n(fmtDuration(dur)) : ' '}
            </Txt>
            <View style={styles.lineWrap}>
              <View style={[styles.endDot, { borderColor: theme.primary }]} />
              <View style={[styles.line, { backgroundColor: theme.border }]} />
              <View style={[styles.busDot, { backgroundColor: theme.highlight }]}>
                <Ionicons name="bus" size={13} color={theme.onHighlight} />
              </View>
              <View style={[styles.line, { backgroundColor: theme.border }]} />
              <View style={[styles.endDot, { borderColor: theme.accent, backgroundColor: theme.accent }]} />
            </View>
            <Txt variant="caption" dim>
              {r.stops_between > 0 ? `${n(r.stops_between)} ${t('stopsBetween')}` : t('nonStop')}
            </Txt>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt variant="mono" style={{ fontSize: 22, lineHeight: 30 }}>
              {time(r.arr_min)}
            </Txt>
          </View>
        </View>

        <View style={styles.footer}>
          <Txt variant="caption" dim numberOfLines={1} style={{ flex: 1 }}>
            {place(r.origin_name)} → {place(r.destination_name)}
            {r.fare != null ? `  •  ₹${n(r.fare)}` : ''}
          </Txt>
          <Countdown min={r.dep_min} now={now} runsToday={today} />
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', overflow: 'hidden', marginBottom: 10 },
  busDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  accent: { width: 5 },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 14, gap: 8 },
  timesRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 10, gap: 10 },
  middle: { flex: 1, alignItems: 'center', gap: 2 },
  lineWrap: { flexDirection: 'row', alignItems: 'center', width: '100%', gap: 4 },
  line: { flex: 1, height: 2, borderRadius: 1 },
  endDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12 },
});
