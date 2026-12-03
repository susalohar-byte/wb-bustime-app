import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { palette } from '@/lib/theme';
import { useApp } from '@/state/app-state';

import { BusGlyph, Wordmark } from './brand';

/** Total length of the intro, including the fade-out. */
const TOTAL_MS = 1750;
const EXIT_AT = 1420;
/** Hard upper bound: whatever happens (busy JS thread, animation hiccup), the intro is gone by then. */
const FAILSAFE_MS = 2800;
/** How far the bus rises to make room for the wordmark. */
const LIFT = 56;

// The intro plays at most once per cold start (module state survives remounts, not app restarts).
let played = false;
export function shouldPlayIntro(reduceMotion: boolean): boolean {
  return !played && !reduceMotion;
}

/**
 * Branded intro shown over the app right after the native splash hides.
 * It starts with the same picture as the native splash (bus centred on violet / night background),
 * so the hand-over is seamless, then reveals the wordmark and drives the bus off-screen.
 * The app itself is already mounted underneath, so this never delays loading; tap anywhere to skip.
 */
export function IntroSplash({ onDone }: { onDone: () => void }) {
  const { t } = useApp();
  const scheme = useColorScheme();
  const { width } = useWindowDimensions();
  const finished = useRef(false);

  const bg = useSharedValue(0);
  const busY = useSharedValue(0);
  const busX = useSharedValue(0);
  const tilt = useSharedValue(0);
  const wheel = useSharedValue(0);
  const road = useSharedValue(0);
  const word = useSharedValue(0);
  const tag = useSharedValue(0);
  const exit = useSharedValue(0);

  useEffect(() => {
    played = true;
    const finish = () => {
      if (finished.current) return;
      finished.current = true;
      onDone();
    };

    bg.set(withTiming(1, { duration: 320 }));
    busY.set(
      withSequence(
        withTiming(-14, { duration: 160, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 170, easing: Easing.in(Easing.quad) }),
        withDelay(40, withTiming(-LIFT, { duration: 380, easing: Easing.out(Easing.back(1.6)) })),
      ),
    );
    wheel.set(withRepeat(withTiming(360, { duration: 520, easing: Easing.linear }), -1, false));
    road.set(withDelay(260, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) })));
    word.set(withDelay(520, withTiming(1, { duration: 380, easing: Easing.out(Easing.back(1.4)) })));
    tag.set(withDelay(780, withTiming(1, { duration: 320, easing: Easing.out(Easing.quad) })));
    // drive off: lean back, then accelerate out to the right
    tilt.set(withDelay(1080, withSequence(withTiming(-6, { duration: 140 }), withTiming(0, { duration: 260 }))));
    busX.set(withDelay(1120, withTiming(width, { duration: 420, easing: Easing.in(Easing.cubic) })));
    exit.set(withDelay(EXIT_AT, withTiming(1, { duration: TOTAL_MS - EXIT_AT, easing: Easing.out(Easing.quad) })));

    const done = setTimeout(finish, TOTAL_MS + 30);
    const failsafe = setTimeout(finish, FAILSAFE_MS);
    // useReducedMotion() (checked before mounting) is synchronous but cached at startup;
    // double-check the live OS setting and bail out if motion should be reduced.
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => {
        if (r) finish();
      })
      .catch(() => {});
    return () => {
      clearTimeout(done);
      clearTimeout(failsafe);
    };
  }, [onDone, width, bg, busY, busX, tilt, wheel, road, word, tag, exit]);

  const rootStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.get() }));
  const gradStyle = useAnimatedStyle(() => ({ opacity: bg.get() }));
  const stageStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + exit.get() * 0.06 }] }));
  const busStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: busX.get() }, { translateY: busY.get() }, { rotate: `${tilt.get()}deg` }],
  }));
  const wheelStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${wheel.get()}deg` }] }));
  const roadStyle = useAnimatedStyle(() => ({ opacity: road.get(), transform: [{ scaleX: road.get() }] }));
  const dashStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -((wheel.get() / 360) * 36) }] }));
  const speedStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, busX.get() / 60) * (1 - exit.get()),
    transform: [{ translateX: busX.get() * 0.55 }],
  }));
  const wordStyle = useAnimatedStyle(() => ({
    opacity: word.get(),
    transform: [{ translateY: (1 - word.get()) * 26 }, { scale: 0.92 + word.get() * 0.08 }],
  }));
  const tagStyle = useAnimatedStyle(() => ({ opacity: tag.get(), transform: [{ translateY: (1 - tag.get()) * 10 }] }));

  const night = scheme === 'dark';
  const startColor = night ? '#0B0918' : palette.violet;
  const gradient: [string, string, string] = night ? ['#1A1240', '#3B22B8', '#6C2FD1'] : ['#6C4CF1', '#9B4DF3', '#FF4D8D'];
  const busSize = 80;
  const busH = busSize * 0.41;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: startColor, zIndex: 100 }, rootStyle]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => {
          if (finished.current) return;
          finished.current = true;
          onDone();
        }}
        accessibilityRole="button"
        accessibilityLabel={t('appName')}>
        <Animated.View style={[StyleSheet.absoluteFill, gradStyle]}>
          <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={[styles.glow, { top: '18%', right: -60 }]} />
          <View style={[styles.glow, { bottom: '14%', left: -80, backgroundColor: 'rgba(198,244,50,0.14)' }]} />
        </Animated.View>

        <Animated.View style={[StyleSheet.absoluteFill, styles.center, stageStyle]}>
          {/* the bus sits exactly at the screen centre, like the native splash icon */}
          <View style={{ width: '100%', alignItems: 'center', height: busH }}>
            <Animated.View style={[styles.road, { top: busH - LIFT - 4 }, roadStyle]}>
              <Animated.View style={[styles.dashRow, dashStyle]}>
                {Array.from({ length: 16 }).map((_, i) => (
                  <View key={i} style={styles.dash} />
                ))}
              </Animated.View>
            </Animated.View>
            <Animated.View style={[styles.speed, { top: busH * 0.22 - LIFT, right: '50%', marginRight: busSize / 2 + 8 }, speedStyle]}>
              <View style={[styles.speedLine, { width: 46 }]} />
              <View style={[styles.speedLine, { width: 30, marginLeft: 16 }]} />
              <View style={[styles.speedLine, { width: 40, marginLeft: 6 }]} />
            </Animated.View>
            <Animated.View style={busStyle}>
              <BusGlyph size={busSize} wheelStyle={wheelStyle} />
            </Animated.View>
          </View>

          <View style={[styles.textBlock, { marginTop: busH / 2 - LIFT + 22 }]}>
            <Animated.View style={wordStyle}>
              <Wordmark size={36} />
            </Animated.View>
            <Animated.Text style={[styles.tagline, tagStyle]} numberOfLines={2}>
              {t('tagline')}
            </Animated.Text>
          </View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  textBlock: { position: 'absolute', top: '50%', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 28 },
  glow: { position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.10)' },
  road: {
    position: 'absolute',
    left: -40,
    right: -40,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(0,0,0,0.18)',
    overflow: 'hidden',
  },
  dashRow: { flexDirection: 'row', position: 'absolute', top: 2, left: 0 },
  dash: { width: 18, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.55)', marginRight: 18 },
  speed: { position: 'absolute', gap: 9 },
  speedLine: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.75)' },
  tagline: {
    marginTop: 14,
    color: palette.lime,
    fontSize: 17,
    lineHeight: 27,
    fontWeight: '800',
    textAlign: 'center',
  },
});
