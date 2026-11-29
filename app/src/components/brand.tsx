import React, { useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type AnimatedStyle,
} from 'react-native-reanimated';

import { palette } from '@/lib/theme';

const INK = '#1D1640';

/**
 * The app-icon bus drawn with plain Views, using the same proportions as
 * assets/images/splash-icon.png so the in-app intro continues the native splash seamlessly.
 * `size` is the width of the bus body; the glyph is `size` wide and ~0.82×size tall.
 */
export function BusGlyph({
  size = 96,
  wheelStyle,
  style,
}: {
  size?: number;
  wheelStyle?: AnimatedStyle<ViewStyle>;
  style?: StyleProp<ViewStyle>;
}) {
  const s = size;
  const wheelR = s * 0.11;
  const hubR = s * 0.042;
  return (
    <View style={[{ width: s, height: s * 0.82 }, style]} pointerEvents="none">
      <View
        style={{
          width: s,
          height: s * 0.693,
          borderRadius: s * 0.166,
          backgroundColor: palette.lime,
        }}>
        {[0.111, 0.375, 0.639].map((left, i) => (
          <View
            key={left}
            style={{
              position: 'absolute',
              top: s * 0.111,
              left: s * left,
              width: s * (i === 2 ? 0.25 : 0.208),
              height: s * 0.194,
              borderRadius: s * 0.045,
              backgroundColor: INK,
            }}
          />
        ))}
        <View
          style={{
            position: 'absolute',
            top: s * 0.402,
            left: s * 0.111,
            width: s * 0.61,
            height: s * 0.069,
            borderRadius: s * 0.035,
            backgroundColor: palette.pink,
          }}
        />
        <View
          style={{
            position: 'absolute',
            top: s * 0.5,
            left: s * 0.806,
            width: s * 0.096,
            height: s * 0.068,
            borderRadius: s * 0.022,
            backgroundColor: '#FFF6B0',
          }}
        />
      </View>
      {[0.236, 0.764].map((cx) => (
        <Animated.View
          key={cx}
          style={[
            {
              position: 'absolute',
              left: s * cx - wheelR,
              top: s * 0.708 - wheelR,
              width: wheelR * 2,
              height: wheelR * 2,
              borderRadius: wheelR,
              backgroundColor: INK,
              alignItems: 'center',
              justifyContent: 'center',
            },
            wheelStyle,
          ]}>
          <View style={{ width: hubR * 2, height: hubR * 2, borderRadius: hubR, backgroundColor: '#C8C3E6' }} />
          {/* a small notch so the wheel visibly turns */}
          <View
            style={{
              position: 'absolute',
              top: wheelR * 0.18,
              width: Math.max(2, s * 0.02),
              height: wheelR * 0.36,
              borderRadius: 2,
              backgroundColor: '#C8C3E6',
            }}
          />
        </Animated.View>
      ))}
    </View>
  );
}

/** "WB BusTime" wordmark: lime pill "WB" + heavy white "BusTime". */
export function Wordmark({ size = 34, color = '#fff' }: { size?: number; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.22 }}>
      <View style={[styles.wb, { borderRadius: size * 0.3, paddingHorizontal: size * 0.24, paddingVertical: size * 0.04 }]}>
        <Text style={{ color: INK, fontSize: size * 0.82, fontWeight: '900', letterSpacing: -0.5 }}>WB</Text>
      </View>
      <Text style={{ color, fontSize: size, fontWeight: '900', letterSpacing: -1 }}>BusTime</Text>
    </View>
  );
}

interface BlobSpec {
  size: number;
  top?: number;
  left?: number;
  right?: number;
  bottom?: number;
  color: string;
  dx: number;
  dy: number;
  duration: number;
}

function Blob({ spec, active }: { spec: BlobSpec; active: boolean }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      cancelAnimation(p);
      return;
    }
    p.set(withRepeat(withTiming(1, { duration: spec.duration, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(p);
  }, [active, p, spec.duration]);
  const a = useAnimatedStyle(() => ({
    transform: [{ translateX: p.get() * spec.dx }, { translateY: p.get() * spec.dy }, { scale: 1 + p.get() * 0.08 }],
  }));
  const { size, color, top, left, right, bottom } = spec;
  return (
    <Animated.View
      style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: color, top, left, right, bottom }, a]}
    />
  );
}

const DEFAULT_BLOBS: BlobSpec[] = [
  { size: 190, top: -50, right: -40, color: 'rgba(255,255,255,0.12)', dx: -18, dy: 14, duration: 5200 },
  { size: 150, top: 110, left: -70, color: 'rgba(198,244,50,0.18)', dx: 22, dy: -10, duration: 6400 },
  { size: 90, bottom: 30, right: 40, color: 'rgba(255,77,141,0.22)', dx: -14, dy: -16, duration: 4600 },
];

/** Soft drifting circles for gradient backgrounds. Animated on the UI thread; pass active={false} to pause. */
export function FloatingBlobs({ blobs = DEFAULT_BLOBS, active = true }: { blobs?: BlobSpec[]; active?: boolean }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {blobs.map((b, i) => (
        <Blob key={i} spec={b} active={active} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wb: { backgroundColor: palette.lime },
});
