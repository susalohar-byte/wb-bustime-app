import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BusTypeBadge } from '@/components/bus-type-badge';
import { Segmented } from '@/components/segmented';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { TabHeader, TabRoot } from '@/components/tab-screen';
import { EmptyState, haptic, PressableScale, Txt } from '@/components/ui';
import { radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

type Tab = 'trips' | 'searches';

export default function SavedTab() {
  const { theme, t, time, stopNameById, savedTrips, savedSearches, toggleSavedTrip, toggleSavedSearch, setFromId, setToId, addRecent } =
    useApp();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('trips');

  return (
    <TabRoot>
      <TabHeader title={t('saved')} />
      <View style={{ paddingHorizontal: 16 }}>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'trips', label: `${t('savedTrips')} (${savedTrips.length})` },
            { value: 'searches', label: `${t('savedSearches')} (${savedSearches.length})` },
          ]}
        />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: TAB_BAR_SPACE + insets.bottom }}>
        {tab === 'trips' ? (
          savedTrips.length === 0 ? (
            <EmptyState icon="heart-outline" title={t('savedEmpty')} hint={t('savedEmptyHint')} />
          ) : (
            savedTrips.map((s, i) => (
              <Animated.View key={s.trip_id} entering={FadeInDown.delay(i * 50)} exiting={FadeOut} layout={LinearTransition}>
                <PressableScale
                  scaleTo={0.97}
                  onPress={() =>
                    router.push({
                      pathname: '/trip/[id]',
                      params: { id: s.trip_id, ...(s.from_id ? { from: s.from_id } : {}), ...(s.to_id ? { to: s.to_id } : {}) },
                    })
                  }
                  style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Txt variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
                        {s.bus_name || s.route_name}
                      </Txt>
                      <BusTypeBadge type={s.bus_type} />
                    </View>
                    <Txt variant="caption" dim numberOfLines={1}>
                      {s.from_id && s.to_id ? `${stopNameById(s.from_id)} → ${stopNameById(s.to_id)}` : s.route_name}
                    </Txt>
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
                </PressableScale>
              </Animated.View>
            ))
          )
        ) : savedSearches.length === 0 ? (
          <EmptyState icon="bookmark-outline" title={t('savedEmpty')} hint={t('savedEmptyHint')} />
        ) : (
          savedSearches.map((p, i) => (
            <Animated.View key={`${p.from}-${p.to}`} entering={FadeInDown.delay(i * 50)} exiting={FadeOut} layout={LinearTransition}>
              <PressableScale
                scaleTo={0.97}
                onPress={() => {
                  setFromId(p.from);
                  setToId(p.to);
                  addRecent(p);
                  router.push({ pathname: '/search', params: { from: p.from, to: p.to } });
                }}
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={[styles.icon, { backgroundColor: theme.primary + '1C' }]}>
                  <Ionicons name="swap-vertical" size={18} color={theme.primary} />
                </View>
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
              </PressableScale>
            </Animated.View>
          ))
        )}
      </ScrollView>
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
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
