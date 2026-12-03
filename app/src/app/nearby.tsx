import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Linking, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandHeader, HeaderIcon } from '@/components/screen-header';
import { EmptyState, IconTile, ListCard, LoadingState, PressableScale, PrimaryButton, Txt } from '@/components/ui';
import { nearestStops, openDirections, stopCoord } from '@/lib/geo';
import { palette, radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

type State =
  | { kind: 'locating' }
  | { kind: 'denied'; canAsk: boolean }
  | { kind: 'failed' }
  | { kind: 'ok'; lat: number; lng: number };

/** Stops nearest to the user's current location; tap one to see every bus passing it. */
export default function NearbyScreen() {
  const { theme, t, n, stops, stopName, settings, setFromId, districtName } = useApp();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: 'locating' });

  const locate = useCallback(async () => {
    setState({ kind: 'locating' });
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return setState({ kind: 'denied', canAsk: perm.canAskAgain });
      // a recent fix is good enough for "which stop is closest" and returns instantly
      const last = await Location.getLastKnownPositionAsync({ maxAge: 3 * 60 * 1000 }).catch(() => null);
      if (last) setState({ kind: 'ok', lat: last.coords.latitude, lng: last.coords.longitude });
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setState({ kind: 'ok', lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch {
      setState((s) => (s.kind === 'ok' ? s : { kind: 'failed' }));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void locate();
  }, [locate]);

  const near = useMemo(
    () => (state.kind === 'ok' ? nearestStops(stops, { lat: state.lat, lng: state.lng }, 15) : []),
    [state, stops],
  );

  const dist = (km: number) => (km < 1 ? `${n(Math.max(50, Math.round(km * 20) * 50))} ${t('mAway')}` : `${n(km < 10 ? km.toFixed(1) : Math.round(km))} ${t('kmAway')}`);

  // The header scrolls away with the list (it is the list's header) instead of staying pinned.
  const header = (
    <>
      <BrandHeader
        title={t('nearbyTitle')}
        right={<HeaderIcon light icon="refresh" label={t('retry')} onPress={() => void locate()} />}
      />
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {state.kind === 'ok' ? null : header}
      {state.kind === 'locating' ? (
        <LoadingState label={t('locating')} />
      ) : state.kind === 'denied' ? (
        <EmptyState
          mood="question"
          icon="location"
          title={t('locationDenied')}
          hint={t('locationDeniedHint')}
          action={state.canAsk ? t('retry') : t('openSettings')}
          onAction={() => (state.canAsk ? void locate() : void Linking.openSettings().catch(() => {}))}
        />
      ) : state.kind === 'failed' ? (
        <EmptyState mood="oops" icon="location" title={t('locationFailed')} hint={t('locationFailedHint')} action={t('retry')} onAction={() => void locate()} />
      ) : (
        <FlatList
          data={near.slice(1)}
          keyExtractor={(x) => x.stop.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
          ListEmptyComponent={near.length === 0 ? <EmptyState mood="question" icon="location" title={t('noNearbyStops')} /> : undefined}
          ListHeaderComponent={
            <View style={{ marginHorizontal: -16, marginBottom: 14 }}>
              {header}
              <View style={{ paddingHorizontal: 16 }}>{near[0] ? (
              <Animated.View entering={FadeInDown.springify()}>
                <View style={{ backgroundColor: palette.navy, borderRadius: radius.xl, padding: 18, marginBottom: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="navigate" size={14} color={palette.lime} />
                    <Txt variant="caption" color={palette.lime} style={{ fontWeight: '800', letterSpacing: 0.5 }}>
                      {t('nearestStop').toUpperCase()}
                    </Txt>
                  </View>
                  <Txt variant="display" color="#fff" numberOfLines={2} style={{ marginTop: 6 }}>
                    {stopName(near[0].stop)}
                  </Txt>
                  <Txt variant="label" color="rgba(255,255,255,0.8)" style={{ marginTop: 2 }}>
                    {[settings.lang === 'bn' ? near[0].stop.name : near[0].stop.name_bn, districtName(near[0].stop.district), dist(near[0].km)].filter(Boolean).join(' • ')}
                  </Txt>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
                    <View style={{ flex: 1 }}>
                    <PrimaryButton
                      label={t('seeBuses')}
                      icon="bus"
                      onPress={() => router.push({ pathname: '/stop/[id]', params: { id: near[0].stop.id } })}
                      style={{ backgroundColor: palette.lime }}
                      textColor={palette.navy}
                    />
                    </View>
                    <PressableScale
                      onPress={() => {
                        setFromId(near[0].stop.id);
                        router.navigate('/');
                      }}
                      accessibilityRole="button"
                      style={{ paddingHorizontal: 16, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)' }}>
                      <Txt variant="label" color="#fff">
                        {t('from')} ✓
                      </Txt>
                    </PressableScale>
                  </View>
                  <PressableScale
                    onPress={() => openDirections(stopCoord(near[0].stop), near[0].stop.name)}
                    accessibilityRole="button"
                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10, minHeight: 48, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.12)' }}>
                    <Ionicons name="navigate-circle" size={20} color={palette.lime} />
                    <Txt variant="label" color="#fff">
                      {t('directions')}
                    </Txt>
                  </PressableScale>
                </View>
              </Animated.View>
            ) : undefined}</View>
            </View>
          }
          ListFooterComponent={
            near.length > 0 ? (
              <Txt variant="caption" faint style={{ textAlign: 'center', marginTop: 10 }}>
                {t('mapData')}
              </Txt>
            ) : undefined
          }
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 40).duration(220)}>
              <ListCard onPress={() => router.push({ pathname: '/stop/[id]', params: { id: item.stop.id } })}>
                <IconTile icon="location" tone="tint" />
                <View style={{ flex: 1, gap: 1 }}>
                  <Txt variant="heading" numberOfLines={1}>
                    {stopName(item.stop)}
                  </Txt>
                  <Txt variant="caption" dim numberOfLines={1}>
                    {[settings.lang === 'bn' ? item.stop.name : item.stop.name_bn, districtName(item.stop.district)].filter(Boolean).join(' • ')}
                  </Txt>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Txt variant="label" color={theme.dark ? '#CFC6FF' : theme.primary}>
                    {dist(item.km)}
                  </Txt>
                  <PressableScale
                    onPress={() => openDirections(stopCoord(item.stop), item.stop.name)}
                    accessibilityRole="button"
                    accessibilityLabel={t('directions')}
                    hitSlop={8}>
                    <Ionicons name="navigate-circle" size={26} color={theme.accent} />
                  </PressableScale>
                </View>
              </ListCard>
            </Animated.View>
          )}
        />
      )}
    </View>
  );
}
