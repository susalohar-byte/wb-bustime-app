import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { AdBanner } from '@/ads/ad-banner';
import { BusTypeBadge } from '@/components/bus-type-badge';
import { Countdown } from '@/components/countdown';
import { BrandHeader, HeaderIcon } from '@/components/screen-header';
import { Chip, EmptyState, ErrorState, ListCard, OfflineBanner, PressableScale, Skeleton, Txt } from '@/components/ui';
import { useFetch } from '@/hooks/use-fetch';
import { useNow } from '@/hooks/use-now';
import { fetchDepartures } from '@/lib/api';
import { Segmented } from '@/components/segmented';
import { openDirections, stopArea, stopCoord } from '@/lib/geo';
import { radius } from '@/lib/theme';
import { minutesUntil, runsOn, todayWeekday } from '@/lib/time';
import { useApp } from '@/state/app-state';

export default function StopScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme, t, n, time, stopMap, stopName, stopNameById, settings, setFromId, routes, place, routeLabel, busLabel, districtName } = useApp();
  const routesHere = useMemo(() => routes.filter((r) => r.stop_ids.includes(id)).slice(0, 60), [routes, id]);
  const [tab, setTab] = useState<'buses' | 'routes'>('buses');
  const { maybeShowInterstitial } = useAds();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const stop = stopMap.get(id);
  const { data, error, loading, stale, refreshing, refresh, reload } = useFetch(id ?? null, () => fetchDepartures(id));
  const [onlyUpcoming, setOnlyUpcoming] = useState(true);
  const [dest, setDest] = useState<string | null>(null);
  const weekday = todayWeekday();

  const destinations = useMemo(
    () => Array.from(new Set((data ?? []).filter((d) => !d.is_last).map((d) => d.destination_name))),
    [data],
  );
  const list = useMemo(() => {
    if (tab === 'routes') return [];
    let rows = data ?? [];
    if (dest) rows = rows.filter((d) => d.destination_name === dest);
    if (onlyUpcoming) rows = rows.filter((d) => d.time_min == null || (runsOn(d.days, weekday) && minutesUntil(d.time_min, now) >= 0));
    return rows;
  }, [data, dest, onlyUpcoming, now, weekday, tab]);

  const secondary = stop ? (settings.lang === 'bn' ? stop.name : stop.name_bn) : null;

  const routeCards = routesHere.map((r) => (
              <ListCard key={r.id} onPress={() => router.push({ pathname: '/route/[id]', params: { id: r.id } })}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt variant="heading" numberOfLines={3}>
                    {routeLabel(r)}
                  </Txt>
                  <Txt variant="caption" dim numberOfLines={2} style={{ lineHeight: 19 }}>
                    {r.stop_ids.map((s) => stopNameById(s)).join(' → ')}
                  </Txt>
                </View>
              </ListCard>
  ));

  // The header scrolls away with the list (it is the list's header) instead of staying pinned.
  const header = (
    <>
      <BrandHeader
          right={
            <HeaderIcon
              light
              icon="flag-outline"
              label={t('report')}
              onPress={() =>
                router.push({ pathname: '/report', params: { kind: 'timing', stopId: id, context: stop?.name ?? '' } })
              }
            />
          }>
        <Animated.View entering={FadeInDown.springify()}>
          <Txt variant="caption" color="rgba(255,255,255,0.88)" style={{ fontWeight: '800', letterSpacing: 1 }}>
            {t('departures').toUpperCase()}
          </Txt>
          <Txt variant="display" color="#fff" numberOfLines={2} style={{ fontSize: 28, lineHeight: 40 }}>
            {stopName(stop) || '…'}
          </Txt>
          <Txt variant="label" color="rgba(255,255,255,0.85)" style={{ marginTop: 2 }}>
            {[secondary, stop && stopArea(stop).block ? `${stopArea(stop).block} ${t('blockWord')}` : null, districtName(stop?.district), stop && stopArea(stop).pincode ? n(stopArea(stop).pincode ?? '') : null]
              .filter(Boolean)
              .join(' • ')}
          </Txt>
          <PressableScale
            onPress={() => {
              setFromId(id);
              router.navigate('/');
            }}
            style={styles.fromBtn}>
            <Ionicons name="navigate" size={15} color="#15122B" />
            <Txt variant="label" color="#15122B">
              {t('from')}: {stopName(stop)}
            </Txt>
          </PressableScale>
          {stop ? (
            <PressableScale
              onPress={() => openDirections(stopCoord(stop), stop.name)}
              accessibilityRole="button"
              style={[styles.fromBtn, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
              <Ionicons name="navigate-circle" size={16} color="#fff" />
              <Txt variant="label" color="#fff">
                {t('directions')}
              </Txt>
            </PressableScale>
          ) : null}
        </Animated.View>
      </BrandHeader>

      <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'buses', label: `${t('busesHere')}${data ? ` (${n(data.length)})` : ''}` },
            { value: 'routes', label: `${t('routesTab')} (${n(routesHere.length)})` },
          ]}
        />
      </View>
      {tab === 'buses' && data && data.length > 0 ? (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 16, paddingBottom: 4 }}>
            <Chip label={t('upcoming')} icon="flash" active={onlyUpcoming} onPress={() => setOnlyUpcoming(true)} />
            <Chip label={t('all')} icon="list" active={!onlyUpcoming} onPress={() => setOnlyUpcoming(false)} />
            {destinations.length > 1 &&
              destinations.map((d) => (
                <Chip key={d} label={`→ ${d}`} color={theme.accent} active={dest === d} onPress={() => setDest(dest === d ? null : d)} />
              ))}
          </ScrollView>
        </View>
      ) : null}
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {!loading && !error ? null : header}
      {loading ? (
        <View style={{ padding: 16, gap: 10 }}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={84} />
          ))}
        </View>
      ) : error ? (
        <ErrorState onRetry={reload} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(d, i) => `${d.trip_id}-${i}`}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.primary} />}
          ListHeaderComponent={
            <View style={{ marginHorizontal: -16, marginBottom: 14 }}>
              {header}
              <View style={{ paddingHorizontal: 16 }}>{stale ? <OfflineBanner /> : undefined}</View>
            </View>
          }
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 50).springify()}>
              <ListCard
                style={{ padding: 12 }}
                onPress={() => {
                  maybeShowInterstitial();
                  router.push({ pathname: '/trip/[id]', params: { id: item.trip_id, from: id } });
                }}>
                <View style={[styles.timeBox, { backgroundColor: theme.tint }]}>
                  <Txt variant="mono" color={theme.dark ? '#CFC6FF' : theme.primary} style={{ fontSize: 16 }}>
                    {time(item.time_min)}
                  </Txt>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Txt variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {busLabel(item)}
                    </Txt>
                    <BusTypeBadge type={item.bus_type} />
                  </View>
                  <Txt variant="caption" dim numberOfLines={1}>
                    {item.is_last ? `${t('ends')} • ${place(item.origin_name)} →` : `→ ${place(item.destination_name)}`}
                  </Txt>
                  <Txt variant="caption" faint numberOfLines={2}>
                    {place(item.route_name)}
                  </Txt>
                </View>
                <Countdown min={item.time_min} now={now} runsToday={runsOn(item.days, weekday)} />
              </ListCard>
              {index === 3 ? <AdBanner placement="stop" /> : null}
            </Animated.View>
          )}
          ListEmptyComponent={
            tab === 'routes' ? (
              routesHere.length > 0 ? (
                <View>{routeCards}</View>
              ) : (
                <EmptyState mood="question" title={t('noRoutesHere')} />
              )
            ) : (data?.length ?? 0) > 0 ? (
              <EmptyState mood="sleepy" title={t('noUpcomingHere')} action={t('showAll')} onAction={() => setOnlyUpcoming(false)} />
            ) : routesHere.length > 0 ? (
              <View>
                <Txt variant="heading">{t('routesHere')}</Txt>
                <Txt variant="caption" dim style={{ marginTop: 4, marginBottom: 12, lineHeight: 19 }}>
                  {t('noBusesAtStop')}
                </Txt>
                {routeCards}
              </View>
            ) : (
              <EmptyState mood="question" title={t('noBusesAtStop')} hint={t('noBusesHint')} />
            )
          }
          ListFooterComponent={
            list.length > 0 ? (
              <Txt variant="caption" dim style={{ textAlign: 'center', marginTop: 8 }}>
                {n(list.length)} {t('trips')}
              </Txt>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fromBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#C6F432',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    marginTop: 12,
  },
  timeBox: { paddingHorizontal: 6, paddingVertical: 10, borderRadius: radius.md, width: 96, alignItems: 'center' },
});
