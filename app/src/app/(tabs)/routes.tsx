import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SearchBox } from '@/components/search-box';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { TabHeader, TabRoot } from '@/components/tab-screen';
import { EmptyState, ErrorState, IconTile, ListCard, OfflineBanner, Skeleton, Txt } from '@/components/ui';
import { radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

export default function RoutesTab() {
  const { theme, t, n, routes, stopMap, stopNameById, loadingData, dataError, dataStale, reload, routeLabel } = useApp();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    const rows = !query
      ? routes
      : routes.filter((r) => {
          if (r.name.toLowerCase().includes(query) || (r.name_bn ?? '').includes(q.trim()) || (r.code ?? '').toLowerCase().includes(query))
            return true;
          // routes passing through a matching stop
          return r.stop_ids.some((id) => {
            const s = stopMap.get(id);
            return !!s && (s.name.toLowerCase().includes(query) || (s.name_bn ?? '').includes(q.trim()));
          });
        });
    return [...rows].sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || a.name.localeCompare(b.name));
  }, [routes, q, stopMap]);

  // The header scrolls away with the list (it is the list's header) instead of staying pinned.
  const header = (
    <>
      <TabHeader title={t('routes')} subtitle={`${n(routes.length)} ${t('routesCount')}`}>
        <SearchBox value={q} onChangeText={setQ} placeholder={t('searchRoutes')} />
      </TabHeader>
    </>
  );

  return (
    <TabRoot>
      {!(loadingData && routes.length === 0) && !(dataError && routes.length === 0) ? null : header}
      {loadingData && routes.length === 0 ? (
        <View style={{ padding: 16, gap: 10 }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={96} />
          ))}
        </View>
      ) : dataError && routes.length === 0 ? (
        <ErrorState onRetry={reload} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(r) => r.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={theme.primary}
              onRefresh={async () => {
                setRefreshing(true);
                await reload();
                setRefreshing(false);
              }}
            />
          }
          ListHeaderComponent={
            <View style={{ marginHorizontal: -16, marginBottom: 14 }}>
              {header}
              <View style={{ paddingHorizontal: 16 }}>{dataStale ? <OfflineBanner /> : undefined}</View>
            </View>
          }
          ListEmptyComponent={<EmptyState mood="question" title={t('noResults')} />}
          renderItem={({ item, index }) => {
            const first = item.stop_ids[0];
            const last = item.stop_ids[item.stop_ids.length - 1];
            const via = item.stop_ids.slice(1, -1).map((id) => stopNameById(id)).filter(Boolean);
            return (
              <Animated.View entering={FadeInDown.delay(Math.min(index, 10) * 45).springify()}>
                <ListCard onPress={() => router.push({ pathname: '/route/[id]', params: { id: item.id } })}>
                  <IconTile icon={item.is_featured ? 'flame' : 'bus'} tone={item.is_featured ? 'pink' : 'lime'} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Txt variant="heading" numberOfLines={3}>
                      {routeLabel(item)}
                    </Txt>
                    <Txt variant="label" dim numberOfLines={1}>
                      {stopNameById(first)} → {stopNameById(last)}
                    </Txt>
                    {via.length > 0 ? (
                      <Txt variant="caption" dim numberOfLines={1}>
                        {t('via')}: {via.join(' • ')}
                      </Txt>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    {item.code ? (
                      <View style={[styles.code, { backgroundColor: theme.highlight }]}>
                        <Txt variant="caption" color={theme.onHighlight} style={{ fontWeight: '800' }}>
                          {item.code}
                        </Txt>
                      </View>
                    ) : null}
                    <Txt variant="caption" dim>
                      {n(item.stop_ids.length)} {t('stops')}
                    </Txt>
                  </View>
                </ListCard>
              </Animated.View>
            );
          }}
        />
      )}
    </TabRoot>
  );
}

const styles = StyleSheet.create({
  code: { paddingHorizontal: 9, paddingVertical: 1, borderRadius: radius.pill },
});
