import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/state/app-state';

import { Wordmark } from './brand';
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

/**
 * The header every screen uses: no coloured block — it sits straight on the page.
 *  - tab screens: `back={false}` → a large title
 *  - inner screens: a soft round back button + title; the screen can add its own content in `children`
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
  /** extra content under the title row (search box, the stop's name…) */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const { theme } = useApp();
  return (
    <View style={[{ backgroundColor: theme.bg }, style]}>
      {back ? (
        <ScreenHeader title={title} subtitle={subtitle} right={right} />
      ) : (
        <View style={[styles.tabTop, { paddingTop: insets.top + 14 }]}>
          <View style={{ flex: 1 }}>
            {title ? (
              <Txt variant="display" numberOfLines={1} style={{ fontSize: 30, lineHeight: 42 }} accessibilityRole="header">
                {title}
              </Txt>
            ) : null}
            {subtitle ? (
              <Txt variant="label" dim numberOfLines={1}>
                {subtitle}
              </Txt>
            ) : null}
          </View>
          {right ? <View style={{ flexDirection: 'row', gap: 8 }}>{right}</View> : null}
        </View>
      )}
      {children ? <View style={[{ paddingHorizontal: 16, paddingBottom: 6, paddingTop: back ? 2 : 10 }, contentStyle]}>{children}</View> : null}
    </View>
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
  tabTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
});
