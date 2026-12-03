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

import { BusGlyph } from './brand';

const BUS = 84;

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

      {/* the logo bus */}
      <Animated.View style={[styles.bus, { top: height - 14 - BUS * 0.82, left: w / 2 - BUS / 2 }, busStyle]}>
        <BusGlyph size={BUS} wheelStyle={wheelStyle} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  cloud: { position: 'absolute', height: 14, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.35)' },
  road: { position: 'absolute', left: 0, right: 0, height: 18, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 9 },
  dash: { width: 20, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.7)', marginRight: 20 },
  bus: { position: 'absolute' },
});
