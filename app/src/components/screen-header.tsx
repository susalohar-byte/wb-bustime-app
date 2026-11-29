import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/state/app-state';

import { IconButton, Txt } from './ui';

export function ScreenHeader({
  title,
  subtitle,
  right,
  transparent,
  light,
}: {
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  transparent?: boolean;
  /** white foreground (for use on gradients) */
  light?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { theme } = useApp();
  const fg = light ? '#fff' : theme.text;
  return (
    <View
      style={{
        paddingTop: insets.top + 6,
        paddingHorizontal: 16,
        paddingBottom: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: transparent ? 'transparent' : theme.bg,
      }}>
      <IconButton
        icon="chevron-back"
        label="Back"
        color={fg}
        bg={light ? 'rgba(255,255,255,0.18)' : theme.cardAlt}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
      <View style={{ flex: 1 }}>
        {title ? (
          <Txt variant="heading" numberOfLines={1} color={fg}>
            {title}
          </Txt>
        ) : null}
        {subtitle ? (
          <Txt variant="caption" numberOfLines={1} color={light ? 'rgba(255,255,255,0.8)' : theme.textDim}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {right ? <View style={{ flexDirection: 'row', gap: 8 }}>{right}</View> : null}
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
