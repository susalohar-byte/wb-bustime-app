import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInRight, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { AdBanner } from '@/ads/ad-banner';
import { currentVersionCode, SoftUpdateBanner } from '@/components/gates';
import { GetAppBanner } from '@/components/get-app-banner';
import { HeroBus } from '@/components/hero-bus';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { Chip, haptic, OfflineBanner, PressableScale, PrimaryButton, SectionTitle, Txt } from '@/components/ui';
import { palette, radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

const ROUTE_GRADIENTS: [string, string][] = [
  ['#FF8A3D', '#FF4D8D'],
  ['#36B5FF', '#6C4CF1'],
  ['#2ED3A1', '#36B5FF'],
  ['#9B4DF3', '#FF4D8D'],
];

function notify(msg: string) {
  if (Platform.OS === 'web') window.alert(msg);
  else Alert.alert('', msg);
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const app = useApp();
  const { theme, t, n, settings, config, fromId, toId, setFromId, setToId, stopNameById, recents, routes, stops } = app;
  const { maybeShowInterstitial } = useAds();
  const [refreshing, setRefreshing] = useState(false);
  const rot = useSharedValue(0);
  const swapStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));

  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('greetingMorning') : hour < 17 ? t('greetingAfternoon') : t('greetingEvening');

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
        <View style={[styles.blob, { top: -40, right: -30, backgroundColor: 'rgba(255,255,255,0.12)' }]} />
        <View style={[styles.blob, { top: 90, left: -60, width: 140, height: 140, backgroundColor: 'rgba(198,244,50,0.18)' }]} />
        <Animated.View entering={FadeInDown.springify()}>
          <Txt variant="label" color="rgba(255,255,255,0.85)">
            {greeting} 👋
          </Txt>
          <Txt variant="display" color="#fff" style={{ marginTop: 2 }}>
            {t('whereTo')}
          </Txt>
        </Animated.View>
        <HeroBus />
      </LinearGradient>

      {/* Search card */}
      <Animated.View entering={FadeInDown.delay(120).springify()} style={{ paddingHorizontal: 16, marginTop: -44 }}>
        <View
          style={[
            styles.searchCard,
            { backgroundColor: theme.card, borderColor: theme.border, shadowColor: theme.shadow },
          ]}>
          <StopField
            label={t('from')}
            value={stopNameById(fromId)}
            placeholder={t('selectStop')}
            dotColor={theme.primary}
            onPress={() => router.push({ pathname: '/pick-stop', params: { field: 'from' } })}
          />
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <StopField
            label={t('to')}
            value={stopNameById(toId)}
            placeholder={t('selectStop')}
            dotColor={theme.accent}
            onPress={() => router.push({ pathname: '/pick-stop', params: { field: 'to' } })}
          />
          <Pressable
            onPress={swap}
            accessibilityRole="button"
            accessibilityLabel={t('swap')}
            style={[styles.swap, { backgroundColor: theme.primary, borderColor: theme.card }]}>
            <Animated.View style={swapStyle}>
              <Ionicons name="swap-vertical" size={20} color="#fff" />
            </Animated.View>
          </Pressable>
          <PrimaryButton label={t('findBuses')} icon="search" onPress={() => go(fromId, toId)} style={{ marginTop: 14 }} />
        </View>
      </Animated.View>

      <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
        <GetAppBanner />
        {app.dataStale ? <OfflineBanner /> : null}
        {showSoftUpdate ? <SoftUpdateBanner /> : null}

        {announcement ? (
          <Animated.View entering={FadeInDown.delay(200)}>
            <View style={[styles.announce, { backgroundColor: palette.lime }]}>
              <Ionicons name="megaphone" size={18} color="#15122B" />
              <Txt variant="label" color="#15122B" style={{ flex: 1, lineHeight: 19 }}>
                {announcement}
              </Txt>
            </View>
          </Animated.View>
        ) : null}

        {recents.length > 0 ? (
          <>
            <SectionTitle title={t('recentSearches')} action={t('clear')} onAction={app.clearRecents} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 16 }}>
              {recents.map((r, i) => (
                <Animated.View key={`${r.from}-${r.to}`} entering={FadeInRight.delay(i * 60).springify()}>
                  <PressableScale
                    onPress={() => {
                      setFromId(r.from);
                      setToId(r.to);
                      go(r.from, r.to);
                    }}
                    style={[styles.recent, { backgroundColor: theme.card, borderColor: theme.border }]}>
                    <Ionicons name="time-outline" size={16} color={theme.primary} />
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
                      <Ionicons name="bus" size={22} color="rgba(255,255,255,0.9)" />
                      <Txt variant="heading" color="#fff" numberOfLines={2} style={{ marginTop: 10 }}>
                        {settings.lang === 'bn' && r.name_bn ? r.name_bn : r.name}
                      </Txt>
                      <Txt variant="caption" color="rgba(255,255,255,0.85)" style={{ marginTop: 4 }}>
                        {n(r.stop_ids.length)} {t('stops')}
                      </Txt>
                    </LinearGradient>
                  </PressableScale>
                </Animated.View>
              ))}
            </ScrollView>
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

function StopField({
  label,
  value,
  placeholder,
  dotColor,
  onPress,
}: {
  label: string;
  value: string;
  placeholder: string;
  dotColor: string;
  onPress: () => void;
}) {
  const { theme } = useApp();
  return (
    <Pressable onPress={onPress} style={styles.field} accessibilityRole="button" accessibilityLabel={`${label}: ${value || placeholder}`}>
      <View style={[styles.fieldDot, { borderColor: dotColor }]} />
      <View style={{ flex: 1, paddingRight: 48 }}>
        <Txt variant="caption" faint style={{ fontWeight: '700' }}>
          {label}
        </Txt>
        <Txt variant="heading" numberOfLines={1} color={value ? theme.text : theme.textFaint} style={{ marginTop: 2 }}>
          {value || placeholder}
        </Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 56,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    overflow: 'hidden',
  },
  blob: { position: 'absolute', width: 180, height: 180, borderRadius: 90 },
  searchCard: {
    borderRadius: radius.xl,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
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
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 220,
  },
  routeCard: { width: 168, height: 128, borderRadius: radius.lg, padding: 14, justifyContent: 'flex-start' },
});
