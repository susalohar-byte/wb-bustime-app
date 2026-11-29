import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeInDown,
  cancelAnimation,
  interpolate,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette, radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

import { BusGlyph, FloatingBlobs, Wordmark } from './brand';
import { haptic, PressableScale, Txt } from './ui';

const INK = '#15122B';
const PAGE_COUNT = 4;

/** Multi-page onboarding (native only — the website skips it). Ends by setting settings.onboarded. */
export function Onboarding() {
  const { t, theme, updateSettings } = useApp();
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const [page, setPage] = useState(0);
  const x = useSharedValue(0);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();

  const onScroll = useAnimatedScrollHandler((e) => {
    x.set(e.contentOffset.x);
  });

  const last = page === PAGE_COUNT - 1;
  const finish = () => {
    haptic('success');
    updateSettings({ onboarded: true });
  };
  const goTo = (p: number) => {
    haptic('light');
    setPage(p);
    scrollRef.current?.scrollTo({ x: p * w, animated: true });
  };

  const skipStyle = useAnimatedStyle(() => {
    const o = w > 0 ? interpolate(x.get(), [(PAGE_COUNT - 2) * w, (PAGE_COUNT - 1) * w], [1, 0], Extrapolation.CLAMP) : 1;
    return { opacity: o };
  });

  return (
    <View style={{ flex: 1 }} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
      <LinearGradient colors={theme.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <FloatingBlobs />

      {/* top bar */}
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <Animated.View entering={FadeIn.duration(400)}>
          <Wordmark size={20} />
        </Animated.View>
        <Animated.View style={skipStyle} pointerEvents={last ? 'none' : 'auto'}>
          <Pressable onPress={finish} hitSlop={12} accessibilityRole="button" style={styles.skip}>
            <Text style={styles.skipText}>{t('skip')}</Text>
          </Pressable>
        </Animated.View>
      </View>

      {w > 0 ? (
        <Animated.ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          onMomentumScrollEnd={(e) => {
            const p = Math.round(e.nativeEvent.contentOffset.x / w);
            if (p !== page) {
              haptic('light');
              setPage(p);
            }
          }}
          style={{ flex: 1 }}>
          <Page index={0} x={x} w={w} title={t('onbLangTitle')} body={t('onbLangBody')} extra={<LanguagePicker />}>
            <WelcomeIllo active={page === 0} />
          </Page>
          <Page index={1} x={x} w={w} title={t('onboard1')} body={t('onb1Body')}>
            <SearchIllo active={page === 1} />
          </Page>
          <Page index={2} x={x} w={w} title={t('onboard2')} body={t('onb2Body')}>
            <TimelineIllo active={page === 2} />
          </Page>
          <Page index={3} x={x} w={w} title={t('onboard3')} body={t('onb3Body')}>
            <OfflineIllo active={page === 3} />
          </Page>
        </Animated.ScrollView>
      ) : (
        <View style={{ flex: 1 }} />
      )}

      {/* bottom controls */}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.dots} accessibilityRole="adjustable" accessibilityValue={{ min: 1, max: PAGE_COUNT, now: page + 1 }}>
          {Array.from({ length: PAGE_COUNT }).map((_, i) => (
            <Dot key={i} i={i} x={x} w={w} onPress={() => goTo(i)} />
          ))}
        </View>
        <PressableScale
          onPress={() => (last ? finish() : goTo(page + 1))}
          accessibilityRole="button"
          style={[styles.cta, last && { backgroundColor: palette.lime }]}
          hapticOnPress={false}>
          <Text style={styles.ctaText}>{last ? t('getStarted') : t('next')}</Text>
          <View style={[styles.ctaIcon, last && { backgroundColor: INK }]}>
            <Ionicons name={last ? 'rocket' : 'arrow-forward'} size={18} color={last ? palette.lime : '#fff'} />
          </View>
        </PressableScale>
      </View>
    </View>
  );
}

function Dot({ i, x, w, onPress }: { i: number; x: SharedValue<number>; w: number; onPress: () => void }) {
  const a = useAnimatedStyle(() => {
    const p = w > 0 ? x.get() / w : 0;
    const d = Math.min(1, Math.abs(p - i));
    return { width: 8 + (1 - d) * 22, opacity: 0.45 + (1 - d) * 0.55 };
  });
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${i + 1}`}>
      <Animated.View style={[styles.dot, a]} />
    </Pressable>
  );
}

function Page({
  index,
  x,
  w,
  title,
  body,
  extra,
  children,
}: {
  index: number;
  x: SharedValue<number>;
  w: number;
  title: string;
  body: string;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const range = [(index - 1) * w, index * w, (index + 1) * w];
  const illo = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [
      { translateX: interpolate(x.get(), range, [w * 0.5, 0, -w * 0.5], Extrapolation.CLAMP) },
      { scale: interpolate(x.get(), range, [0.6, 1, 0.6], Extrapolation.CLAMP) },
      { rotate: `${interpolate(x.get(), range, [12, 0, -12], Extrapolation.CLAMP)}deg` },
    ],
  }));
  const text = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateX: interpolate(x.get(), range, [w * 0.25, 0, -w * 0.25], Extrapolation.CLAMP) }],
  }));
  return (
    <View style={{ width: w, flex: 1, paddingHorizontal: 24 }}>
      <Animated.View style={[styles.illoWrap, illo]}>{children}</Animated.View>
      <Animated.View style={text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
        {extra}
      </Animated.View>
    </View>
  );
}

function LanguagePicker() {
  const { settings, updateSettings } = useApp();
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }} accessibilityRole="radiogroup">
      {(['bn', 'en'] as const).map((l) => {
        const active = settings.lang === l;
        return (
          <View key={l} style={{ flex: 1 }}>
          <PressableScale
            onPress={() => updateSettings({ lang: l })}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={[styles.lang, active && styles.langActive]}>
            <Text style={[styles.langBig, { color: active ? palette.violetDeep : '#fff' }]}>{l === 'bn' ? 'অ' : 'A'}</Text>
            <Text style={[styles.langText, { color: active ? palette.violetDeep : '#fff' }]}>{l === 'bn' ? 'বাংলা' : 'English'}</Text>
            {active ? (
              <Animated.View entering={FadeIn.duration(180)} style={styles.langCheck}>
                <Ionicons name="checkmark" size={13} color="#fff" />
              </Animated.View>
            ) : null}
          </PressableScale>
          </View>
        );
      })}
    </View>
  );
}

/* ───────────────────────── illustrations ───────────────────────── */

function useLoop(active: boolean, duration: number, reverse = false) {
  const v = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      cancelAnimation(v);
      return;
    }
    v.set(0);
    v.set(withRepeat(withTiming(1, { duration, easing: reverse ? Easing.inOut(Easing.sin) : Easing.linear }), -1, reverse));
    return () => cancelAnimation(v);
  }, [active, duration, reverse, v]);
  return v;
}

function WelcomeIllo({ active }: { active: boolean }) {
  const float = useLoop(active, 1600, true);
  const wheel = useLoop(active, 700);
  const busStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -float.get() * 10 }] }));
  const wheelStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${wheel.get() * 360}deg` }] }));
  const bubbleA = useAnimatedStyle(() => ({ transform: [{ translateY: float.get() * 8 }, { rotate: '-6deg' }] }));
  const bubbleB = useAnimatedStyle(() => ({ transform: [{ translateY: -float.get() * 8 }, { rotate: '5deg' }] }));
  const shadow = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 - float.get() * 0.15 }], opacity: 0.35 - float.get() * 0.12 }));
  return (
    <View style={styles.illoCenter}>
      <View style={styles.halo} />
      <Animated.View style={busStyle}>
        <BusGlyph size={150} wheelStyle={wheelStyle} />
      </Animated.View>
      <Animated.View style={[styles.busShadow, shadow]} />
      <Animated.View style={[styles.bubble, { top: 18, left: 8 }, bubbleA]}>
        <Text style={styles.bubbleText}>নমস্কার 🙏</Text>
      </Animated.View>
      <Animated.View style={[styles.bubble, { top: 46, right: 4, backgroundColor: palette.lime }, bubbleB]}>
        <Text style={[styles.bubbleText, { color: INK }]}>Hello 👋</Text>
      </Animated.View>
    </View>
  );
}

function SearchIllo({ active }: { active: boolean }) {
  const { t } = useApp();
  const pulse = useLoop(active, 1100, true);
  const glass = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.get() * 0.12 }, { rotate: `${-10 + pulse.get() * 20}deg` }] }));
  const rows = [
    { time: '07:40', color: palette.sky, w: 0.62 },
    { time: '09:15', color: palette.orange, w: 0.5 },
    { time: '11:05', color: palette.pink, w: 0.7 },
  ];
  return (
    <View style={styles.illoCenter}>
      <View style={styles.mockCard}>
        <View style={styles.mockField}>
          <View style={[styles.mockDot, { borderColor: palette.violet }]} />
          <Txt variant="label" color={INK}>
            {t('illoFrom')}
          </Txt>
        </View>
        <View style={styles.mockDivider} />
        <View style={styles.mockField}>
          <View style={[styles.mockDot, { borderColor: palette.pink }]} />
          <Txt variant="label" color={INK}>
            {t('illoTo')}
          </Txt>
        </View>
        {active
          ? rows.map((r, i) => (
              <Animated.View key={r.time} entering={FadeInDown.delay(250 + i * 180).springify()} style={styles.mockRow}>
                <View style={[styles.mockBar, { backgroundColor: r.color }]} />
                <Text style={styles.mockTime}>{r.time}</Text>
                <View style={{ flex: 1, gap: 5 }}>
                  <View style={[styles.mockLine, { width: `${r.w * 100}%` }]} />
                  <View style={[styles.mockLine, { width: `${r.w * 60}%`, opacity: 0.5 }]} />
                </View>
                <Ionicons name="chevron-forward" size={14} color="#B9B4D6" />
              </Animated.View>
            ))
          : null}
      </View>
      <Animated.View style={[styles.floatBadge, { top: -6, right: 6, backgroundColor: palette.lime }, glass]}>
        <Ionicons name="search" size={26} color={INK} />
      </Animated.View>
    </View>
  );
}

const TL_ROW = 46;
function TimelineIllo({ active }: { active: boolean }) {
  const { t } = useApp();
  const p = useSharedValue(0);
  const ring = useLoop(active, 1100);
  useEffect(() => {
    if (!active) {
      cancelAnimation(p);
      return;
    }
    p.set(0);
    p.set(
      withRepeat(
        withSequence(
          withDelay(300, withTiming(3, { duration: 3600, easing: Easing.inOut(Easing.quad) })),
          withDelay(700, withTiming(0, { duration: 0 })),
        ),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(p);
  }, [active, p]);
  const bus = useAnimatedStyle(() => ({ transform: [{ translateY: p.get() * TL_ROW }] }));
  const fill = useAnimatedStyle(() => ({ height: p.get() * TL_ROW }));
  const ringStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + ring.get() * 0.9 }], opacity: 1 - ring.get() }));
  const stops = [
    { name: t('illoFrom'), time: '08:00' },
    { name: t('illoMid'), time: '08:25' },
    { name: t('illoMid2'), time: '08:50' },
    { name: t('illoTo'), time: '09:20' },
  ];
  return (
    <View style={styles.illoCenter}>
      <View style={[styles.mockCard, { paddingVertical: 18 }]}>
        <View style={{ position: 'relative' }}>
          <View style={[styles.tlLine, { height: TL_ROW * 3 }]} />
          <Animated.View style={[styles.tlLine, { backgroundColor: palette.violet }, fill]} />
          {stops.map((s, i) => (
            <View key={s.time} style={styles.tlRow}>
              <Text style={styles.tlTime}>{s.time}</Text>
              <View style={styles.tlDotBox}>
                <View style={[styles.tlDot, (i === 0 || i === 3) && { width: 16, height: 16, borderRadius: 8 }]} />
              </View>
              <Txt variant="label" color={INK} numberOfLines={1} style={{ flex: 1 }}>
                {s.name}
              </Txt>
            </View>
          ))}
          <Animated.View style={[styles.tlBus, bus]}>
            <Animated.View style={[styles.tlRing, ringStyle]} />
            <View style={styles.tlBusIcon}>
              <Ionicons name="bus" size={14} color="#fff" />
            </View>
          </Animated.View>
        </View>
      </View>
      <View style={[styles.floatPill, { bottom: -10, right: 0 }]}>
        <View style={styles.liveDot} />
        <Text style={styles.floatPillText}>LIVE</Text>
      </View>
    </View>
  );
}

function OfflineIllo({ active }: { active: boolean }) {
  const { t } = useApp();
  const bob = useLoop(active, 1500, true);
  const blink = useLoop(active, 900, true);
  const check = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      cancelAnimation(check);
      return;
    }
    check.set(0);
    check.set(withRepeat(withSequence(withDelay(400, withSpring(1, { damping: 8 })), withDelay(1600, withTiming(0, { duration: 200 }))), -1, false));
    return () => cancelAnimation(check);
  }, [active, check]);
  const phone = useAnimatedStyle(() => ({ transform: [{ translateY: -bob.get() * 6 }] }));
  const signal = useAnimatedStyle(() => ({ opacity: 0.25 + blink.get() * 0.75 }));
  const checkStyle = useAnimatedStyle(() => ({ transform: [{ scale: check.get() }], opacity: Math.min(1, check.get()) }));
  const flag = useAnimatedStyle(() => ({ transform: [{ translateY: bob.get() * 8 }, { rotate: '-5deg' }] }));
  return (
    <View style={styles.illoCenter}>
      <Animated.View style={[styles.phone, phone]}>
        <View style={styles.phoneNotch} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, alignSelf: 'flex-end' }}>
          {[6, 10, 14].map((h, i) => (
            <Animated.View key={h} style={[{ width: 4, height: h, borderRadius: 2, backgroundColor: i === 0 ? INK : '#CFCBE6' }, i === 0 && signal]} />
          ))}
        </View>
        <View style={styles.cloudBubble}>
          <Ionicons name="cloud-offline" size={42} color={palette.violet} />
          <Animated.View style={[styles.checkBadge, checkStyle]}>
            <Ionicons name="checkmark" size={16} color="#fff" />
          </Animated.View>
        </View>
        <Txt variant="label" color={INK} style={{ textAlign: 'center' }}>
          {t('savedOffline')}
        </Txt>
        {[0.9, 0.7, 0.8].map((wd, i) => (
          <View key={i} style={[styles.mockLine, { width: `${wd * 100}%`, alignSelf: 'center', marginTop: 8, opacity: 0.6 }]} />
        ))}
      </Animated.View>
      <Animated.View style={[styles.floatPill, { bottom: 18, left: 0, backgroundColor: palette.amber }, flag]}>
        <Ionicons name="flag" size={14} color={INK} />
        <Text style={[styles.floatPillText, { color: INK }]} numberOfLines={1}>
          {t('reportTiming')}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  skip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.2)' },
  skipText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  illoWrap: { flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center' },
  illoCenter: { width: 280, height: 280, alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontSize: 28, lineHeight: 42, fontWeight: '900', letterSpacing: -0.3 },
  body: { color: 'rgba(255,255,255,0.88)', fontSize: 16, lineHeight: 26, fontWeight: '500', marginTop: 8 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 12 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { height: 8, borderRadius: 4, backgroundColor: '#fff' },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    paddingLeft: 22,
    paddingRight: 8,
    paddingVertical: 8,
    borderRadius: radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  ctaText: { color: INK, fontWeight: '900', fontSize: 16, lineHeight: 25 },
  ctaIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: palette.violet, alignItems: 'center', justifyContent: 'center' },
  lang: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  langActive: { backgroundColor: '#fff', borderColor: '#fff' },
  langBig: { fontSize: 26, lineHeight: 40, fontWeight: '900' },
  langText: { fontSize: 16, lineHeight: 26, fontWeight: '800' },
  langCheck: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: palette.violet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: { position: 'absolute', width: 230, height: 230, borderRadius: 115, backgroundColor: 'rgba(255,255,255,0.14)' },
  busShadow: { width: 120, height: 12, borderRadius: 6, backgroundColor: '#000', marginTop: 6 },
  bubble: {
    position: 'absolute',
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  bubbleText: { color: palette.violetDeep, fontWeight: '800', fontSize: 15 },
  mockCard: {
    width: 250,
    backgroundColor: '#fff',
    borderRadius: radius.xl,
    padding: 14,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  mockField: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  mockDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3 },
  mockDivider: { height: 1, backgroundColor: '#EEEAFB', marginLeft: 22 },
  mockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    padding: 10,
    borderRadius: 14,
    backgroundColor: '#F5F3FF',
    overflow: 'hidden',
  },
  mockBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  mockTime: { color: INK, fontWeight: '900', fontSize: 15, fontVariant: ['tabular-nums'] },
  mockLine: { height: 6, borderRadius: 3, backgroundColor: '#DCD6F7' },
  floatBadge: {
    position: 'absolute',
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#fff',
  },
  tlLine: { position: 'absolute', left: 66, top: TL_ROW / 2, width: 4, marginLeft: -2, borderRadius: 2, backgroundColor: '#E6E1FA' },
  tlRow: { height: TL_ROW, flexDirection: 'row', alignItems: 'center' },
  tlTime: { width: 52, color: '#5D5878', fontWeight: '800', fontSize: 13, fontVariant: ['tabular-nums'] },
  tlDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 3,
    borderColor: palette.violet,
    backgroundColor: '#fff',
  },
  tlDotBox: { width: 16, marginLeft: 6, marginRight: 12, alignItems: 'center' },
  tlBus: { position: 'absolute', left: 66 - 14, top: TL_ROW / 2 - 14, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  tlRing: { position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: palette.pink },
  tlBusIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: palette.pink,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatPill: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: INK,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    maxWidth: 220,
  },
  floatPillText: { color: '#fff', fontWeight: '900', fontSize: 13, lineHeight: 20, letterSpacing: 0.4 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.lime },
  phone: {
    width: 170,
    height: 250,
    borderRadius: 30,
    backgroundColor: '#fff',
    padding: 14,
    paddingTop: 12,
    borderWidth: 5,
    borderColor: INK,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  phoneNotch: { position: 'absolute', top: 8, alignSelf: 'center', left: 60, width: 40, height: 6, borderRadius: 3, backgroundColor: INK },
  cloudBubble: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#F0EDFF',
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    marginBottom: 12,
  },
  checkBadge: {
    position: 'absolute',
    right: -2,
    bottom: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#13B886',
    borderWidth: 3,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
