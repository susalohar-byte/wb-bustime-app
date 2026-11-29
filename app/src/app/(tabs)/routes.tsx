import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SearchBox } from '@/components/search-box';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { TabHeader, TabRoot } from '@/components/tab-screen';
import { EmptyState, ErrorState, OfflineBanner, PressableScale, Skeleton, Txt } from '@/components/ui';
import { radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

export default function RoutesTab() {
  const { theme, t, n, routes, stopMap, stopNameById, settings, loadingData, dataError, dataStale, reload } = useApp();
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

  return (
    <TabRoot>
      <TabHeader title={t('routes')} subtitle={`${n(routes.length)} ${t('routes')}`} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <SearchBox value={q} onChangeText={setQ} placeholder={t('searchRoutes')} />
      </View>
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
          contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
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
          ListHeaderComponent={dataStale ? <OfflineBanner /> : undefined}
          ListEmptyComponent={<EmptyState icon="git-branch-outline" title={t('noResults')} />}
          renderItem={({ item, index }) => {
            const first = item.stop_ids[0];
            const last = item.stop_ids[item.stop_ids.length - 1];
            const via = item.stop_ids.slice(1, -1).map((id) => stopNameById(id)).filter(Boolean);
            return (
              <Animated.View entering={FadeInDown.delay(Math.min(index, 10) * 45).springify()}>
                <PressableScale
                  scaleTo={0.97}
                  onPress={() => router.push({ pathname: '/route/[id]', params: { id: item.id } })}
                  style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <View style={[styles.icon, { backgroundColor: (item.is_featured ? theme.accent : theme.primary) + '1C' }]}>
                    <Ionicons name={item.is_featured ? 'flame' : 'bus'} size={20} color={item.is_featured ? theme.accent : theme.primary} />
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Txt variant="heading" numberOfLines={1}>
                      {settings.lang === 'bn' && item.name_bn ? item.name_bn : item.name}
                    </Txt>
                    <Txt variant="caption" dim numberOfLines={1}>
                      {stopNameById(first)} → {stopNameById(last)}
                    </Txt>
                    {via.length > 0 ? (
                      <Txt variant="caption" faint numberOfLines={1}>
                        {t('via')}: {via.join(' • ')}
                      </Txt>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    {item.code ? (
                      <Txt variant="caption" color={theme.primary} style={{ fontWeight: '800' }}>
                        {item.code}
                      </Txt>
                    ) : null}
                    <Txt variant="caption" faint>
                      {n(item.stop_ids.length)} {t('stops')}
                    </Txt>
                  </View>
                </PressableScale>
              </Animated.View>
            );
          }}
        />
      )}
    </TabRoot>
  );
}

const styles = StyleSheet.create({
  card: {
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
