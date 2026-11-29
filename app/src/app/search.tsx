import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { AdBanner } from '@/ads/ad-banner';
import { HeaderIcon, ScreenHeader } from '@/components/screen-header';
import { TripCard } from '@/components/trip-card';
import { Chip, EmptyState, ErrorState, haptic, OfflineBanner, Skeleton, Txt } from '@/components/ui';
import { useFetch } from '@/hooks/use-fetch';
import { useNow } from '@/hooks/use-now';
import { searchTrips } from '@/lib/api';
import { BUS_TYPE_LABEL } from '@/lib/i18n';
import { busTypeColor } from '@/lib/theme';
import { minutesUntil, runsOn, todayWeekday } from '@/lib/time';
import { useApp } from '@/state/app-state';

type Mode = 'upcoming' | 'all';

export default function SearchScreen() {
  const { from, to } = useLocalSearchParams<{ from: string; to: string }>();
  const { theme, t, n, stopNameById, settings, toggleSavedSearch, isSearchSaved } = useApp();
  const { maybeShowInterstitial } = useAds();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const { data, error, loading, stale, refreshing, refresh, reload } = useFetch(from && to ? `${from}:${to}` : null, () => searchTrips(from, to));
  const [mode, setMode] = useState<Mode | null>(null);
  const [type, setType] = useState<string | null>(null);

  const weekday = todayWeekday();
  const upcomingCount = useMemo(
    () => (data ?? []).filter((r) => r.dep_min != null && runsOn(r.days, weekday) && minutesUntil(r.dep_min, now) >= 0).length,
    [data, now, weekday],
  );
  const effectiveMode: Mode = mode ?? (upcomingCount > 0 ? 'upcoming' : 'all');
  const types = useMemo(() => Array.from(new Set((data ?? []).map((r) => r.bus_type))), [data]);

  const list = useMemo(() => {
    let rows = data ?? [];
    if (type) rows = rows.filter((r) => r.bus_type === type);
    // buses whose time isn't published stay visible (at the end) in both views
    if (effectiveMode === 'upcoming') rows = rows.filter((r) => r.dep_min == null || (runsOn(r.days, weekday) && minutesUntil(r.dep_min, now) >= 0));
    return rows;
  }, [data, type, effectiveMode, now, weekday]);

  const pair = { from: from ?? '', to: to ?? '' };
  const saved = isSearchSaved(pair);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <LinearGradient colors={theme.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }}>
        <ScreenHeader
          transparent
          light
          right={
            <>
              <HeaderIcon
                light
                icon={saved ? 'heart' : 'heart-outline'}
                color={saved ? '#FFD1E1' : undefined}
                label={t('save')}
                onPress={() => {
                  haptic('success');
                  toggleSavedSearch(pair);
                }}
              />
              <HeaderIcon
                light
                icon="swap-horizontal"
                label={t('swap')}
                onPress={() => router.replace({ pathname: '/search', params: { from: to, to: from } })}
              />
            </>
          }
        />
        <Animated.View entering={FadeInDown.springify()} style={{ paddingHorizontal: 20, paddingBottom: 22 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Txt variant="title" color="#fff" numberOfLines={1} style={{ flexShrink: 1 }}>
              {stopNameById(from)}
            </Txt>
            <Ionicons name="arrow-forward" size={20} color="#fff" />
            <Txt variant="title" color="#fff" numberOfLines={1} style={{ flexShrink: 1 }}>
              {stopNameById(to)}
            </Txt>
          </View>
          {data ? (
            <Txt variant="label" color="rgba(255,255,255,0.85)" style={{ marginTop: 4 }}>
              {n(data.length)} {t('busesFound')}
            </Txt>
          ) : null}
        </Animated.View>
      </LinearGradient>

      {data && data.length > 0 ? (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 16, paddingBottom: 6 }}>
            <Chip label={`${t('upcoming')} (${n(upcomingCount)})`} active={effectiveMode === 'upcoming'} onPress={() => setMode('upcoming')} icon="flash" />
            <Chip label={t('all')} active={effectiveMode === 'all'} onPress={() => setMode('all')} icon="list" />
            {types.length > 1 &&
              types.map((ty) => (
                <Chip
                  key={ty}
                  label={BUS_TYPE_LABEL[settings.lang][ty] ?? ty}
                  color={busTypeColor[ty]}
                  active={type === ty}
                  onPress={() => setType(type === ty ? null : ty)}
                />
              ))}
          </ScrollView>
        </View>
      ) : null}

      {loading ? (
        <View style={{ padding: 16, gap: 12 }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={130} />
          ))}
        </View>
      ) : error ? (
        <ErrorState onRetry={reload} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(r) => r.trip_id}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.primary} />}
          ListHeaderComponent={stale ? <OfflineBanner /> : undefined}
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 60).springify()}>
              <TripCard
                r={item}
                now={now}
                onPress={() => {
                  maybeShowInterstitial();
                  router.push({ pathname: '/trip/[id]', params: { id: item.trip_id, from, to } });
                }}
              />
              {index === 2 ? <AdBanner placement="results" /> : null}
            </Animated.View>
          )}
          ListFooterComponent={list.length > 0 && list.length < 3 ? <AdBanner placement="results" /> : undefined}
          ListEmptyComponent={
            (data?.length ?? 0) > 0 ? (
              <EmptyState icon="moon-outline" title={t('noBuses')} action={t('showAll')} onAction={() => setMode('all')} />
            ) : (
              <EmptyState
                icon="bus-outline"
                title={t('noBuses')}
                hint={t('noBusesHint')}
                action={t('reportMissing')}
                onAction={() =>
                  router.push({
                    pathname: '/report',
                    params: { kind: 'missing_bus', stopId: from, context: `${stopNameById(from)} → ${stopNameById(to)}` },
                  })
                }
              />
            )
          }
        />
      )}
    </View>
  );
}
