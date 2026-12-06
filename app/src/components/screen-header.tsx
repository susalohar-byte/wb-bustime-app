import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HEADER_RADIUS } from '@/lib/theme';
import { useApp } from '@/state/app-state';

import { BusGlyph, Wordmark } from './brand';
import { IconButton, Txt } from './ui';

const ON_HERO_DIM = 'rgba(255,255,255,0.86)';

export function ScreenHeader({
  title,
  subtitle,
  right,
  transparent,
  light,
  wordmark,
}: {
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  transparent?: boolean;
  /** white foreground (for use on gradients) */
  light?: boolean;
  /** show the small wordmark when there is no title */
  wordmark?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { theme, t } = useApp();
  const fg = light ? '#fff' : theme.text;
  return (
    <View
      style={{
        paddingTop: insets.top + 8,
        paddingHorizontal: 16,
        paddingBottom: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: transparent ? 'transparent' : theme.bg,
      }}>
      <IconButton
        icon="chevron-back"
        label={t('back')}
        color={fg}
        bg={light ? 'rgba(255,255,255,0.18)' : theme.cardAlt}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
      <View style={{ flex: 1 }}>
        {title ? (
          <Txt variant="heading" numberOfLines={1} color={fg} style={{ fontSize: 18, lineHeight: 27 }}>
            {title}
          </Txt>
        ) : wordmark ? (
          <Wordmark size={15} color={fg} />
        ) : null}
        {subtitle ? (
          <Txt variant="caption" numberOfLines={1} color={light ? ON_HERO_DIM : theme.textDim}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {right ? <View style={{ flexDirection: 'row', gap: 8 }}>{right}</View> : null}
    </View>
  );
}

/** Static soft circles behind every gradient header (cheap: no animation). */
function HeaderDecor() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[styles.blob, { width: 190, height: 190, top: -80, right: -50, backgroundColor: 'rgba(255,255,255,0.09)' }]} />
      <View style={[styles.blob, { width: 110, height: 110, top: -30, right: 40, backgroundColor: 'rgba(255,255,255,0.06)' }]} />
      <View style={[styles.blob, { width: 130, height: 130, bottom: -70, left: -45, backgroundColor: 'rgba(198,244,50,0.16)' }]} />
      {/* the bus's own colours as a small accent: lime + pink stripes along the bottom edge */}
      <View style={{ position: 'absolute', left: 22, bottom: 9, flexDirection: 'row', gap: 5 }}>
        <View style={{ width: 26, height: 4, borderRadius: 2, backgroundColor: '#C6F432' }} />
        <View style={{ width: 10, height: 4, borderRadius: 2, backgroundColor: '#FF4D8D' }} />
      </View>
    </View>
  );
}

/**
 * The branded header every screen uses: brand gradient, rounded bottom, soft blobs.
 *  - tab screens: `back={false}` → wordmark row + big title, with the logo bus parked on the right
 *  - inner screens: back button + title (or the wordmark when the screen draws its own hero in `children`)
 */
export function BrandHeader({
  title,
  subtitle,
  back = true,
  right,
  children,
  style,
  contentStyle,
}: {
  title?: string;
  subtitle?: string;
  back?: boolean;
  right?: React.ReactNode;
  /** extra content inside the gradient (search box, hero text…) */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const { theme } = useApp();
  return (
    <LinearGradient colors={theme.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.header, style]}>
      <HeaderDecor />
      {back ? (
        <ScreenHeader transparent light wordmark title={title} subtitle={subtitle} right={right} />
      ) : (
        <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20 }}>
          <View style={styles.tabTop}>
            <Wordmark size={15} />
            {right ? <View style={{ flexDirection: 'row', gap: 8 }}>{right}</View> : null}
          </View>
          <View style={styles.tabTitleRow}>
            <View style={{ flex: 1 }}>
              {title ? (
                <Txt variant="display" color="#fff" numberOfLines={1} style={{ fontSize: 28, lineHeight: 40 }} accessibilityRole="header">
                  {title}
                </Txt>
              ) : null}
              {subtitle ? (
                <Txt variant="label" color={ON_HERO_DIM} numberOfLines={1}>
                  {subtitle}
                </Txt>
              ) : null}
            </View>
            <BusGlyph size={84} style={{ marginBottom: 2 }} />
          </View>
        </View>
      )}
      {children ? <View style={[{ paddingHorizontal: back ? 20 : 16, paddingBottom: 18 }, contentStyle]}>{children}</View> : <View style={{ height: back ? 8 : 16 }} />}
    </LinearGradient>
  );
}

export function HeaderIcon({
  icon,
  onPress,
  label,
  light,
  color,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  label: string;
  light?: boolean;
  color?: string;
}) {
  const { theme } = useApp();
  return (
    <IconButton
      icon={icon}
      label={label}
      onPress={onPress}
      color={color ?? (light ? '#fff' : theme.text)}
      bg={light ? 'rgba(255,255,255,0.18)' : theme.cardAlt}
      size={20}
    />
  );
}

const styles = StyleSheet.create({
  header: { borderBottomLeftRadius: HEADER_RADIUS, borderBottomRightRadius: HEADER_RADIUS, overflow: 'hidden' },
  blob: { position: 'absolute', borderRadius: 999 },
  tabTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 },
  tabTitleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 10, marginBottom: 12 },
});
