import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useIsFocused } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInRight, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { AdBanner } from '@/ads/ad-banner';
import { FloatingBlobs, Wordmark } from '@/components/brand';
import { currentVersionCode, SoftUpdateBanner } from '@/components/gates';
import { GetAppBanner } from '@/components/get-app-banner';
import { BusQuickSearch } from '@/components/bus-quick-search';
import { HeroBus } from '@/components/hero-bus';
import { Segmented } from '@/components/segmented';
import { StopCombo } from '@/components/stop-combo';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { Chip, haptic, IconTile, OfflineBanner, PressableScale, PrimaryButton, SectionTitle, Skeleton, surface, Txt, type IconName } from '@/components/ui';
import type { TKey } from '@/lib/i18n';
import { HEADER_RADIUS, palette, radius } from '@/lib/theme';
import { fetchBuses } from '@/lib/api';
import { useApp } from '@/state/app-state';

// featured route cards stay inside the logo's violet → pink family (plus navy)
const ROUTE_GRADIENTS: [string, string][] = [
  ['#6C4CF1', '#9B4DF3'],
  ['#9B4DF3', '#E8438A'],
  ['#2A1F6B', '#6C4CF1'],
  ['#E8438A', '#FF7A59'],
];

type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';
const DAY_PARTS: Record<DayPart, { greet: TKey; line: TKey; emoji: string }> = {
  morning: { greet: 'greetingMorning', line: 'heroMorning', emoji: '🌅' },
  afternoon: { greet: 'greetingAfternoon', line: 'heroAfternoon', emoji: '☀️' },
  evening: { greet: 'greetingEvening', line: 'heroEvening', emoji: '🌇' },
  night: { greet: 'greetingNight', line: 'heroNight', emoji: '🌙' },
};
function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

function notify(msg: string) {
  if (Platform.OS === 'web') window.alert(msg);
  else Alert.alert('', msg);
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const app = useApp();
  const { theme, t, n, settings, config, fromId, toId, setFromId, setToId, stopNameById, recents, routes, stops } = app;
  const { maybeShowInterstitial } = useAds();
  const focused = useIsFocused();
  const [refreshing, setRefreshing] = useState(false);
  const [openField, setOpenField] = useState<'from' | 'to' | null>(null);
  const [mode, setMode] = useState<'stops' | 'bus'>('stops');
  // Pre-load the bus list a few seconds after the home screen appears, so searching by bus name is instant.
  const dataVersion = config.data_version;
  useEffect(() => {
    if (routes.length === 0 || dataVersion <= 0) return;
    const id = setTimeout(() => void fetchBuses(dataVersion, routes, stopNameById).catch(() => {}), 2500);
    return () => clearTimeout(id);
  }, [dataVersion, routes, stopNameById]);
  const rot = useSharedValue(0);
  const swapStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.get()}deg` }] }));

  const part = DAY_PARTS[dayPart(new Date().getHours())];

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
  const popularStops = stops.filter((s) => s.is_popular).slice(0, 12);
  const announcement =
    config.announcement_active && (settings.lang === 'bn' ? config.announcement_bn || config.announcement : config.announcement || config.announcement_bn);
  const showSoftUpdate = config.latest_version_code > currentVersionCode();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + insets.bottom }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor="#fff"
          onRefresh={async () => {
            setRefreshing(true);
            await app.reload();
            setRefreshing(false);
          }}
        />
      }>
      <LinearGradient
        colors={theme.heroGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.hero, { paddingTop: insets.top + 14 }]}>
        <FloatingBlobs active={focused} />
        <View style={styles.heroTop}>
          <Wordmark size={17} />
          <Animated.View entering={FadeIn.delay(150)} style={styles.greetPill}>
            <Txt variant="label" color="#fff">
              {part.emoji} {t(part.greet)}
            </Txt>
          </Animated.View>
        </View>
        <Animated.View entering={FadeInDown.springify()} style={{ marginTop: 18 }}>
          <Txt variant="display" color="#fff" accessibilityRole="header">
            {t('whereTo')}
          </Txt>
          <Txt variant="body" color="rgba(255,255,255,0.9)" style={{ marginTop: 4 }}>
            {t(part.line)}
          </Txt>
        </Animated.View>
        {routes.length > 0 ? (
          <Animated.View entering={FadeIn.delay(250)} style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <View style={styles.statPill}>
              <Ionicons name="git-branch" size={13} color={palette.lime} />
              <Txt variant="caption" color="#fff" style={{ fontWeight: '800' }}>
                {n(routes.length)} {t('routesCount')}
              </Txt>
            </View>
            <View style={styles.statPill}>
              <Ionicons name="location" size={13} color={palette.lime} />
              <Txt variant="caption" color="#fff" style={{ fontWeight: '800' }}>
                {n(stops.length)} {t('stopsCount')}
              </Txt>
            </View>
          </Animated.View>
        ) : null}
        <HeroBus />
      </LinearGradient>

      {/* Search card */}
      <Animated.View entering={FadeInDown.delay(120).springify()} style={{ paddingHorizontal: 16, marginTop: -44 }}>
        <View
          style={[surface(theme, 3), styles.searchCard]}>
          <Segmented<'stops' | 'bus'>
            value={mode}
            onChange={(m) => {
              setOpenField(null);
              setMode(m);
            }}
            options={[
              { value: 'stops', label: t('byStops') },
              { value: 'bus', label: t('byBusName') },
            ]}
          />
          <View style={{ height: 12 }} />
          {mode === 'stops' ? (
            <View>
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
            style={[styles.swap, { top: 26, right: 4, backgroundColor: theme.highlight, borderColor: theme.card }]}>
            <Animated.View style={swapStyle}>
              <Ionicons name="swap-vertical" size={20} color={theme.onHighlight} />
            </Animated.View>
          </Pressable>
          )}
          <PrimaryButton label={t('findBuses')} icon="search" gradient onPress={() => go(fromId, toId)} style={{ marginTop: 14 }} />
            </View>
          ) : (
            <BusQuickSearch />
          )}
          <PressableScale
            scaleTo={0.97}
            onPress={() => router.push('/nearby')}
            accessibilityRole="button"
            style={[styles.busSearch, { backgroundColor: theme.cardAlt, borderColor: theme.border }]}>
            <IconTile icon="navigate" size={38} tone="pink" />
            <View style={{ flex: 1 }}>
              <Txt variant="label">{t('nearMe')}</Txt>
              <Txt variant="caption" dim numberOfLines={1}>
                {t('nearMeHint')}
              </Txt>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textFaint} />
          </PressableScale>
          <PressableScale
            scaleTo={0.97}
            onPress={() => router.push('/add-bus')}
            accessibilityRole="button"
            style={[styles.busSearch, { backgroundColor: theme.cardAlt, borderColor: theme.border }]}>
            <IconTile icon="add" size={38} tone="lime" />
            <View style={{ flex: 1 }}>
              <Txt variant="label">{t('addBusCard')}</Txt>
              <Txt variant="caption" dim numberOfLines={1}>
                {t('addBusCardHint')}
              </Txt>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textFaint} />
          </PressableScale>
        </View>
      </Animated.View>

      <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
        <GetAppBanner />
        {app.dataStale ? <OfflineBanner /> : null}
        {showSoftUpdate ? <SoftUpdateBanner /> : null}

        {announcement ? (
          <Animated.View entering={FadeInDown.delay(200)}>
            <View style={[styles.announce, { backgroundColor: palette.lime }]}>
              <Ionicons name="megaphone" size={18} color={palette.navy} />
              <Txt variant="label" color={palette.navy} style={{ flex: 1 }}>
                {announcement}
              </Txt>
            </View>
          </Animated.View>
        ) : null}

        <Animated.View entering={FadeInDown.delay(180).springify()} style={styles.quickRow}>
          <QuickTile icon="git-branch" tone="lime" label={t('allRoutes')} onPress={() => router.push('/routes')} />
          <QuickTile icon="location" tone="tint" label={t('allStops')} onPress={() => router.push('/stops')} />
          <QuickTile icon="heart" tone="pink" label={t('savedShort')} onPress={() => router.push('/saved')} />
        </Animated.View>

        {recents.length > 0 ? (
          <>
            <SectionTitle title={t('recentSearches')} action={t('clear')} onAction={() => { haptic('light'); app.clearRecents(); }} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 16 }}>
              {recents.map((r, i) => (
                <Animated.View key={`${r.from}-${r.to}`} entering={FadeInRight.delay(i * 60).springify()}>
                  <PressableScale
                    onPress={() => {
                      setFromId(r.from);
                      setToId(r.to);
                      go(r.from, r.to);
                    }}
                    style={[surface(theme, 1), styles.recent]}>
                    <IconTile icon="time" tone="tint" size={34} />
                    <View>
                      <Txt variant="label" numberOfLines={1}>
                        {stopNameById(r.from)}
                      </Txt>
                      <Txt variant="caption" dim numberOfLines={1}>
                        → {stopNameById(r.to)}
                      </Txt>
                    </View>
                  </PressableScale>
                </Animated.View>
              ))}
            </ScrollView>
          </>
        ) : null}

        <AdBanner placement="home" />

        {featured.length > 0 ? (
          <>
            <SectionTitle title={t('popularRoutes')} action={t('showAll')} onAction={() => router.push('/routes')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 16 }}>
              {featured.map((r, i) => (
                <Animated.View key={r.id} entering={FadeInRight.delay(i * 80).springify()}>
                  <PressableScale onPress={() => router.push({ pathname: '/route/[id]', params: { id: r.id } })}>
                    <LinearGradient
                      colors={ROUTE_GRADIENTS[i % ROUTE_GRADIENTS.length]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.routeCard}>
                      <Ionicons name="bus" size={84} color="rgba(255,255,255,0.13)" style={styles.routeWatermark} />
                      <View style={styles.routeIcon}>
                        <Ionicons name="bus" size={18} color={palette.navy} />
                      </View>
                      <Txt variant="heading" color="#fff" numberOfLines={2} style={{ marginTop: 8 }}>
                        {app.routeLabel(r)}
                      </Txt>
                      <Txt variant="caption" color="rgba(255,255,255,0.9)" style={{ marginTop: 2 }}>
                        {n(r.stop_ids.length)} {t('stops')}
                      </Txt>
                    </LinearGradient>
                  </PressableScale>
                </Animated.View>
              ))}
            </ScrollView>
          </>
        ) : null}

        {app.loadingData && routes.length === 0 ? (
          <>
            <SectionTitle title={t('popularRoutes')} />
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Skeleton height={140} style={{ width: 168 }} />
              <Skeleton height={140} style={{ width: 168 }} />
            </View>
          </>
        ) : null}

        {popularStops.length > 0 ? (
          <>
            <SectionTitle title={t('popularStops')} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {popularStops.map((s) => (
                <Chip
                  key={s.id}
                  icon="location"
                  label={app.stopName(s)}
                  onPress={() => router.push({ pathname: '/stop/[id]', params: { id: s.id } })}
                />
              ))}
            </View>
          </>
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
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 56,
    borderBottomLeftRadius: HEADER_RADIUS,
    borderBottomRightRadius: HEADER_RADIUS,
    overflow: 'hidden',
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  greetPill: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(21,18,43,0.28)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  quickRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  quick: { alignItems: 'center', paddingVertical: 14, paddingHorizontal: 6 },
  routeWatermark: { position: 'absolute', right: -14, bottom: -14, transform: [{ rotate: '-12deg' }] },
  routeIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: palette.lime, alignItems: 'center', justifyContent: 'center' },
  searchCard: { borderRadius: radius.xl, padding: 16 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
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
  announce: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.md },
  recent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    maxWidth: 240,
  },
  routeCard: { width: 168, height: 140, borderRadius: radius.lg, padding: 14, justifyContent: 'flex-start', overflow: 'hidden' },
});
