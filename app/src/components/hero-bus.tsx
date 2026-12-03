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

const BUS_W = 176;
const BUS_H = 66;

/** The logo bus driving along a road — the app's signature hero animation. */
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

  const dashStyle = useAnimatedStyle(() => ({ transform: [{ translateX: dash.get() }] }));
  const busStyle = useAnimatedStyle(() => ({ transform: [{ translateY: bob.get() }] }));
  const wheelStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${wheel.get()}deg` }] }));
  const cloudA = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - cloud.get()) * (w + 80) - 60 }] }));
  const cloudB = useAnimatedStyle(() => ({
    transform: [{ translateX: ((1 - cloud.get() + 0.5) % 1) * (w + 80) - 60 }],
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

      {/* a full-length bus in the logo's colours */}
      <Animated.View style={[styles.bus, { top: height - 12 - BUS_H, left: w / 2 - BUS_W / 2 }, busStyle]}>
        <View style={styles.body}>
          <View style={styles.roof} />
          <View style={styles.windows}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={styles.window} />
            ))}
            <View style={styles.windshield} />
          </View>
          <View style={styles.stripe} />
          <View style={styles.door} />
          <View style={styles.headlight} />
          <View style={styles.tail} />
        </View>
        <Animated.View style={[styles.wheel, { left: 26 }, wheelStyle]}>
          <View style={styles.hub} />
        </Animated.View>
        <Animated.View style={[styles.wheel, { right: 30 }, wheelStyle]}>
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
  bus: { position: 'absolute', width: BUS_W, height: BUS_H },
  body: {
    width: BUS_W,
    height: 54,
    borderRadius: 14,
    borderTopRightRadius: 22,
    backgroundColor: palette.lime,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },
  roof: { position: 'absolute', top: 3, left: 14, right: 26, height: 3, borderRadius: 2, backgroundColor: 'rgba(29,22,64,0.18)' },
  windows: { position: 'absolute', top: 10, left: 10, right: 8, flexDirection: 'row', gap: 5 },
  window: { width: 21, height: 17, borderRadius: 5, backgroundColor: palette.navy },
  windshield: { flex: 1, height: 20, borderRadius: 5, borderTopRightRadius: 13, backgroundColor: '#DFF7FF' },
  stripe: { position: 'absolute', left: 10, right: 44, top: 34, height: 5, borderRadius: 3, backgroundColor: palette.pink },
  door: { position: 'absolute', right: 30, top: 30, width: 12, height: 20, borderRadius: 3, backgroundColor: 'rgba(29,22,64,0.22)' },
  headlight: { position: 'absolute', right: 5, bottom: 9, width: 8, height: 6, borderRadius: 3, backgroundColor: '#FFF6B0' },
  tail: { position: 'absolute', left: 4, bottom: 9, width: 5, height: 6, borderRadius: 2, backgroundColor: palette.pink },
  wheel: {
    position: 'absolute',
    bottom: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: palette.navy,
    borderWidth: 2,
    borderColor: '#0E0A24',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 2,
  },
  hub: { width: 5, height: 8, borderRadius: 2.5, backgroundColor: '#C9C3E6' },
});
