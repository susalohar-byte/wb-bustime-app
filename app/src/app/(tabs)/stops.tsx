import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SearchBox } from '@/components/search-box';
import { StopRow } from '@/components/stop-row';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { TabHeader, TabRoot } from '@/components/tab-screen';
import { Chip, EmptyState, ErrorState, OfflineBanner, Skeleton } from '@/components/ui';
import { filterStops } from '@/lib/search';
import { useApp } from '@/state/app-state';

const OTHER_STATES = new Set(['Assam', 'Jharkhand', 'Sikkim', 'Bihar', 'Odisha']);

export default function StopsTab() {
  const { t, n, stops, loadingData, dataError, dataStale, reload, districtName } = useApp();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState<string | null>(null);

  const districts = useMemo(
    // only West Bengal districts as filter chips (stops in neighbouring states stay searchable)
    () => Array.from(new Set(stops.map((s) => s.district).filter((d): d is string => !!d && !OTHER_STATES.has(d)))).sort(),
    [stops],
  );
  const list = useMemo(() => {
    const base = district ? stops.filter((s) => s.district === district) : stops;
    return filterStops(base, q, 2000);
  }, [stops, q, district]);

  // The header scrolls away with the list (it is the list's header) instead of staying pinned.
  const header = (
    <>
      <TabHeader title={t('stops')} subtitle={`${n(stops.length)} ${t('stopsCount')}`}>
        <SearchBox value={q} onChangeText={setQ} placeholder={t('searchStops')} />
      </TabHeader>
      {districts.length > 1 ? (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }}>
            <Chip label={t('all')} active={!district} onPress={() => setDistrict(null)} />
            {districts.map((d) => (
              <Chip key={d} label={districtName(d)} active={district === d} onPress={() => setDistrict(district === d ? null : d)} />
            ))}
          </ScrollView>
        </View>
      ) : null}
    </>
  );

  return (
    <TabRoot>
      {!(loadingData && stops.length === 0) && !(dataError && stops.length === 0) ? null : header}
      {loadingData && stops.length === 0 ? (
        <View style={{ padding: 16, gap: 10 }}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={56} />
          ))}
        </View>
      ) : dataError && stops.length === 0 ? (
        <ErrorState onRetry={reload} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(s) => s.id}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={20}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
          ListHeaderComponent={
            <View style={{ marginHorizontal: -16, marginBottom: 14 }}>
              {header}
              <View style={{ paddingHorizontal: 16 }}>{dataStale ? <OfflineBanner /> : undefined}</View>
            </View>
          }
          ListEmptyComponent={<EmptyState mood="question" title={t('noResults')} />}
          renderItem={({ item }) => (
            <StopRow stop={item} onPress={() => router.push({ pathname: '/stop/[id]', params: { id: item.id } })} />
          )}
        />
      )}
    </TabRoot>
  );
}
