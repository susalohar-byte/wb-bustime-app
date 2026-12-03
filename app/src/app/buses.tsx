import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { BusTypeBadge } from '@/components/bus-type-badge';
import { ScreenHeader } from '@/components/screen-header';
import { SearchBox } from '@/components/search-box';
import { EmptyState, ErrorState, PressableScale, Txt } from '@/components/ui';
import { useFetch } from '@/hooks/use-fetch';
import { fetchBuses } from '@/lib/api';
import { radius } from '@/lib/theme';
import type { BusSummary } from '@/lib/types';
import { useApp } from '@/state/app-state';

const norm = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Search every bus by its name, number or operator. */
export default function BusesScreen() {
  const { theme, t, n, time, settings, config, routes, stopNameById, loadingData } = useApp();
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

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenHeader title={t('busesTitle')} subtitle={data ? `${n(data.length)} ${t('trips')}` : undefined} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <SearchBox value={q} onChangeText={setQ} placeholder={t('searchByBusHint')} autoFocus />
      </View>
      {error ? (
        <ErrorState onRetry={reload} />
      ) : !data ? (
        <View style={{ alignItems: 'center', paddingTop: 48, gap: 12 }}>
          <ActivityIndicator color={theme.primary} size="large" />
          <Txt dim>{t('loadingBuses')}</Txt>
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(b) => b.trip_id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: insets.bottom + 24 }}
          ListHeaderComponent={
            loading && partial ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <ActivityIndicator color={theme.primary} size="small" />
                <Txt variant="caption" dim>
                  {t('loadingBuses')} {n(Math.round((partial.done / Math.max(1, partial.total)) * 100))}%
                </Txt>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            q.trim() ? (
              <EmptyState icon="search" title={t('noResults')} />
            ) : (
              <EmptyState icon="bus-outline" title={t('searchByBus')} hint={t('typeToSearchBus')} />
            )
          }
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 35).duration(220)}>
              <PressableScale
                scaleTo={0.97}
                onPress={() => {
                  maybeShowInterstitial();
                  router.push({ pathname: '/trip/[id]', params: { id: item.trip_id } });
                }}
                style={[styles.row, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={[styles.icon, { backgroundColor: theme.primary + '1C' }]}>
                  <Ionicons name="bus" size={20} color={theme.primary} />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Txt variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {item.bus_name || item.route_name}
                    </Txt>
                    <BusTypeBadge type={item.bus_type} />
                  </View>
                  <Txt variant="caption" dim numberOfLines={1}>
                    {item.origin_name} → {item.destination_name}
                  </Txt>
                  <Txt variant="caption" faint numberOfLines={1}>
                    {[item.bus_number, settings.lang === 'bn' && item.route_name_bn ? item.route_name_bn : item.route_name]
                      .filter(Boolean)
                      .join(' • ')}
                  </Txt>
                </View>
                <Txt variant="mono" color={theme.primary}>
                  {time(item.first_min)}
                </Txt>
              </PressableScale>
            </Animated.View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
