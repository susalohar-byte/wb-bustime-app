import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useIsFocused } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { AdBanner } from '@/ads/ad-banner';
import { Wordmark } from '@/components/brand';
import { currentVersionCode, SoftUpdateBanner } from '@/components/gates';
import { GetAppBanner } from '@/components/get-app-banner';
import { StopCombo } from '@/components/stop-combo';
import { RealMap } from '@/components/real-map';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { Chip, haptic, IconTile, OfflineBanner, PressableScale, PrimaryButton, SectionTitle, surface, Txt, type IconName } from '@/components/ui';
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
  // The map is the whole screen. The search floats over its foot: a slim bar that opens into the full card.
  const [open, setOpen] = useState(false);
  const barBottom = TAB_BAR_SPACE + insets.bottom - 12;
  const BAR_H = 64;

  // tapping a stand on the map: first tap = from, second = to, a third starts over
  const pickOnMap = (id: string) => {
    haptic('light');
    setOpenField(null);
    setOpen(false);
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

  const both = !!fromId && !!toId;
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <RealMap height={win.height} fromId={fromId} toId={toId} onPick={pickOnMap} active={focused && !open} bottomInset={barBottom + BAR_H + 12} />

      <View style={[styles.mapTop, { top: insets.top + 10 }]} pointerEvents="box-none">
        <View style={styles.brandPill}>
          <Wordmark size={15} />
        </View>
        <Pressable onPress={() => router.push('/nearby')} accessibilityRole="button" accessibilityLabel={t('nearMe')} style={[styles.roundBtn, { backgroundColor: theme.card }]}>
          <Ionicons name="locate" size={20} color={theme.primary} />
        </Pressable>
      </View>
      {!fromId && !open && stops.length > 0 ? (
        <Animated.View entering={FadeIn.delay(600)} style={[styles.hint, { top: insets.top + 58 }]} pointerEvents="none">
          <Ionicons name="finger-print" size={13} color={palette.lime} />
          <Txt variant="caption" color="#fff" style={{ fontWeight: '700' }}>
            {t('mapHint')}
          </Txt>
        </Animated.View>
      ) : null}

      {open ? (
        // the full card: everything the bar stands for, plus the shortcuts
        <Animated.View entering={FadeInDown.duration(200)} style={[surface(theme, 3), styles.sheet, { bottom: barBottom, maxHeight: win.height - insets.top - barBottom - 70 }]}>
          <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel={t('close')} style={styles.handleRow} hitSlop={8}>
            <View style={[styles.handle, { backgroundColor: theme.border }]} />
            <Ionicons name="chevron-down" size={18} color={theme.textFaint} style={{ position: 'absolute', right: 4 }} />
          </Pressable>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 4 }}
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
                  style={[styles.swap, { top: 26, right: 0, backgroundColor: theme.highlight, borderColor: theme.card }]}>
                  <Animated.View style={swapStyle}>
                    <Ionicons name="swap-vertical" size={20} color={theme.onHighlight} />
                  </Animated.View>
                </Pressable>
              )}
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <View style={{ flex: 1 }}>
                <PrimaryButton label={t('findBuses')} icon="search" onPress={() => go(fromId, toId)} />
              </View>
              <Pressable onPress={() => router.push('/voice')} accessibilityRole="button" accessibilityLabel={t('voiceSearch')} style={[styles.micBig, { backgroundColor: theme.tint }]}>
                <Ionicons name="mic" size={22} color={theme.primary} />
              </Pressable>
            </View>

            <View style={styles.quickRow}>
              <QuickTile icon="bus" tone="lime" label={t('qBus')} onPress={() => router.push('/buses')} />
              <QuickTile icon="navigate" tone="tint" label={t('qNear')} onPress={() => router.push('/nearby')} />
              <QuickTile icon="add" tone="pink" label={t('qAdd')} onPress={() => router.push('/add-bus')} />
              <QuickTile icon="heart" tone="tint" label={t('savedShort')} onPress={() => router.push('/saved')} />
            </View>

            <GetAppBanner />
            {app.dataStale ? <OfflineBanner /> : null}
            {showSoftUpdate ? <SoftUpdateBanner /> : null}
            {announcement ? (
              <View style={[styles.announce, { backgroundColor: theme.cardAlt, marginTop: 12 }]}>
                <Ionicons name="megaphone-outline" size={18} color={theme.primary} />
                <Txt variant="caption" dim style={{ flex: 1 }} numberOfLines={3}>
                  {announcement}
                </Txt>
              </View>
            ) : null}

            {recents.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }} contentContainerStyle={{ gap: 8 }}>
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
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                  {featured.map((r, i) => (
                    <PressableScale key={r.id} onPress={() => router.push({ pathname: '/route/[id]', params: { id: r.id } })}>
                      <View style={[styles.routeCard, { backgroundColor: ROUTE_COLORS[i % ROUTE_COLORS.length] }]}>
                        <View style={styles.routeIcon}>
                          <Ionicons name="bus" size={16} color={palette.navy} />
                        </View>
                        <Txt variant="label" color="#fff" numberOfLines={2} style={{ marginTop: 8 }}>
                          {app.routeLabel(r)}
                        </Txt>
                      </View>
                    </PressableScale>
                  ))}
                </ScrollView>
              </>
            ) : null}
          </ScrollView>
        </Animated.View>
      ) : (
        // the slim bar: what is chosen, a mic, and the search button once both ends are set
        <View style={[surface(theme, 3), styles.bar, { bottom: barBottom, height: BAR_H }]}>
          <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={t('whereTo')} style={styles.barMain}>
            <View style={{ alignItems: 'center', gap: 3 }}>
              <View style={[styles.barDot, { borderColor: theme.primary }]} />
              <View style={{ width: 2, height: 8, backgroundColor: theme.border }} />
              <View style={[styles.barDot, { borderColor: theme.accent }]} />
            </View>
            <View style={{ flex: 1 }}>
              {fromId || toId ? (
                <>
                  <Txt variant="label" numberOfLines={1} color={fromId ? theme.text : theme.textFaint}>
                    {fromId ? stopNameById(fromId) : t('from')}
                  </Txt>
                  <Txt variant="label" numberOfLines={1} color={toId ? theme.text : theme.textFaint}>
                    {toId ? stopNameById(toId) : t('to')}
                  </Txt>
                </>
              ) : (
                <Txt variant="heading" numberOfLines={1} color={theme.textDim}>
                  {t('whereTo')}
                </Txt>
              )}
            </View>
          </Pressable>
          {fromId || toId ? (
            <Pressable
              onPress={() => {
                haptic('light');
                setFromId(null);
                setToId(null);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('clear')}
              hitSlop={8}
              style={styles.barIcon}>
              <Ionicons name="close" size={20} color={theme.textFaint} />
            </Pressable>
          ) : null}
          <Pressable onPress={() => router.push('/voice')} accessibilityRole="button" accessibilityLabel={t('voiceSearch')} style={[styles.barBtn, { backgroundColor: theme.tint }]}>
            <Ionicons name="mic" size={20} color={theme.primary} />
          </Pressable>
          {both ? (
            <Pressable onPress={() => go(fromId, toId)} accessibilityRole="button" accessibilityLabel={t('findBuses')} style={[styles.barBtn, { backgroundColor: theme.primary }]}>
              <Ionicons name="search" size={20} color="#fff" />
            </Pressable>
          ) : (
            <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={t('whereTo')} style={[styles.barBtn, { backgroundColor: theme.cardAlt }]}>
              <Ionicons name="chevron-up" size={20} color={theme.text} />
            </Pressable>
          )}
        </View>
      )}
    </View>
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
  sheet: { position: 'absolute', left: 12, right: 12, borderRadius: radius.xl, paddingHorizontal: 16, paddingBottom: 12 },
  handleRow: { height: 28, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 40, height: 4, borderRadius: 2 },
  bar: { position: 'absolute', left: 12, right: 12, borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  barMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch' },
  barDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 3, backgroundColor: '#fff' },
  barBtn: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  barIcon: { width: 28, height: 44, alignItems: 'center', justifyContent: 'center' },
  micBig: { width: 54, height: 54, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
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
