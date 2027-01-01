import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useIsFocused } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInRight, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { AdBanner } from '@/ads/ad-banner';
import { Wordmark } from '@/components/brand';
import { currentVersionCode, SoftUpdateBanner } from '@/components/gates';
import { GetAppBanner } from '@/components/get-app-banner';
import { StopCombo } from '@/components/stop-combo';
import { RealMap } from '@/components/real-map';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { Chip, haptic, IconTile, OfflineBanner, PressableScale, PrimaryButton, SectionTitle, Skeleton, surface, Txt, type IconName } from '@/components/ui';
import { palette, radius } from '@/lib/theme';
import { fetchBuses } from '@/lib/api';
import { useApp } from '@/state/app-state';

// featured route cards: flat colours from the logo (no gradients anywhere in the app)
const ROUTE_COLORS = ['#6C4CF1', '#1D1640', '#4B2FD6', '#2A1F6B'];

function notify(msg: string) {
  if (Platform.OS === 'web') window.alert(msg);
  else Alert.alert('', msg);
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const app = useApp();
  const { theme, t, settings, config, fromId, toId, setFromId, setToId, stopNameById, recents, routes, stops } = app;
  const { maybeShowInterstitial } = useAds();
  const focused = useIsFocused();
  const [refreshing, setRefreshing] = useState(false);
  const [openField, setOpenField] = useState<'from' | 'to' | null>(null);
  const win = useWindowDimensions();
  // Pre-load the bus list a few seconds after the home screen appears, so searching by bus name is instant.
  const dataVersion = config.data_version;
  useEffect(() => {
    if (routes.length === 0 || dataVersion <= 0) return;
    const id = setTimeout(() => void fetchBuses(dataVersion, routes, stopNameById).catch(() => {}), 2500);
    return () => clearTimeout(id);
  }, [dataVersion, routes, stopNameById]);
  const rot = useSharedValue(0);
  const swapStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.get()}deg` }] }));
  // The first screenful is the map with the from / to card at its foot, just above the tab bar;
  // everything else is below, reached by scrolling.
  const CARD_H = 232;
  const mapH = Math.round(Math.max(300, win.height - CARD_H - TAB_BAR_SPACE - insets.bottom + 30));
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // a stop list that opens inside the card needs room: bring the card up to the top
  useEffect(() => {
    if (openField) scroller.current?.scrollTo({ y: mapH - 90, animated: true });
  }, [openField, mapH]);

  // tapping a stand on the map: first tap = from, second = to, a third starts over
  const pickOnMap = (id: string) => {
    haptic('light');
    setOpenField(null);
    if (!fromId || toId) {
      setFromId(id);
      if (toId) setToId(null);
    } else if (id !== fromId) setToId(id);
  };

  const swap = () => {
    haptic('medium');
    rot.set(withSpring(rot.get() + 180, { damping: 14 }));
    setFromId(toId);
    setToId(fromId);
  };

  const go = (from: string | null, to: string | null) => {
    if (!from || !to) return notify(t('pickBoth'));
    if (from === to) return notify(t('sameStop'));
    app.addRecent({ from, to });
    maybeShowInterstitial();
    router.push({ pathname: '/search', params: { from, to } });
  };

  const featured = routes.filter((r) => r.is_featured).slice(0, 10);
  const announcement =
    config.announcement_active && (settings.lang === 'bn' ? config.announcement_bn || config.announcement : config.announcement || config.announcement_bn);
  const showSoftUpdate = config.latest_version_code > currentVersionCode();

  return (
    <ScrollView
      ref={scroller}
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + insets.bottom }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={theme.primary}
          onRefresh={async () => {
            setRefreshing(true);
            await app.reload();
            setRefreshing(false);
          }}
        />
      }>
      {/* the map is the hero: every bus stand at its real place */}
      <View>
        <RealMap height={mapH} fromId={fromId} toId={toId} onPick={pickOnMap} active={focused} />
        <View style={[styles.mapTop, { top: insets.top + 10 }]} pointerEvents="box-none">
          <View style={styles.brandPill}>
            <Wordmark size={15} />
          </View>
          <Pressable onPress={() => router.push('/nearby')} accessibilityRole="button" accessibilityLabel={t('nearMe')} style={[styles.roundBtn, { backgroundColor: theme.card }]}>
            <Ionicons name="locate" size={20} color={theme.primary} />
          </Pressable>
        </View>
        {!fromId && stops.length > 0 ? (
          <Animated.View entering={FadeIn.delay(600)} style={[styles.hint, { top: insets.top + 58 }]} pointerEvents="none">
            <Ionicons name="finger-print" size={13} color={palette.lime} />
            <Txt variant="caption" color="#fff" style={{ fontWeight: '700' }}>
              {t('mapHint')}
            </Txt>
          </Animated.View>
        ) : null}
      </View>

      {/* Search card, lifted over the map */}
      <Animated.View entering={FadeInDown.delay(120).duration(220)} style={{ paddingHorizontal: 16, marginTop: -30 }}>
        <View style={[surface(theme, 3), styles.searchCard]}>
          <StopCombo
            label={t('from')}
            valueId={fromId}
            excludeId={toId}
            dotColor={theme.primary}
            open={openField === 'from'}
            onOpenChange={(o) => setOpenField(o ? 'from' : (cur) => (cur === 'from' ? null : cur))}
            onSelect={setFromId}
            onBrowseAll={() => router.push({ pathname: '/pick-stop', params: { field: 'from' } })}
          />
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <StopCombo
            label={t('to')}
            valueId={toId}
            excludeId={fromId}
            dotColor={theme.accent}
            open={openField === 'to'}
            onOpenChange={(o) => setOpenField(o ? 'to' : (cur) => (cur === 'to' ? null : cur))}
            onSelect={setToId}
            onBrowseAll={() => router.push({ pathname: '/pick-stop', params: { field: 'to' } })}
          />
          {openField ? null : (
            <Pressable
              onPress={swap}
              accessibilityRole="button"
              accessibilityLabel={t('swap')}
              style={[styles.swap, { top: 42, right: 16, backgroundColor: theme.highlight, borderColor: theme.card }]}>
              <Animated.View style={swapStyle}>
                <Ionicons name="swap-vertical" size={20} color={theme.onHighlight} />
              </Animated.View>
            </Pressable>
          )}
          <PrimaryButton label={t('findBuses')} icon="search" onPress={() => go(fromId, toId)} style={{ marginTop: 12 }} />
        </View>
      </Animated.View>

      <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
        <Animated.View entering={FadeInDown.delay(180).duration(220)} style={styles.quickRow}>
          <QuickTile icon="bus" tone="lime" label={t('qBus')} onPress={() => router.push('/buses')} />
          <QuickTile icon="navigate" tone="tint" label={t('qNear')} onPress={() => router.push('/nearby')} />
          <QuickTile icon="add" tone="pink" label={t('qAdd')} onPress={() => router.push('/add-bus')} />
          <QuickTile icon="heart" tone="tint" label={t('savedShort')} onPress={() => router.push('/saved')} />
        </Animated.View>

        <GetAppBanner />
        {app.dataStale ? <OfflineBanner /> : null}
        {showSoftUpdate ? <SoftUpdateBanner /> : null}

        {announcement ? (
          <View style={[styles.announce, { backgroundColor: theme.card, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
            <Ionicons name="megaphone-outline" size={18} color={theme.primary} />
            <Txt variant="caption" dim style={{ flex: 1 }} numberOfLines={3}>
              {announcement}
            </Txt>
          </View>
        ) : null}

        {recents.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 16 }} contentContainerStyle={{ gap: 8, paddingRight: 16 }}>
            {recents.map((r) => (
              <Chip
                key={`${r.from}-${r.to}`}
                icon="time"
                label={`${stopNameById(r.from)} → ${stopNameById(r.to)}`}
                onPress={() => {
                  setFromId(r.from);
                  setToId(r.to);
                  go(r.from, r.to);
                }}
              />
            ))}
          </ScrollView>
        ) : null}

        <AdBanner placement="home" />

        {featured.length > 0 ? (
          <>
            <SectionTitle title={t('popularRoutes')} action={t('showAll')} onAction={() => router.push('/routes')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 16 }}>
              {featured.map((r, i) => (
                <Animated.View key={r.id} entering={FadeInRight.delay(i * 80).duration(220)}>
                  <PressableScale onPress={() => router.push({ pathname: '/route/[id]', params: { id: r.id } })}>
                    <View style={[styles.routeCard, { backgroundColor: ROUTE_COLORS[i % ROUTE_COLORS.length] }]}>
                      <View style={styles.routeIcon}>
                        <Ionicons name="bus" size={16} color={palette.navy} />
                      </View>
                      <Txt variant="label" color="#fff" numberOfLines={2} style={{ marginTop: 8 }}>
                        {app.routeLabel(r)}
                      </Txt>
                    </View>
                  </PressableScale>
                </Animated.View>
              ))}
            </ScrollView>
          </>
        ) : null}

        {app.loadingData && routes.length === 0 ? (
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
            <Skeleton height={110} style={{ width: 150 }} />
            <Skeleton height={110} style={{ width: 150 }} />
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

function QuickTile({ icon, tone, label, onPress }: { icon: IconName; tone: 'lime' | 'tint' | 'pink'; label: string; onPress: () => void }) {
  const { theme } = useApp();
  return (
    <View style={{ flex: 1 }}>
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[surface(theme, 1), styles.quick]}>
      <IconTile icon={icon} tone={tone} />
      <Txt variant="label" numberOfLines={1} style={{ marginTop: 8 }}>
        {label}
      </Txt>
    </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  busSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  mapTop: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandPill: { backgroundColor: palette.navy, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill },
  roundBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  hint: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(29,22,64,0.82)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  quickRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  quick: { alignItems: 'center', paddingVertical: 16, paddingHorizontal: 6 },
  routeWatermark: { position: 'absolute', right: -14, bottom: -14, transform: [{ rotate: '-12deg' }] },
  routeIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: palette.lime, alignItems: 'center', justifyContent: 'center' },
  searchCard: { borderRadius: radius.xl, padding: 16 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 8 },
  fieldDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3.5 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 28, marginVertical: 4 },
  swap: {
    position: 'absolute',
    right: 20,
    top: 42,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
  },
  announce: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderRadius: radius.md },
  recent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    maxWidth: 240,
  },
  routeCard: { width: 168, height: 140, borderRadius: radius.lg, padding: 16, justifyContent: 'flex-start', overflow: 'hidden' },
});
