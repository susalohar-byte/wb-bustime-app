import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { AdBanner } from '@/ads/ad-banner';
import { BusTypeBadge } from '@/components/bus-type-badge';
import { Countdown } from '@/components/countdown';
import { HeaderIcon, ScreenHeader } from '@/components/screen-header';
import { Chip, EmptyState, ErrorState, OfflineBanner, PressableScale, Skeleton, Txt } from '@/components/ui';
import { useFetch } from '@/hooks/use-fetch';
import { useNow } from '@/hooks/use-now';
import { fetchDepartures } from '@/lib/api';
import { radius } from '@/lib/theme';
import { minutesUntil, runsOn, todayWeekday } from '@/lib/time';
import { useApp } from '@/state/app-state';

export default function StopScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme, t, n, time, stopMap, stopName, settings, setFromId } = useApp();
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
    let rows = data ?? [];
    if (dest) rows = rows.filter((d) => d.destination_name === dest);
    if (onlyUpcoming) rows = rows.filter((d) => d.time_min == null || (runsOn(d.days, weekday) && minutesUntil(d.time_min, now) >= 0));
    return rows;
  }, [data, dest, onlyUpcoming, now, weekday]);

  const secondary = stop ? (settings.lang === 'bn' ? stop.name : stop.name_bn) : null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <LinearGradient colors={theme.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <ScreenHeader
          transparent
          light
          right={
            <HeaderIcon
              light
              icon="flag-outline"
              label={t('report')}
              onPress={() =>
                router.push({ pathname: '/report', params: { kind: 'timing', stopId: id, context: stop?.name ?? '' } })
              }
            />
          }
        />
        <Animated.View entering={FadeInDown.springify()} style={{ paddingHorizontal: 20, paddingBottom: 22 }}>
          <Txt variant="caption" color="rgba(255,255,255,0.8)" style={{ fontWeight: '800', letterSpacing: 1 }}>
            {t('departures').toUpperCase()}
          </Txt>
          <Txt variant="display" color="#fff" numberOfLines={2}>
            {stopName(stop) || '…'}
          </Txt>
          <Txt variant="label" color="rgba(255,255,255,0.85)" style={{ marginTop: 2 }}>
            {[secondary, stop?.district].filter(Boolean).join(' • ')}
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
        </Animated.View>
      </LinearGradient>

      {data && data.length > 0 ? (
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
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.primary} />}
          ListHeaderComponent={stale ? <OfflineBanner /> : undefined}
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 50).springify()}>
              <PressableScale
                scaleTo={0.97}
                onPress={() => {
                  maybeShowInterstitial();
                  router.push({ pathname: '/trip/[id]', params: { id: item.trip_id, from: id } });
                }}
                style={[styles.row, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={[styles.timeBox, { backgroundColor: theme.primary + '14' }]}>
                  <Txt variant="mono" color={theme.primary} style={{ fontSize: 16 }}>
                    {time(item.time_min)}
                  </Txt>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Txt variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {item.bus_name || item.route_name}
                    </Txt>
                    <BusTypeBadge type={item.bus_type} />
                  </View>
                  <Txt variant="caption" dim numberOfLines={1}>
                    {item.is_last ? `${t('ends')} • ${item.origin_name} →` : `→ ${item.destination_name}`}
                  </Txt>
                </View>
                <Countdown min={item.time_min} now={now} runsToday={runsOn(item.days, weekday)} />
              </PressableScale>
              {index === 3 ? <AdBanner placement="stop" /> : null}
            </Animated.View>
          )}
          ListEmptyComponent={
            (data?.length ?? 0) > 0 ? (
              <EmptyState icon="moon-outline" title={t('noBuses')} action={t('showAll')} onAction={() => setOnlyUpcoming(false)} />
            ) : (
              <EmptyState title={t('noBuses')} hint={t('noBusesHint')} />
            )
          }
          ListFooterComponent={
            list.length > 0 ? (
              <Txt variant="caption" faint style={{ textAlign: 'center', marginTop: 8 }}>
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
  hero: { borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  timeBox: { paddingHorizontal: 10, paddingVertical: 10, borderRadius: radius.md, minWidth: 84, alignItems: 'center' },
});
