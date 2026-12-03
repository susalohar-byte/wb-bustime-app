import Ionicons from '@expo/vector-icons/Ionicons';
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
import { useApp } from '@/state/app-state';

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

export type MascotMood = 'idle' | 'question' | 'sleepy' | 'driving' | 'happy' | 'oops';

function Zzz({ size, color }: { size: number; color: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withRepeat(withTiming(1, { duration: 2400, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(p);
  }, [p]);
  const z1 = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * Math.abs(Math.sin(p.get() * Math.PI)), transform: [{ translateY: -3 * p.get() }] }));
  const z2 = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * Math.abs(Math.sin((p.get() + 0.33) * Math.PI)), transform: [{ translateY: -4 * p.get() }] }));
  const z3 = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * Math.abs(Math.sin((p.get() + 0.66) * Math.PI)), transform: [{ translateY: -5 * p.get() }] }));
  const f = size * 0.2;
  return (
    <View style={{ position: 'absolute', right: -size * 0.02, top: -size * 0.04, flexDirection: 'row', alignItems: 'flex-end' }} pointerEvents="none">
      <Animated.Text style={[{ color, fontWeight: '900', fontSize: f * 0.75, lineHeight: f }, z1]}>z</Animated.Text>
      <Animated.Text style={[{ color, fontWeight: '900', fontSize: f, lineHeight: f * 1.5, marginBottom: f * 0.4 }, z2]}>z</Animated.Text>
      <Animated.Text style={[{ color, fontWeight: '900', fontSize: f * 1.3, lineHeight: f * 1.9, marginBottom: f * 0.9 }, z3]}>Z</Animated.Text>
    </View>
  );
}

/**
 * The logo bus as the app's mascot, for empty / error / loading / success states.
 *  - question: "?" bubble (nothing found)      - sleepy: zzz (no buses right now)
 *  - driving: spinning wheels on a moving road  - happy: tick bubble (done)
 *  - oops: "!" bubble (something broke)         - idle: just floating
 * `icon` replaces the bubble content. Views + reanimated only, no images.
 */
export function BusMascot({
  mood = 'idle',
  size = 84,
  icon,
  onGradient,
}: {
  mood?: MascotMood;
  size?: number;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  /** sits on the brand gradient: translucent white halo instead of the theme tint */
  onGradient?: boolean;
}) {
  const { theme } = useApp();
  const driving = mood === 'driving';
  const float = useSharedValue(0);
  const spin = useSharedValue(0);
  const road = useSharedValue(0);

  useEffect(() => {
    float.set(
      driving
        ? withRepeat(withTiming(1, { duration: 190, easing: Easing.inOut(Easing.quad) }), -1, true)
        : withRepeat(withTiming(1, { duration: mood === 'sleepy' ? 1900 : 1200, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
    if (driving) {
      spin.set(withRepeat(withTiming(360, { duration: 620, easing: Easing.linear }), -1, false));
      road.set(withRepeat(withTiming(1, { duration: 480, easing: Easing.linear }), -1, false));
    } else {
      cancelAnimation(spin);
      cancelAnimation(road);
    }
    return () => {
      cancelAnimation(float);
      cancelAnimation(spin);
      cancelAnimation(road);
    };
  }, [driving, mood, float, spin, road]);

  const halo = size * 1.56;
  const dashW = size * 0.2;
  const busStyle = useAnimatedStyle(() => ({ transform: [{ translateY: float.get() * (driving ? -2 : -6) }] }));
  const shadowStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 - float.get() * (driving ? 0.03 : 0.12) }] }));
  const wheelStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.get()}deg` }] }));
  const roadStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -road.get() * dashW * 2 }] }));

  const bubbleBg = onGradient ? palette.lime : theme.active;
  const bubbleFg = onGradient ? INK : theme.onActive;
  const text = mood === 'question' ? '?' : mood === 'oops' ? '!' : null;
  const bubbleIcon = icon ?? (mood === 'happy' ? 'checkmark' : null);
  const bubble = size * 0.4;
  const groundY = halo / 2 + size * 0.41;

  return (
    <View style={{ width: halo, height: halo, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
      <View
        style={{
          position: 'absolute',
          width: halo,
          height: halo,
          borderRadius: halo / 2,
          backgroundColor: onGradient ? 'rgba(255,255,255,0.16)' : theme.tint,
          overflow: 'hidden',
        }}>
        {driving ? (
          <Animated.View style={[{ position: 'absolute', top: groundY + size * 0.06, left: 0, flexDirection: 'row' }, roadStyle]}>
            {Array.from({ length: 12 }).map((_, i) => (
              <View
                key={i}
                style={{
                  width: dashW,
                  height: Math.max(3, size * 0.04),
                  borderRadius: 2,
                  marginRight: dashW,
                  backgroundColor: onGradient ? 'rgba(255,255,255,0.55)' : theme.dark ? 'rgba(255,255,255,0.22)' : 'rgba(29,22,64,0.18)',
                }}
              />
            ))}
          </Animated.View>
        ) : null}
      </View>
      {driving ? null : (
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: groundY,
              width: size * 0.8,
              height: size * 0.09,
              borderRadius: size * 0.05,
              backgroundColor: onGradient || theme.dark ? 'rgba(0,0,0,0.28)' : 'rgba(29,22,64,0.14)',
            },
            shadowStyle,
          ]}
        />
      )}
      <Animated.View style={busStyle}>
        <BusGlyph size={size} wheelStyle={driving ? wheelStyle : undefined} />
      </Animated.View>
      {mood === 'sleepy' && !icon ? <Zzz size={halo} color={onGradient ? '#fff' : theme.dark ? palette.lime : palette.violet} /> : null}
      {text || bubbleIcon ? (
        <View
          style={{
            position: 'absolute',
            top: size * 0.04,
            right: size * 0.04,
            width: bubble,
            height: bubble,
            borderRadius: bubble / 2,
            backgroundColor: mood === 'oops' && !icon ? palette.pink : bubbleBg,
            borderWidth: 3,
            borderColor: onGradient ? 'rgba(255,255,255,0.9)' : theme.bg,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {bubbleIcon ? (
            <Ionicons name={bubbleIcon} size={bubble * 0.52} color={bubbleFg} />
          ) : (
            <Text style={{ color: mood === 'oops' ? '#fff' : bubbleFg, fontWeight: '900', fontSize: bubble * 0.56, lineHeight: bubble * 0.7 }}>{text}</Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wb: { backgroundColor: palette.lime },
});
