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

import { palette, radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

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
  display: { fontSize: 30, fontWeight: '800', letterSpacing: -0.6 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  heading: { fontSize: 17, fontWeight: '700' },
  body: { fontSize: 15, fontWeight: '500' },
  label: { fontSize: 13, fontWeight: '700' },
  caption: { fontSize: 12, fontWeight: '500' },
  mono: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
};

export function Txt({
  variant = 'body',
  dim,
  faint,
  color,
  style,
  ...rest
}: TextProps & { variant?: Variant; dim?: boolean; faint?: boolean; color?: string }) {
  const { theme } = useApp();
  return (
    <Text
      {...rest}
      style={[
        variantStyle[variant],
        { color: color ?? (faint ? theme.textFaint : dim ? theme.textDim : theme.text) },
        style,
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
  const aStyle = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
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

export function Card({ style, children, ...rest }: ViewProps) {
  const { theme } = useApp();
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: theme.card,
          borderRadius: radius.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.border,
          padding: 16,
          shadowColor: theme.shadow,
          shadowOpacity: theme.dark ? 0.35 : 0.08,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 3,
        },
        style,
      ]}>
      {children}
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
  const c = color ?? theme.primary;
  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: small ? 8 : 14,
        paddingVertical: small ? 3 : 8,
        borderRadius: radius.pill,
        backgroundColor: active ? c : theme.dark ? c + '26' : c + '18',
        borderWidth: active ? 0 : StyleSheet.hairlineWidth,
        borderColor: c + '55',
      }}>
      {icon ? <Ionicons name={icon} size={small ? 11 : 14} color={active ? '#fff' : c} /> : null}
      <Text style={{ color: active ? '#fff' : c, fontWeight: '700', fontSize: small ? 11 : 13 }}>{label}</Text>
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
          <View style={{ width: 4, height: 18, borderRadius: 2, backgroundColor: c }} />
        )}
        <Txt variant="heading" numberOfLines={1} style={{ fontSize: 18, flexShrink: 1 }}>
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
            backgroundColor: theme.primary + (theme.dark ? '26' : '14'),
            opacity: pressed ? 0.6 : 1,
          })}>
          <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13 }}>{action}</Text>
          <Ionicons name="chevron-forward" size={13} color={theme.primary} />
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
    <View style={{ backgroundColor: theme.card, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, padding: 14, gap: 12, marginBottom: 12 }}>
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

export function EmptyState({
  icon = 'bus-outline',
  title,
  hint,
  action,
  onAction,
}: {
  icon?: IconName;
  title: string;
  hint?: string;
  action?: string;
  onAction?: () => void;
}) {
  const { theme } = useApp();
  const y = useSharedValue(0);
  useEffect(() => {
    y.set(withRepeat(withTiming(-8, { duration: 1100, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [y]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 }}>
      <Animated.View
        style={[
          { width: 96, height: 96, borderRadius: 48, backgroundColor: theme.primary + '1F', alignItems: 'center', justifyContent: 'center' },
          a,
        ]}>
        <Ionicons name={icon} size={46} color={theme.primary} />
      </Animated.View>
      <Txt variant="heading" style={{ marginTop: 18, textAlign: 'center' }}>
        {title}
      </Txt>
      {hint ? (
        <Txt dim style={{ marginTop: 6, textAlign: 'center', lineHeight: 21 }}>
          {hint}
        </Txt>
      ) : null}
      {action && onAction ? <PrimaryButton label={action} onPress={onAction} style={{ marginTop: 18 }} /> : null}
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useApp();
  return (
    <EmptyState icon="cloud-offline-outline" title={t('errorTitle')} hint={t('errorHint')} action={t('retry')} onAction={onRetry} />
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
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** violet → pink brand gradient fill */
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
          paddingVertical: 15,
          paddingHorizontal: 22,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          shadowColor: theme.primary,
          shadowOpacity: 0.35,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 4,
        },
        style,
      ]}>
      {gradient ? (
        <LinearGradient
          colors={[theme.primary, palette.pink]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.md }]}
        />
      ) : null}
      {loading ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={19} color="#fff" /> : null}
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{label}</Text>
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
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginBottom: 10,
      }}>
      <Ionicons name="cloud-offline-outline" size={16} color={theme.warning} />
      <Txt variant="caption" color={theme.warning} style={{ fontWeight: '700' }}>
        {t('offline')}
      </Txt>
    </View>
  );
}
