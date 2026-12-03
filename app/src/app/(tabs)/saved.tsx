import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BusTypeBadge } from '@/components/bus-type-badge';
import { Segmented } from '@/components/segmented';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { TabHeader, TabRoot } from '@/components/tab-screen';
import { EmptyState, haptic, IconTile, ListCard, Txt } from '@/components/ui';
import { useApp } from '@/state/app-state';

type Tab = 'trips' | 'searches';

export default function SavedTab() {
  const { theme, t, n, time, stopNameById, savedTrips, savedSearches, toggleSavedTrip, toggleSavedSearch, setFromId, setToId, addRecent, place, busLabel } =
    useApp();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('trips');

  return (
    <TabRoot>
      
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: TAB_BAR_SPACE + insets.bottom }}>
        <View style={{ marginHorizontal: -16, marginBottom: 16 }}>
          <TabHeader title={t('saved')}>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'trips', label: `${t('savedTrips')} (${n(savedTrips.length)})` },
            { value: 'searches', label: `${t('savedSearches')} (${n(savedSearches.length)})` },
          ]}
        />
      </TabHeader>
        </View>
        {tab === 'trips' ? (
          savedTrips.length === 0 ? (
            <EmptyState mood="idle" icon="heart" title={t('savedEmpty')} hint={t('savedEmptyHint')} />
          ) : (
            savedTrips.map((s, i) => (
              <Animated.View key={s.trip_id} entering={FadeInDown.delay(i * 50)} exiting={FadeOut} layout={LinearTransition}>
                <ListCard
                  onPress={() =>
                    router.push({
                      pathname: '/trip/[id]',
                      params: { id: s.trip_id, ...(s.from_id ? { from: s.from_id } : {}), ...(s.to_id ? { to: s.to_id } : {}) },
                    })
                  }>
                  <IconTile icon="bus" />
                  <View style={{ flex: 1, gap: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Txt variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
                        {busLabel(s)}
                      </Txt>
                      <BusTypeBadge type={s.bus_type} />
                    </View>
                    <Txt variant="label" dim numberOfLines={1}>
                      {s.from_id && s.to_id ? `${stopNameById(s.from_id)} → ${stopNameById(s.to_id)}` : place(s.route_name)}
                    </Txt>
                    {s.from_id && s.to_id ? (
                      <Txt variant="caption" dim numberOfLines={2}>
                        {place(s.route_name)}
                      </Txt>
                    ) : null}
                    {s.dep_min != null ? (
                      <Txt variant="mono" color={theme.primary}>
                        {time(s.dep_min)} → {time(s.arr_min)}
                      </Txt>
                    ) : null}
                  </View>
                  <Pressable
                    hitSlop={10}
                    accessibilityLabel="Remove"
                    onPress={() => {
                      haptic('light');
                      toggleSavedTrip(s);
                    }}>
                    <Ionicons name="heart" size={22} color={theme.accent} />
                  </Pressable>
                </ListCard>
              </Animated.View>
            ))
          )
        ) : savedSearches.length === 0 ? (
          <EmptyState mood="idle" icon="bookmark" title={t('savedEmpty')} hint={t('savedEmptyHint')} />
        ) : (
          savedSearches.map((p, i) => (
            <Animated.View key={`${p.from}-${p.to}`} entering={FadeInDown.delay(i * 50)} exiting={FadeOut} layout={LinearTransition}>
              <ListCard
                onPress={() => {
                  setFromId(p.from);
                  setToId(p.to);
                  addRecent(p);
                  router.push({ pathname: '/search', params: { from: p.from, to: p.to } });
                }}>
                <IconTile icon="swap-vertical" />
                <View style={{ flex: 1 }}>
                  <Txt variant="heading" numberOfLines={1}>
                    {stopNameById(p.from)}
                  </Txt>
                  <Txt dim numberOfLines={1}>
                    → {stopNameById(p.to)}
                  </Txt>
                </View>
                <Pressable hitSlop={10} accessibilityLabel="Remove" onPress={() => toggleSavedSearch(p)}>
                  <Ionicons name="heart" size={22} color={theme.accent} />
                </Pressable>
              </ListCard>
            </Animated.View>
          ))
        )}
      </ScrollView>
    </TabRoot>
  );
}

