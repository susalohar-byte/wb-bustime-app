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

export default function StopsTab() {
  const { t, n, stops, loadingData, dataError, dataStale, reload } = useApp();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState<string | null>(null);

  const districts = useMemo(
    () => Array.from(new Set(stops.map((s) => s.district).filter((d): d is string => !!d))).sort(),
    [stops],
  );
  const list = useMemo(() => {
    const base = district ? stops.filter((s) => s.district === district) : stops;
    return filterStops(base, q, 2000);
  }, [stops, q, district]);

  return (
    <TabRoot>
      <TabHeader title={t('stops')} subtitle={`${n(stops.length)} ${t('stops')}`} />
      <View style={{ paddingHorizontal: 16 }}>
        <SearchBox value={q} onChangeText={setQ} placeholder={t('searchStops')} />
      </View>
      {districts.length > 1 ? (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
            <Chip label={t('all')} active={!district} onPress={() => setDistrict(null)} />
            {districts.map((d) => (
              <Chip key={d} label={d} active={district === d} onPress={() => setDistrict(district === d ? null : d)} />
            ))}
          </ScrollView>
        </View>
      ) : null}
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
          ListHeaderComponent={dataStale ? <OfflineBanner /> : undefined}
          ListEmptyComponent={<EmptyState icon="location-outline" title={t('noResults')} />}
          renderItem={({ item }) => (
            <StopRow stop={item} onPress={() => router.push({ pathname: '/stop/[id]', params: { id: item.id } })} />
          )}
        />
      )}
    </TabRoot>
  );
}
