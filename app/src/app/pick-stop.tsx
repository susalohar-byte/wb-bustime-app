import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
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

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenHeader title={field === 'to' ? t('to') : t('from')} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <SearchBox value={q} onChangeText={setQ} placeholder={t('searchStops')} autoFocus />
      </View>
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
          renderItem={({ item }) => <StopRow stop={item} onPress={() => choose(item.id)} />}
          ListEmptyComponent={<EmptyState icon="search" title={t('noResults')} />}
        />
      )}
    </View>
  );
}
