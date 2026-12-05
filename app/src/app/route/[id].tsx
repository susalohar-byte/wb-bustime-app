import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { AdBanner } from '@/ads/ad-banner';
import { BusTypeBadge } from '@/components/bus-type-badge';
import { Countdown } from '@/components/countdown';
import { BrandHeader } from '@/components/screen-header';
import { Segmented } from '@/components/segmented';
import { Card, EmptyState, ErrorState, ListCard, OfflineBanner, PressableScale, Skeleton, Txt } from '@/components/ui';
import { useFetch } from '@/hooks/use-fetch';
import { useNow } from '@/hooks/use-now';
import { fetchRoute } from '@/lib/api';
import { busTypeColor, palette } from '@/lib/theme';
import { fmtDuration, runsOn, todayWeekday } from '@/lib/time';
import { useApp } from '@/state/app-state';

type Tab = 'up' | 'down' | 'stops';

export default function RouteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme, t, n, time, stopName, stopNameById, routeLabel, busLabel, districtName } = useApp();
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
        <BrandHeader />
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
        <BrandHeader />
        <ErrorState onRetry={reload} />
      </View>
    );
  }

  const first = route.stops[0]?.stop;
  const last = route.stops[route.stops.length - 1]?.stop;
  const km = route.stops[route.stops.length - 1]?.distance_km;
  const name = routeLabel(route);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" />}>
        <BrandHeader
          right={
            route.code ? (
              <View style={styles.code}>
                <Txt variant="label" color={palette.navy} style={{ fontWeight: '800' }}>
                  {route.code}
                </Txt>
              </View>
            ) : undefined
          }>
          <Animated.View entering={FadeInDown.springify()}>
            <Txt variant="display" color="#fff" style={name.length > 26 ? { fontSize: 21, lineHeight: 31 } : { fontSize: 28, lineHeight: 40 }}>
              {name}
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              <Stat icon="location" value={n(route.stops.length)} label={t('stops')} />
              <Stat icon="bus" value={n(route.trips.length)} label={t('trips')} />
              {km ? <Stat icon="speedometer" value={`${n(km)} km`} label="" /> : null}
            </View>
          </Animated.View>
        </BrandHeader>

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
                      <Txt variant="caption" dim>
                        {[districtName(s.stop.district), s.distance_km != null ? `${n(s.distance_km)} km` : null].filter(Boolean).join(' • ')}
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
            <EmptyState
              mood="sleepy"
              title={t('noTripsOnRoute')}
              hint={t('noTripsOnRouteHint')}
              action={t('addBusCard')}
              onAction={() =>
                router.push({
                  pathname: '/add-bus',
                  params: tab === 'down' ? { from: last?.id ?? '', to: first?.id ?? '' } : { from: first?.id ?? '', to: last?.id ?? '' },
                })
              }
            />
          ) : (
            <View style={{ marginTop: 14 }}>
              {trips.map((trip, i) => {
                const today = runsOn(trip.days, weekday);
                return (
                  <Animated.View key={trip.id} entering={FadeInDown.delay(Math.min(i, 10) * 50).springify()}>
                    <ListCard
                      accent={busTypeColor[trip.bus_type] ?? theme.primary}
                      onPress={() => {
                        maybeShowInterstitial();
                        router.push({ pathname: '/trip/[id]', params: { id: trip.id } });
                      }}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Txt variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
                            {busLabel(trip)}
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
                        <Txt variant="caption" dim numberOfLines={1}>
                          {stopNameById(trip.origin_id) || stopName(first)} → {stopNameById(trip.destination_id) || stopName(last)}
                        </Txt>
                      </View>
                      <Countdown min={trip.first_min} now={now} runsToday={today} />
                    </ListCard>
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
    <View style={styles.stat}>
      <Ionicons name={icon} size={14} color={palette.lime} />
      <Txt variant="caption" color="#fff" style={{ fontWeight: '800' }}>
        {value} {label}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  code: { backgroundColor: palette.lime, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(21,18,43,0.28)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 4 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3 },
  vline: { position: 'absolute', top: 24, width: 2, height: 40 },
});
