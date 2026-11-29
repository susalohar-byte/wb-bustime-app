import React, { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { palette } from '@/lib/theme';

/** A cute animated bus driving along a road — the app's signature hero animation. */
export function HeroBus({ height = 92 }: { height?: number }) {
  const [w, setW] = useState(320);
  const dash = useSharedValue(0);
  const bob = useSharedValue(0);
  const wheel = useSharedValue(0);
  const cloud = useSharedValue(0);

  useEffect(() => {
    dash.set(withRepeat(withTiming(-40, { duration: 500, easing: Easing.linear }), -1, false));
    bob.set(withRepeat(
      withSequence(withTiming(-2.5, { duration: 180 }), withTiming(0, { duration: 180 })),
      -1,
      false,
    ));
    wheel.set(withRepeat(withTiming(360, { duration: 600, easing: Easing.linear }), -1, false));
    cloud.set(withRepeat(withTiming(1, { duration: 9000, easing: Easing.linear }), -1, false));
  }, [dash, bob, wheel, cloud]);

  const dashStyle = useAnimatedStyle(() => ({ transform: [{ translateX: dash.value }] }));
  const busStyle = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));
  const wheelStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${wheel.value}deg` }] }));
  const cloudA = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - cloud.value) * (w + 80) - 60 }] }));
  const cloudB = useAnimatedStyle(() => ({
    transform: [{ translateX: ((1 - cloud.value + 0.5) % 1) * (w + 80) - 60 }],
  }));

  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const dashes = Math.ceil(w / 40) + 2;

  return (
    <View style={{ height, overflow: 'hidden' }} onLayout={onLayout} pointerEvents="none">
      <Animated.View style={[styles.cloud, { top: 6, width: 54 }, cloudA]} />
      <Animated.View style={[styles.cloud, { top: 22, width: 38, opacity: 0.5 }, cloudB]} />

      {/* road */}
      <View style={[styles.road, { top: height - 22 }]}>
        <Animated.View style={[{ flexDirection: 'row', position: 'absolute', top: 7 }, dashStyle]}>
          {Array.from({ length: dashes }).map((_, i) => (
            <View key={i} style={styles.dash} />
          ))}
        </Animated.View>
      </View>

      {/* bus */}
      <Animated.View style={[styles.bus, { top: height - 66, left: w / 2 - 55 }, busStyle]}>
        <View style={styles.busBody}>
          <View style={styles.windowsRow}>
            <View style={[styles.window, { width: 18, borderTopLeftRadius: 8 }]} />
            <View style={styles.window} />
            <View style={styles.window} />
            <View style={[styles.window, { width: 24, borderTopRightRadius: 10, backgroundColor: '#E6FBFF' }]} />
          </View>
          <View style={styles.stripe} />
          <View style={styles.headlight} />
        </View>
        <Animated.View style={[styles.wheel, { left: 16 }, wheelStyle]}>
          <View style={styles.hub} />
        </Animated.View>
        <Animated.View style={[styles.wheel, { right: 16 }, wheelStyle]}>
          <View style={styles.hub} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  cloud: { position: 'absolute', height: 14, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.35)' },
  road: { position: 'absolute', left: 0, right: 0, height: 18, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 9 },
  dash: { width: 20, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.7)', marginRight: 20 },
  bus: { position: 'absolute', width: 110, height: 52 },
  busBody: {
    width: 110,
    height: 42,
    borderRadius: 12,
    borderTopRightRadius: 18,
    backgroundColor: palette.lime,
    paddingTop: 6,
    paddingHorizontal: 8,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  windowsRow: { flexDirection: 'row', gap: 5 },
  window: { width: 16, height: 14, borderRadius: 4, backgroundColor: '#1D1640' },
  stripe: { marginTop: 6, height: 4, borderRadius: 2, backgroundColor: palette.pink, width: 80 },
  headlight: { position: 'absolute', right: 4, bottom: 6, width: 7, height: 5, borderRadius: 3, backgroundColor: '#FFF6B0' },
  wheel: {
    position: 'absolute',
    bottom: 0,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#1D1640',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 2,
  },
  hub: { width: 4, height: 7, borderRadius: 2, backgroundColor: '#C9C3E6' },
});
