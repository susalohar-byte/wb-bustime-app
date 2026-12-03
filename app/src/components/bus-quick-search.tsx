import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useAds } from '@/ads/ads-context';
import { useFetch } from '@/hooks/use-fetch';
import { fetchBuses } from '@/lib/api';
import { filterBuses } from '@/lib/search';
import { radius } from '@/lib/theme';
import type { BusSummary } from '@/lib/types';
import { useApp } from '@/state/app-state';

import { BusTypeBadge } from './bus-type-badge';
import { SearchBox } from './search-box';
import { Txt } from './ui';

const MAX = 6;

/** Search by bus name right on the home screen: type → matching buses → tap to open the bus's route. */
export function BusQuickSearch() {
  const { theme, t, n, time, config, routes, stopNameById, place, routeLabel, busLabel, loadingData } = useApp();
  const { maybeShowInterstitial } = useAds();
  const [q, setQ] = useState('');
  const ready = !loadingData || routes.length > 0;
  const [partial, setPartial] = useState<BusSummary[] | null>(null);
  const { data: full, loading, error, reload } = useFetch(ready ? `buses:${config.data_version}:${routes.length}` : null, () =>
    fetchBuses(config.data_version, routes, stopNameById, (list) => setPartial(list)),
  );
  const data = full ?? partial;
  const all = useMemo(() => (data ? filterBuses(data, q, 200) : []), [data, q]);
  const list = all.slice(0, MAX);

  return (
    <View>
      <SearchBox value={q} onChangeText={setQ} placeholder={t('searchByBusHint')} />
      {error ? (
        <Pressable onPress={reload} style={{ paddingVertical: 14 }}>
          <Txt variant="label" color={theme.danger}>
            {t('errorHint')} {t('retry')}
          </Txt>
        </Pressable>
      ) : !q.trim() ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, paddingHorizontal: 2 }}>
          {loading ? <ActivityIndicator size="small" color={theme.primary} /> : <Ionicons name="bus" size={16} color={theme.textFaint} />}
          <Txt variant="caption" dim style={{ flex: 1, lineHeight: 19 }}>
            {loading && !data ? t('loadingBuses') : t('typeToSearchBus')}
          </Txt>
        </View>
      ) : list.length === 0 ? (
        <Txt dim style={{ paddingTop: 14, paddingHorizontal: 2 }}>
          {loading ? t('loadingBuses') : t('noResults')}
        </Txt>
      ) : (
        <View style={{ marginTop: 10 }}>
          {list.map((b, i) => (
            <Animated.View key={b.trip_id} entering={FadeInDown.delay(i * 30).duration(180)}>
              <Pressable
                onPress={() => {
                  maybeShowInterstitial();
                  router.push({ pathname: '/trip/[id]', params: { id: b.trip_id } });
                }}
                style={({ pressed }) => [styles.row, { borderColor: theme.border, opacity: pressed ? 0.55 : 1 }]}
                accessibilityRole="button">
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Txt variant="label" numberOfLines={1} style={{ flexShrink: 1, fontSize: 15 }}>
                      {busLabel(b)}
                    </Txt>
                    <BusTypeBadge type={b.bus_type} />
                  </View>
                  <Txt variant="caption" dim numberOfLines={1}>
                    {place(b.origin_name)} → {place(b.destination_name)}
                  </Txt>
                  <Txt variant="caption" faint numberOfLines={1}>
                    {routeLabel(b)}
                  </Txt>
                </View>
                <Txt variant="mono" color={theme.dark ? '#CFC6FF' : theme.primary} style={{ fontSize: 14 }}>
                  {time(b.first_min)}
                </Txt>
                <Ionicons name="chevron-forward" size={16} color={theme.textFaint} />
              </Pressable>
            </Animated.View>
          ))}
          {all.length > MAX ? (
            <Pressable onPress={() => router.push('/buses')} style={styles.more} accessibilityRole="button">
              <Txt variant="label" color={theme.primary}>
                {t('showAll')} ({n(all.length)})
              </Txt>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  more: { alignItems: 'center', paddingTop: 12, paddingBottom: 2, borderRadius: radius.md },
});
