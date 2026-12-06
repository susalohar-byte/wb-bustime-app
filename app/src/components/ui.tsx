import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { elevation, lineHeightFor, palette, radius, type as typeScale, type Theme } from '@/lib/theme';
import { useApp } from '@/state/app-state';

import { BusMascot, type MascotMood } from './brand';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function haptic(kind: 'light' | 'medium' | 'success' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else
    void Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(
      () => {},
    );
}

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'mono';
const variantStyle: Record<Variant, TextStyle> = {
  display: { ...typeScale.display, fontWeight: '800', letterSpacing: -0.6 },
  title: { ...typeScale.title, fontWeight: '800', letterSpacing: -0.3 },
  heading: { ...typeScale.heading, fontWeight: '700' },
  body: { ...typeScale.body, fontWeight: '500' },
  label: { ...typeScale.label, fontWeight: '700' },
  caption: { ...typeScale.caption, fontWeight: '500' },
  mono: { ...typeScale.mono, fontWeight: '800', fontVariant: ['tabular-nums'] },
};

/** Luminance-based ink for a solid colour fill: navy on light fills (lime, amber, mint…), white on dark ones. */
export function inkOn(hex: string): string {
  const c = hex.replace('#', '');
  if (c.length < 6) return '#fff';
  const ch = [0, 2, 4].map((i) => {
    const v = parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  const lum = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return lum > 0.2 ? palette.navy : '#fff';
}

export function Txt({
  variant = 'body',
  dim,
  faint,
  color,
  style,
  ...rest
}: TextProps & { variant?: Variant; dim?: boolean; faint?: boolean; color?: string }) {
  const { theme } = useApp();
  // A custom fontSize without its own lineHeight gets one from the scale, so Bengali never clips.
  const flat = style ? StyleSheet.flatten(style) : undefined;
  const autoLine = flat?.fontSize != null && flat.lineHeight == null ? { lineHeight: lineHeightFor(flat.fontSize) } : null;
  return (
    <Text
      {...rest}
      style={[
        variantStyle[variant],
        { color: color ?? (faint ? theme.textFaint : dim ? theme.textDim : theme.text) },
        style,
        autoLine,
      ]}
    />
  );
}

export function PressableScale({
  children,
  style,
  scaleTo = 0.96,
  onPress,
  hapticOnPress = true,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  scaleTo?: number;
  hapticOnPress?: boolean;
}) {
  const s = useSharedValue(1);
  const aStyle = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => {
        s.set(withSpring(scaleTo, { damping: 15, stiffness: 400 }));
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withSpring(1, { damping: 12, stiffness: 300 }));
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (hapticOnPress) haptic('light');
        onPress?.(e);
      }}>
      <Animated.View style={[style, aStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

/** The one card surface: same fill, hairline border, radius and shadow everywhere. */
export function surface(theme: Theme, level: 1 | 2 | 3 = 1): ViewStyle {
  return {
    backgroundColor: theme.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.border,
    ...elevation(theme, level),
  };
}

export function Card({ style, children, ...rest }: ViewProps) {
  const { theme } = useApp();
  return (
    <View {...rest} style={[surface(theme, 2), { padding: 16 }, style]}>
      {children}
    </View>
  );
}

/** Tappable list row / card — routes, buses, departures, saved items all use this. */
export function ListCard({
  children,
  onPress,
  style,
  accent,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** coloured strip on the leading edge (bus type colour) */
  accent?: string;
}) {
  const { theme } = useApp();
  return (
    <PressableScale
      accessibilityRole="button"
      {...rest}
      scaleTo={0.97}
      onPress={onPress}
      style={[
        surface(theme, 1),
        { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 10, overflow: 'hidden' },
        accent ? { paddingLeft: 18 } : null,
        style,
      ]}>
      {accent ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: accent }} /> : null}
      {children}
    </PressableScale>
  );
}

/**
 * Rounded icon tile used at the start of list rows and settings rows.
 *  - lime: the brand highlight (navy icon on lime) — the default for "this is a bus thing"
 *  - tint: quiet violet wash        - pink: secondary accent (featured / popular)
 *  - any hex colour: soft wash of that colour
 */
export function IconTile({
  icon,
  tone = 'lime',
  size = 44,
}: {
  icon: IconName;
  tone?: 'lime' | 'tint' | 'pink' | (string & {});
  size?: number;
}) {
  const { theme } = useApp();
  let bg: string;
  let fg: string;
  if (tone === 'lime') {
    bg = theme.highlight;
    fg = theme.onHighlight;
  } else if (tone === 'tint') {
    bg = theme.tint;
    fg = theme.dark ? '#CFC6FF' : theme.primary;
  } else if (tone === 'pink') {
    bg = palette.pink + (theme.dark ? '30' : '1C');
    fg = theme.dark ? '#FF8FB6' : '#E02C72';
  } else {
    bg = tone + (theme.dark ? '30' : '22');
    fg = tone;
  }
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.32), backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={Math.round(size * 0.46)} color={fg} />
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  color,
  icon,
  small,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  color?: string;
  icon?: IconName;
  small?: boolean;
}) {
  const { theme } = useApp();
  // Neutral chips select to the brand "active" pair (navy/lime). Coloured chips keep their colour as a dot / fill.
  const bg = active ? color ?? theme.active : color ? color + (theme.dark ? '2E' : '1C') : theme.card;
  const fg = active ? (color ? inkOn(color) : theme.onActive) : theme.text;
  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: small ? 5 : 6,
        paddingHorizontal: small ? 9 : 14,
        paddingVertical: small ? 2 : 7,
        borderRadius: radius.pill,
        backgroundColor: bg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: active ? bg : color ? color + '66' : theme.border,
      }}>
      {icon ? (
        <Ionicons name={icon} size={small ? 12 : 15} color={active ? fg : color ?? theme.highlightText} />
      ) : color && !active ? (
        <View style={{ width: small ? 6 : 8, height: small ? 6 : 8, borderRadius: 4, backgroundColor: color }} />
      ) : null}
      <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 12 : 14, lineHeight: small ? 19 : 22 }}>{label}</Text>
    </View>
  );
  if (!onPress) return content;
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }}>
      {content}
    </PressableScale>
  );
}

export function IconButton({
  icon,
  onPress,
  color,
  bg,
  size = 22,
  label,
}: {
  icon: IconName;
  onPress: () => void;
  color?: string;
  bg?: string;
  size?: number;
  label: string;
}) {
  const { theme } = useApp();
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}>
      <View
        style={{
          width: size + 20,
          height: size + 20,
          borderRadius: (size + 20) / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: bg ?? theme.cardAlt,
        }}>
        <Ionicons name={icon} size={size} color={color ?? theme.text} />
      </View>
    </PressableScale>
  );
}

export function SectionTitle({
  title,
  action,
  onAction,
  icon,
  color,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  icon?: IconName;
  color?: string;
}) {
  const { theme } = useApp();
  const c = color ?? theme.primary;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 12, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
        {icon ? (
          <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: c + (theme.dark ? '30' : '1C'), alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icon} size={16} color={c} />
          </View>
        ) : (
          <View style={{ width: 5, height: 20, borderRadius: 3, backgroundColor: theme.highlight }} />
        )}
        <Txt variant="heading" numberOfLines={1} style={{ fontSize: 18, lineHeight: 28, flexShrink: 1 }}>
          {title}
        </Txt>
      </View>
      {action && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={10}
          accessibilityRole="button"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 2,
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: radius.pill,
            backgroundColor: theme.tint,
            opacity: pressed ? 0.6 : 1,
          })}>
          <Text style={{ color: theme.dark ? '#CFC6FF' : palette.violetDeep, fontWeight: '800', fontSize: 13, lineHeight: 20 }}>{action}</Text>
          <Ionicons name="chevron-forward" size={13} color={theme.dark ? '#CFC6FF' : palette.violetDeep} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Placeholder block with a soft shimmer sweeping across (UI-thread animation). */
export function Skeleton({ height = 80, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const { theme } = useApp();
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1, false));
  }, [p]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -160 + p.get() * 760 }, { skewX: '-18deg' }] }));
  const shine = theme.dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.75)';
  return (
    <View style={[{ height, borderRadius: radius.lg, backgroundColor: theme.cardAlt, overflow: 'hidden' }, style]}>
      <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: 140 }, a]}>
        <LinearGradient colors={['transparent', shine, 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

/** Skeleton shaped like a TripCard, so loading results don't jump when they arrive. */
export function TripCardSkeleton() {
  const { theme } = useApp();
  return (
    <View style={[surface(theme, 1), { padding: 14, gap: 12, marginBottom: 10 }]}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Skeleton height={16} style={{ width: '45%', borderRadius: 8 }} />
        <Skeleton height={16} style={{ width: 54, borderRadius: 8 }} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Skeleton height={26} style={{ width: 76, borderRadius: 8 }} />
        <Skeleton height={6} style={{ flex: 1, borderRadius: 3 }} />
        <Skeleton height={26} style={{ width: 76, borderRadius: 8 }} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Skeleton height={12} style={{ width: '50%', borderRadius: 6 }} />
        <Skeleton height={24} style={{ width: 80, borderRadius: 12 }} />
      </View>
    </View>
  );
}

/**
 * Save/unsave heart with a pop + burst when it becomes active.
 * `light` = for use on gradient headers.
 */
export function HeartButton({
  active,
  onToggle,
  label,
  light,
  size = 20,
}: {
  active: boolean;
  onToggle: () => void;
  label: string;
  light?: boolean;
  size?: number;
}) {
  const { theme } = useApp();
  const scale = useSharedValue(1);
  const burst = useSharedValue(0);
  const heartStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: burst.get() > 0 && burst.get() < 1 ? 1 - burst.get() : 0,
    transform: [{ scale: 0.4 + burst.get() * 1.1 }],
  }));
  const box = size + 20;
  const activeColor = light ? '#FFD1E1' : theme.accent;
  return (
    <Pressable
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={() => {
        if (!active) {
          haptic('success');
          scale.set(withSequence(withTiming(0.7, { duration: 90 }), withSpring(1.25, { damping: 6, stiffness: 320 }), withSpring(1, { damping: 10 })));
          burst.set(0);
          burst.set(withTiming(1, { duration: 520, easing: Easing.out(Easing.quad) }));
        } else {
          haptic('light');
          scale.set(withSequence(withTiming(0.8, { duration: 80 }), withSpring(1, { damping: 12 })));
        }
        onToggle();
      }}>
      <View
        style={{
          width: box,
          height: box,
          borderRadius: box / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: light ? 'rgba(255,255,255,0.18)' : theme.cardAlt,
        }}>
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', width: box, height: box, borderRadius: box / 2, borderWidth: 3, borderColor: palette.pink }, ringStyle]}
        />
        <Animated.View style={heartStyle}>
          <Ionicons name={active ? 'heart' : 'heart-outline'} size={size} color={active ? activeColor : light ? '#fff' : theme.text} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

/**
 * Empty / "nothing here" state starring the bus mascot.
 * `mood` picks the bus's expression; `icon` (optional) is shown in its speech bubble instead of "?" / "!".
 */
export function EmptyState({
  mood = 'question',
  icon,
  title,
  hint,
  action,
  onAction,
  compact,
}: {
  mood?: MascotMood;
  icon?: IconName;
  title: string;
  hint?: string;
  action?: string;
  onAction?: () => void;
  compact?: boolean;
}) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: compact ? 20 : 40, paddingHorizontal: 24 }}>
      <BusMascot mood={mood} icon={icon} size={compact ? 64 : 84} />
      <Txt variant="heading" style={{ marginTop: 16, textAlign: 'center' }}>
        {title}
      </Txt>
      {hint ? (
        <Txt dim style={{ marginTop: 6, textAlign: 'center' }}>
          {hint}
        </Txt>
      ) : null}
      {action && onAction ? <PrimaryButton label={action} onPress={onAction} style={{ marginTop: 18 }} /> : null}
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useApp();
  return <EmptyState mood="oops" title={t('errorTitle')} hint={t('errorHint')} action={t('retry')} onAction={onRetry} />;
}

/** Loading state: the bus drives along while data arrives. */
export function LoadingState({ label, compact }: { label?: string; compact?: boolean }) {
  const { t } = useApp();
  return (
    <View style={{ alignItems: 'center', paddingVertical: compact ? 16 : 40, paddingHorizontal: 24 }} accessibilityRole="progressbar">
      <BusMascot mood="driving" size={compact ? 56 : 84} />
      <Txt dim style={{ marginTop: 14, textAlign: 'center' }}>
        {label ?? t('loading')}
      </Txt>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  icon,
  loading,
  disabled,
  style,
  gradient,
  textColor = '#fff',
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  textColor?: string;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** solid brand purple fill (a touch deeper at the far corner) */
  gradient?: boolean;
}) {
  const { theme } = useApp();
  return (
    <PressableScale
      onPress={disabled || loading ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={[
        {
          backgroundColor: theme.primary,
          opacity: disabled ? 0.5 : 1,
          borderRadius: radius.md,
          paddingVertical: 14,
          paddingHorizontal: 22,
          minHeight: 54,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          shadowColor: theme.dark ? '#000' : palette.violetDeep,
          shadowOpacity: 0.3,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 4,
        },
        style,
      ]}>
      {gradient ? (
        <LinearGradient
          colors={[palette.violet, palette.violet, palette.violetDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.md }]}
        />
      ) : null}
      {loading ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={19} color={textColor} /> : null}
          <Text style={{ color: textColor, fontWeight: '800', fontSize: 16, lineHeight: 25 }}>{label}</Text>
        </>
      )}
    </PressableScale>
  );
}

export function OfflineBanner() {
  const { t, theme } = useApp();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: theme.warning + '22',
        borderRadius: radius.md,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: theme.warning + '55',
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginBottom: 10,
      }}>
      <Ionicons name="cloud-offline-outline" size={16} color={theme.warning} />
      <Txt variant="caption" color={theme.dark ? theme.warning : '#8A5A00'} style={{ fontWeight: '700', flex: 1 }}>
        {t('offline')}
      </Txt>
    </View>
  );
}
