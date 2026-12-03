import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SearchBox } from '@/components/search-box';
import { StopRow } from '@/components/stop-row';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { TabHeader, TabRoot } from '@/components/tab-screen';
import { Chip, EmptyState, ErrorState, OfflineBanner, Skeleton, Txt } from '@/components/ui';
import { stopArea } from '@/lib/geo';
import { filterStops } from '@/lib/search';
import type { Stop } from '@/lib/types';
import { useApp } from '@/state/app-state';

const OTHER_STATES = new Set(['Assam', 'Jharkhand', 'Sikkim', 'Bihar', 'Odisha']);

/** Bus stands, listed district by district and block (sub-district) by block. */
export default function StopsTab() {
  const { theme, t, n, stops, routes, loadingData, dataError, dataStale, reload, districtName } = useApp();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState<string | null>(null);

  const districts = useMemo(
    // only West Bengal districts as filter chips (stops in neighbouring states stay searchable)
    () => Array.from(new Set(stops.map((s) => s.district).filter((d): d is string => !!d && !OTHER_STATES.has(d)))).sort(),
    [stops],
  );
  // how many routes pass each stand
  const routeCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of routes) for (const id of new Set(r.stop_ids)) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [routes]);

  const sections = useMemo(() => {
    const base = district ? stops.filter((s) => s.district === district) : stops;
    const list = filterStops(base, q, 2000);
    const groups = new Map<string, { district: string; block: string; data: Stop[] }>();
    for (const s of list) {
      const d = s.district ?? '';
      const b = stopArea(s).block ?? '';
      const key = `${d}|${b}`;
      const g = groups.get(key) ?? { district: d, block: b, data: [] };
      g.data.push(s);
      groups.set(key, g);
    }
    return [...groups.values()]
      .sort((a, b) => Number(!a.district) - Number(!b.district) || a.district.localeCompare(b.district) || Number(!a.block) - Number(!b.block) || a.block.localeCompare(b.block))
      .map((g) => ({ ...g, key: `${g.district}|${g.block}`, data: g.data.sort((a, b) => Number(b.is_popular) - Number(a.is_popular) || a.name.localeCompare(b.name)) }));
  }, [stops, q, district]);

  // The header scrolls away with the list (it is the list's header) instead of staying pinned.
  const header = (
    <>
      <TabHeader title={t('busStands')} subtitle={`${n(stops.length)} ${t('stopsCount')} • ${t('standsSub')}`}>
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
        <SectionList
          sections={sections}
          keyExtractor={(s) => s.id}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled={false}
          initialNumToRender={20}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
          ListHeaderComponent={
            <View style={{ marginHorizontal: -16, marginBottom: 6 }}>
              {header}
              <View style={{ paddingHorizontal: 16 }}>{dataStale ? <OfflineBanner /> : undefined}</View>
            </View>
          }
          ListEmptyComponent={<EmptyState mood="question" title={t('noResults')} />}
          renderSectionHeader={({ section }) => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, marginBottom: 8 }}>
              <View style={{ width: 4, height: 18, borderRadius: 2, backgroundColor: theme.accent }} />
              <Txt variant="label" style={{ flexShrink: 1 }} numberOfLines={1}>
                {section.district ? districtName(section.district) : t('otherArea')}
                {section.block ? `  ›  ${section.block} ${t('blockWord')}` : ''}
              </Txt>
              <Txt variant="caption" faint>
                {n(section.data.length)}
              </Txt>
            </View>
          )}
          renderItem={({ item }) => (
            <StopRow
              stop={item}
              onPress={() => router.push({ pathname: '/stop/[id]', params: { id: item.id } })}
              right={
                routeCount.get(item.id) ? (
                  <View style={{ backgroundColor: theme.tint, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4 }}>
                    <Txt variant="caption" color={theme.dark ? '#CFC6FF' : theme.primary} style={{ fontWeight: '800' }}>
                      {n(routeCount.get(item.id) ?? 0)} {t('routesTab')}
                    </Txt>
                  </View>
                ) : undefined
              }
            />
          )}
        />
      )}
    </TabRoot>
  );
}
