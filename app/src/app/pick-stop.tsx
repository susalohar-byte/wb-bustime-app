import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandHeader } from '@/components/screen-header';
import { SearchBox } from '@/components/search-box';
import { StopRow } from '@/components/stop-row';
import { EmptyState, haptic, Skeleton } from '@/components/ui';
import { filterStops } from '@/lib/search';
import { useApp } from '@/state/app-state';

export default function PickStop() {
  const { field } = useLocalSearchParams<{ field?: string }>();
  const { t, stops, setFromId, setToId, theme, loadingData } = useApp();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    if (q.trim()) return filterStops(stops, q);
    return [...stops].sort((a, b) => Number(b.is_popular) - Number(a.is_popular) || a.name.localeCompare(b.name));
  }, [stops, q]);

  const choose = (id: string) => {
    haptic('light');
    if (field === 'to') setToId(id);
    else setFromId(id);
    router.back();
  };

  // The header scrolls away with the list (it is the list's header) instead of staying pinned.
  const header = (
    <>
      <BrandHeader title={field === 'to' ? t('to') : t('from')} subtitle={t('selectStop')} contentStyle={{ paddingHorizontal: 16 }}>
        <SearchBox value={q} onChangeText={setQ} placeholder={t('searchStops')} autoFocus />
      </BrandHeader>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {!(loadingData && stops.length === 0) ? null : header}
      {loadingData && stops.length === 0 ? (
        <View style={{ padding: 16, gap: 10 }}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={56} />
          ))}
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(s) => s.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
          initialNumToRender={20}
          ListHeaderComponent={
            <View style={{ marginHorizontal: -16, marginBottom: 14 }}>
              {header}
            </View>
          }
          renderItem={({ item }) => <StopRow stop={item} onPress={() => choose(item.id)} />}
          ListEmptyComponent={<EmptyState mood="question" title={t('noResults')} />}
        />
      )}
    </View>
  );
}
