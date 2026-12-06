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
/** The bus first stands still, exactly as on the native splash, so the two screens read as one. */
const HOLD = 650;
const TOTAL_MS = 2900 + HOLD;
const EXIT_AT = 2560 + HOLD;
/** When the bus stops cruising and drives off to the right. */
const LEAVE_AT = 2150 + HOLD;
/** Hard upper bound: whatever happens (busy JS thread, animation hiccup), the intro is gone by then. */
const FAILSAFE_MS = 4800;
/** How far the bus rises to make room for the wordmark. */
const LIFT = 56;
/** Width of one repeat of the roadside scenery. */
const SCENE_W = 440;
/** Width of one repeat of the far hills. */
const HILLS_W = 560;
/** The bus grows from the native-splash size to this scale while it rises onto the road. */
const GROW = 1.75;

// The intro plays at most once per cold start (module state survives remounts, not app restarts).
let played = false;
export function shouldPlayIntro(reduceMotion: boolean): boolean {
  return !played && !reduceMotion;
}

/**
 * Branded intro shown over the app right after the native splash hides.
 * It starts with the same picture as the native splash (bus centred on violet / night background),
 * so the hand-over is seamless; the bus then rises onto a road, cruises along it (road markings and
 * roadside trees stream past, wheels spin, body bobs) while the wordmark appears, and drives off-screen.
 * The app itself is already mounted underneath, so this never delays loading; tap anywhere to skip.
 */
export function IntroSplash({ onDone }: { onDone: () => void }) {
  const { t } = useApp();
  const scheme = useColorScheme();
  const { width } = useWindowDimensions();
  const finished = useRef(false);

  const far = useSharedValue(0);
  const busY = useSharedValue(0);
  const busX = useSharedValue(0);
  const tilt = useSharedValue(0);
  const wheel = useSharedValue(0);
  const road = useSharedValue(0);
  const word = useSharedValue(0);
  const tag = useSharedValue(0);
  const exit = useSharedValue(0);
  const grow = useSharedValue(0);
  const dash = useSharedValue(0);
  const bob = useSharedValue(0);
  const scene = useSharedValue(0);

  useEffect(() => {
    played = true;
    const finish = () => {
      if (finished.current) return;
      finished.current = true;
      onDone();
    };

    // 1) stand still (same picture as the native splash)  2) engine starts: a little hop, wheels turn
    // 3) the bus rises onto the road while the scenery fades in  4) cruise  5) drive off
    busY.set(
      withDelay(
        HOLD,
        withSequence(
          withTiming(-10, { duration: 150, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 160, easing: Easing.in(Easing.quad) }),
          withDelay(40, withTiming(-LIFT, { duration: 420, easing: Easing.out(Easing.back(1.4)) })),
        ),
      ),
    );
    grow.set(withDelay(HOLD + 350, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) })));
    wheel.set(withDelay(HOLD, withRepeat(withTiming(360, { duration: 420, easing: Easing.linear }), -1, false)));
    dash.set(withDelay(HOLD, withRepeat(withTiming(1, { duration: 260, easing: Easing.linear }), -1, false)));
    scene.set(withDelay(HOLD, withRepeat(withTiming(1, { duration: 1500, easing: Easing.linear }), -1, false)));
    // far hills and clouds drift much slower than the roadside (parallax)
    far.set(withDelay(HOLD, withRepeat(withTiming(1, { duration: 9000, easing: Easing.linear }), -1, false)));
    // engine rumble: a small, quick bob once the bus is on the road
    bob.set(withDelay(HOLD + 780, withRepeat(withSequence(withTiming(1, { duration: 150 }), withTiming(0, { duration: 150 })), -1, false)));
    road.set(withDelay(HOLD + 260, withTiming(1, { duration: 460, easing: Easing.out(Easing.cubic) })));
    word.set(withDelay(HOLD + 620, withTiming(1, { duration: 380, easing: Easing.out(Easing.back(1.4)) })));
    tag.set(withDelay(HOLD + 880, withTiming(1, { duration: 320, easing: Easing.out(Easing.quad) })));
    // drive off: lean back, then accelerate out to the right
    tilt.set(withDelay(LEAVE_AT - 40, withSequence(withTiming(-6, { duration: 140 }), withTiming(0, { duration: 260 }))));
    busX.set(withDelay(LEAVE_AT, withTiming(width, { duration: 440, easing: Easing.in(Easing.cubic) })));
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
  }, [onDone, width, far, busY, busX, tilt, wheel, road, word, tag, exit, grow, dash, bob, scene]);

  const rootStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.get() }));
  const skyStyle = useAnimatedStyle(() => ({ opacity: road.get() }));
  const hillStyle = useAnimatedStyle(() => ({ opacity: road.get(), transform: [{ translateX: -far.get() * HILLS_W }] }));
  const cloudStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -far.get() * 2 * width }] }));
  const stageStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + exit.get() * 0.06 }] }));
  const busStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: busX.get() },
      { translateY: busY.get() - bob.get() * 2.5 },
      { scale: 1 + grow.get() * (GROW - 1) },
      { rotate: `${tilt.get()}deg` },
    ],
  }));
  const wheelStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${wheel.get()}deg` }] }));
  const roadStyle = useAnimatedStyle(() => ({ opacity: road.get(), transform: [{ scaleX: 0.4 + road.get() * 0.6 }] }));
  const dashStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -dash.get() * 56 }] }));
  const sceneStyle = useAnimatedStyle(() => ({ opacity: road.get() * 0.9, transform: [{ translateX: -scene.get() * SCENE_W }] }));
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
  const busSize = 80;
  const busH = busSize * 0.41;
  // where the wheels touch down once the bus has risen and grown (relative to the bus row's top)
  const groundY = busH / 2 + (busH * GROW) / 2 - LIFT;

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
        {/* sky: a lime sun and slow clouds, on the same flat colour as the splash */}
        <Animated.View style={[StyleSheet.absoluteFill, skyStyle]} pointerEvents="none">
          <View style={styles.sun} />
          <Animated.View style={[{ position: 'absolute', top: '22%', left: 0, flexDirection: 'row' }, cloudStyle]}>
            {[0, 1, 2].map((k) => (
              <View key={k} style={{ width, height: 60 }}>
                <View style={[styles.cloud, { left: width * 0.12, top: 6, width: 86 }]} />
                <View style={[styles.cloud, { left: width * 0.2, top: 0, width: 48, opacity: 0.7 }]} />
                <View style={[styles.cloud, { left: width * 0.66, top: 30, width: 64, opacity: 0.6 }]} />
              </View>
            ))}
          </Animated.View>
        </Animated.View>

        <Animated.View style={[StyleSheet.absoluteFill, styles.center, stageStyle]}>
          {/* the bus sits exactly at the screen centre, like the native splash icon */}
          <View style={{ width: '100%', alignItems: 'center', height: busH }}>
            {/* far hills, drifting slowly behind everything */}
            <Animated.View style={[styles.hills, { top: groundY - 8 - 70 }, hillStyle]}>
              {[0, 1, 2].map((k) => (
                <View key={k} style={{ width: HILLS_W, height: 70 }}>
                  <View style={[styles.hill, { left: -20, width: 240, height: 240, bottom: -180 }]} />
                  <View style={[styles.hill, { left: 170, width: 300, height: 300, bottom: -238, backgroundColor: 'rgba(255,255,255,0.07)' }]} />
                  <View style={[styles.hill, { left: 380, width: 200, height: 200, bottom: -156 }]} />
                </View>
              ))}
            </Animated.View>
            {/* roadside trees and a bus-stop sign streaming past */}
            <Animated.View style={[styles.scene, { top: groundY - 8 - 46 }, sceneStyle]}>
              {[0, 1].map((k) => (
                <View key={k} style={{ width: SCENE_W, height: 46 }}>
                  <View style={[styles.tree, { left: 30 }]}>
                    <View style={styles.leaf} />
                    <View style={styles.trunk} />
                  </View>
                  <View style={[styles.tree, { left: 190, transform: [{ scale: 0.78 }] }]}>
                    <View style={styles.leaf} />
                    <View style={styles.trunk} />
                  </View>
                  <View style={[styles.sign, { left: 330 }]}>
                    <View style={styles.signBoard} />
                    <View style={styles.signPole} />
                  </View>
                </View>
              ))}
            </Animated.View>
            <Animated.View style={[styles.road, { top: groundY - 8 }, roadStyle]}>
              <Animated.View style={[styles.dashRow, dashStyle]}>
                {Array.from({ length: 14 }).map((_, i) => (
                  <View key={i} style={styles.dash} />
                ))}
              </Animated.View>
            </Animated.View>
            <Animated.View style={[styles.speed, { top: groundY - busH * GROW * 0.8, right: '50%', marginRight: (busSize * GROW) / 2 + 10 }, speedStyle]}>
              <View style={[styles.speedLine, { width: 46 }]} />
              <View style={[styles.speedLine, { width: 30, marginLeft: 16 }]} />
              <View style={[styles.speedLine, { width: 40, marginLeft: 6 }]} />
            </Animated.View>
            <Animated.View style={busStyle}>
              <BusGlyph size={busSize} wheelStyle={wheelStyle} />
            </Animated.View>
          </View>

          <View style={[styles.textBlock, { marginTop: groundY - busH / 2 + 46 }]}>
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
  sun: { position: 'absolute', top: '13%', right: 44, width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(198,244,50,0.85)' },
  cloud: { position: 'absolute', height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.28)' },
  hills: { position: 'absolute', left: 0, flexDirection: 'row', height: 70, overflow: 'hidden' },
  hill: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.10)' },
  road: {
    position: 'absolute',
    left: -40,
    right: -40,
    height: 26,
    backgroundColor: 'rgba(15,10,40,0.34)',
    borderTopWidth: 2,
    borderBottomWidth: 2,
    borderColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
  },
  dashRow: { flexDirection: 'row', position: 'absolute', top: 9, left: 0 },
  dash: { width: 28, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.8)', marginRight: 28 },
  scene: { position: 'absolute', left: 0, flexDirection: 'row', height: 46 },
  tree: { position: 'absolute', bottom: 0, alignItems: 'center' },
  leaf: { width: 26, height: 30, borderRadius: 13, backgroundColor: 'rgba(198,244,50,0.55)' },
  trunk: { width: 4, height: 14, marginTop: -4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.4)' },
  sign: { position: 'absolute', bottom: 0, alignItems: 'center' },
  signBoard: { width: 18, height: 14, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.6)' },
  signPole: { width: 3, height: 24, backgroundColor: 'rgba(255,255,255,0.4)' },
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
