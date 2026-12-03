import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { BusTypeBadge } from '@/components/bus-type-badge';
import { BrandHeader } from '@/components/screen-header';
import { SearchBox } from '@/components/search-box';
import { EmptyState, ErrorState, IconTile, ListCard, LoadingState, Txt } from '@/components/ui';
import { useFetch } from '@/hooks/use-fetch';
import { fetchBuses } from '@/lib/api';
import type { BusSummary } from '@/lib/types';
import { useApp } from '@/state/app-state';

const norm = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Search every bus by its name, number or operator. */
export default function BusesScreen() {
  const { theme, t, n, time, config, routes, stopNameById, loadingData, place, routeLabel } = useApp();
  const { maybeShowInterstitial } = useAds();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const ready = !loadingData || routes.length > 0;
  // while the full list is still loading, already-fetched buses are searchable
  const [partial, setPartial] = useState<{ list: BusSummary[]; done: number; total: number } | null>(null);
  const { data: full, error, loading, reload } = useFetch(ready ? `buses:${config.data_version}:${routes.length}` : null, () =>
    fetchBuses(config.data_version, routes, stopNameById, (list, done, total) => setPartial({ list, done, total })),
  );
  const data = full ?? partial?.list ?? null;

  const list = useMemo(() => {
    const term = norm(q);
    if (!data || !term) return [];
    const scored: { b: BusSummary; score: number }[] = [];
    for (const b of data) {
      const name = norm(b.bus_name);
      const hay = `${name} ${norm(b.bus_number)} ${norm(b.operator)}`;
      let score = -1;
      if (name === term) score = 100;
      else if (name.startsWith(term)) score = 80;
      else if (name.split(' ').some((w) => w.startsWith(term))) score = 60;
      else if (hay.includes(term)) score = 40;
      if (score >= 0) scored.push({ b, score });
    }
    scored.sort((x, y) => y.score - x.score || (x.b.first_min ?? 9999) - (y.b.first_min ?? 9999));
    return scored.slice(0, 150).map((x) => x.b);
  }, [data, q]);

  // The header scrolls away with the list (it is the list's header) instead of staying pinned.
  const header = (
    <>
      <BrandHeader title={t('busesTitle')} subtitle={data ? `${n(data.length)} ${t('trips')}` : undefined} contentStyle={{ paddingHorizontal: 16 }}>
        <SearchBox value={q} onChangeText={setQ} placeholder={t('searchByBusHint')} autoFocus />
      </BrandHeader>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {!error && !!data ? null : header}
      {error ? (
        <ErrorState onRetry={reload} />
      ) : !data ? (
        <LoadingState label={t('loadingBuses')} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(b) => b.trip_id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
          ListHeaderComponent={
            <View style={{ marginHorizontal: -16, marginBottom: 14 }}>
              {header}
              <View style={{ paddingHorizontal: 16 }}>{loading && partial ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <ActivityIndicator color={theme.primary} size="small" />
                <Txt variant="caption" dim>
                  {t('loadingBuses')} {n(Math.round((partial.done / Math.max(1, partial.total)) * 100))}%
                </Txt>
              </View>
            ) : undefined}</View>
            </View>
          }
          ListEmptyComponent={
            q.trim() ? (
              <EmptyState mood="question" title={t('noResults')} />
            ) : (
              <EmptyState mood="idle" icon="search" title={t('searchByBus')} hint={t('typeToSearchBus')} />
            )
          }
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 35).duration(220)}>
              <ListCard
                onPress={() => {
                  maybeShowInterstitial();
                  router.push({ pathname: '/trip/[id]', params: { id: item.trip_id } });
                }}>
                <IconTile icon="bus" />
                <View style={{ flex: 1, gap: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Txt variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {item.bus_name || routeLabel(item)}
                    </Txt>
                    <BusTypeBadge type={item.bus_type} />
                  </View>
                  <Txt variant="label" dim numberOfLines={1}>
                    {place(item.origin_name)} → {place(item.destination_name)}
                  </Txt>
                  <Txt variant="caption" dim numberOfLines={1}>
                    {[item.bus_number, routeLabel(item)]
                      .filter(Boolean)
                      .join(' • ')}
                  </Txt>
                </View>
                <View style={{ backgroundColor: theme.tint, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 }}>
                  <Txt variant="mono" color={theme.dark ? '#CFC6FF' : theme.primary}>
                    {time(item.first_min)}
                  </Txt>
                </View>
              </ListCard>
            </Animated.View>
          )}
        />
      )}
    </View>
  );
}

