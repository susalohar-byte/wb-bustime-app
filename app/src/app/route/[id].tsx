import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { AdBanner } from '@/ads/ad-banner';
import { BusTypeBadge } from '@/components/bus-type-badge';
import { Countdown } from '@/components/countdown';
import { ScreenHeader } from '@/components/screen-header';
import { Segmented } from '@/components/segmented';
import { Card, EmptyState, ErrorState, OfflineBanner, PressableScale, Skeleton, Txt } from '@/components/ui';
import { useFetch } from '@/hooks/use-fetch';
import { useNow } from '@/hooks/use-now';
import { fetchRoute } from '@/lib/api';
import { radius } from '@/lib/theme';
import { fmtDuration, runsOn, todayWeekday } from '@/lib/time';
import { useApp } from '@/state/app-state';

type Tab = 'up' | 'down' | 'stops';

export default function RouteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme, t, n, time, stopName, stopNameById, settings } = useApp();
  const { maybeShowInterstitial } = useAds();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const { data: route, error, loading, stale, refreshing, refresh, reload } = useFetch(id ?? null, () => fetchRoute(id));
  const [tab, setTab] = useState<Tab>('up');
  const weekday = todayWeekday();

  const trips = useMemo(() => (route?.trips ?? []).filter((x) => x.direction === tab), [route, tab]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <ScreenHeader />
        <View style={{ padding: 16, gap: 12 }}>
          <Skeleton height={100} />
          <Skeleton height={300} />
        </View>
      </View>
    );
  }
  if (error || !route) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <ScreenHeader />
        <ErrorState onRetry={reload} />
      </View>
    );
  }

  const first = route.stops[0]?.stop;
  const last = route.stops[route.stops.length - 1]?.stop;
  const km = route.stops[route.stops.length - 1]?.distance_km;
  const name = settings.lang === 'bn' && route.name_bn ? route.name_bn : route.name;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" />}>
        <LinearGradient colors={theme.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <ScreenHeader transparent light subtitle={route.code ?? undefined} />
          <Animated.View entering={FadeInDown.springify()} style={{ paddingHorizontal: 20, paddingBottom: 24 }}>
            <Txt variant="display" color="#fff" numberOfLines={2}>
              {name}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 10 }}>
              <Stat icon="location" value={n(route.stops.length)} label={t('stops')} />
              <Stat icon="bus" value={n(route.trips.length)} label={t('trips')} />
              {km ? <Stat icon="speedometer" value={`${n(km)} km`} label="" /> : null}
            </View>
          </Animated.View>
        </LinearGradient>

        <View style={{ padding: 16 }}>
          {stale ? <OfflineBanner /> : null}
          <Segmented<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { value: 'up', label: `${stopName(first)} →` },
              { value: 'down', label: `${stopName(last)} →` },
              { value: 'stops', label: t('stopsOnRoute') },
            ]}
          />

          {tab === 'stops' ? (
            <Card style={{ marginTop: 14, paddingVertical: 6 }}>
              {route.stops.map((s, i) => (
                <Animated.View key={s.stop.id} entering={FadeInDown.delay(Math.min(i, 12) * 35)}>
                  <PressableScale
                    scaleTo={0.98}
                    onPress={() => router.push({ pathname: '/stop/[id]', params: { id: s.stop.id } })}
                    style={styles.stopRow}>
                    <View style={{ width: 28, alignItems: 'center' }}>
                      <View
                        style={[
                          styles.dot,
                          { borderColor: i === 0 || i === route.stops.length - 1 ? theme.accent : theme.primary },
                        ]}
                      />
                      {i < route.stops.length - 1 ? <View style={[styles.vline, { backgroundColor: theme.border }]} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt variant="heading" numberOfLines={1}>
                        {stopName(s.stop)}
                      </Txt>
                      <Txt variant="caption" faint>
                        {[s.stop.district, s.distance_km != null ? `${n(s.distance_km)} km` : null].filter(Boolean).join(' • ')}
                      </Txt>
                    </View>
                    <Txt variant="caption" dim>
                      +{n(fmtDuration(s.offset_min))}
                    </Txt>
                  </PressableScale>
                </Animated.View>
              ))}
            </Card>
          ) : trips.length === 0 ? (
            <EmptyState title={t('noBuses')} />
          ) : (
            <View style={{ marginTop: 14 }}>
              {trips.map((trip, i) => {
                const today = runsOn(trip.days, weekday);
                return (
                  <Animated.View key={trip.id} entering={FadeInDown.delay(Math.min(i, 10) * 50).springify()}>
                    <PressableScale
                      scaleTo={0.97}
                      onPress={() => {
                        maybeShowInterstitial();
                        router.push({ pathname: '/trip/[id]', params: { id: trip.id } });
                      }}
                      style={[styles.tripRow, { backgroundColor: theme.card, borderColor: theme.border }]}>
                      <View style={{ flex: 1, gap: 6 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Txt variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
                            {trip.bus_name || name}
                          </Txt>
                          <BusTypeBadge type={trip.bus_type} />
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Txt variant="mono">{time(trip.first_min)}</Txt>
                          <Ionicons name="arrow-forward" size={14} color={theme.textFaint} />
                          <Txt variant="mono" dim>
                            {time(trip.last_min)}
                          </Txt>
                        </View>
                        <Txt variant="caption" faint numberOfLines={1}>
                          {stopNameById(trip.origin_id) || stopName(first)} → {stopNameById(trip.destination_id) || stopName(last)}
                        </Txt>
                      </View>
                      <Countdown min={trip.first_min} now={now} runsToday={today} />
                    </PressableScale>
                    {i === 2 ? <AdBanner placement="results" /> : null}
                  </Animated.View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Stat({ icon, value, label }: { icon: React.ComponentProps<typeof Ionicons>['name']; value: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name={icon} size={15} color="rgba(255,255,255,0.85)" />
      <Txt variant="label" color="#fff">
        {value} {label}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 4 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3 },
  vline: { position: 'absolute', top: 24, width: 2, height: 40 },
  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
});
