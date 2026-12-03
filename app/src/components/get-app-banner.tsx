import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

import { IconTile, surface, Txt } from './ui';

/** Website only: invite visitors to install the Android app (link from admin → Settings → update URL). */
export function GetAppBanner() {
  const { theme, settings, config } = useApp();
  const [hidden, setHidden] = useState(false);
  if (Platform.OS !== 'web' || hidden || !config.update_url) return null;
  const bn = settings.lang === 'bn';
  return (
    <View style={[surface(theme, 1), styles.wrap]}>
      <IconTile icon="logo-google-playstore" size={38} />
      <View style={{ flex: 1 }}>
        <Txt variant="label">{bn ? 'অ্যাপটা ফোনে নিন' : 'Get the Android app'}</Txt>
        <Txt variant="caption" dim>
          {bn ? 'দ্রুত, অফলাইনেও চলে' : 'Faster, works offline'}
        </Txt>
      </View>
      <Pressable
        onPress={() => void Linking.openURL(config.update_url!).catch(() => {})}
        style={[styles.btn, { backgroundColor: theme.active }]}
        accessibilityRole="link">
        <Txt variant="label" color={theme.onActive}>
          {bn ? 'ইনস্টল' : 'Install'}
        </Txt>
      </Pressable>
      <Pressable onPress={() => setHidden(true)} hitSlop={8} accessibilityLabel="Close">
        <Ionicons name="close" size={18} color={theme.textFaint} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    marginBottom: 12,
  },
  btn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill },
});
