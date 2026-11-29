import Ionicons from '@expo/vector-icons/Ionicons';
import * as Application from 'expo-application';
import { router } from 'expo-router';
import * as StoreReview from 'expo-store-review';
import * as WebBrowser from 'expo-web-browser';
import React from 'react';
import { Linking, Platform, ScrollView, Share, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Segmented } from '@/components/segmented';
import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { TabHeader, TabRoot } from '@/components/tab-screen';
import { Card, PressableScale, Txt, type IconName } from '@/components/ui';
import { isConfigured } from '@/lib/supabase';
import { radius } from '@/lib/theme';
import { useApp, type ThemeMode } from '@/state/app-state';

export default function SettingsTab() {
  const { theme, t, settings, updateSettings, config } = useApp();
  const insets = useSafeAreaInsets();
  const pkg = Application.applicationId;
  const storeUrl = config.update_url || (pkg ? `https://play.google.com/store/apps/details?id=${pkg}` : '');

  const openUrl = (url: string | null) => {
    if (!url) return;
    void WebBrowser.openBrowserAsync(url).catch(() => Linking.openURL(url).catch(() => {}));
  };

  const rate = async () => {
    try {
      if (Platform.OS !== 'web' && (await StoreReview.hasAction())) {
        await StoreReview.requestReview();
        return;
      }
    } catch {}
    openUrl(storeUrl);
  };

  const shareApp = async () => {
    try {
      await Share.share({ message: `${config.share_text ?? 'WB BusTime — West Bengal bus timetable'} ${storeUrl}`.trim() });
    } catch {}
  };

  return (
    <TabRoot>
      <TabHeader title={t('settings')} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: TAB_BAR_SPACE + insets.bottom }}>
        <Card style={{ gap: 18 }}>
          <View style={{ gap: 10 }}>
            <Label icon="language" text={t('language')} />
            <Segmented
              value={settings.lang}
              onChange={(lang) => updateSettings({ lang })}
              options={[
                { value: 'bn', label: 'বাংলা' },
                { value: 'en', label: 'English' },
              ]}
            />
          </View>
          <View style={{ gap: 10 }}>
            <Label icon="color-palette" text={t('theme')} />
            <Segmented<ThemeMode>
              value={settings.themeMode}
              onChange={(themeMode) => updateSettings({ themeMode })}
              options={[
                { value: 'system', label: t('themeSystem') },
                { value: 'light', label: t('themeLight') },
                { value: 'dark', label: t('themeDark') },
              ]}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Label icon="time" text={t('timeFormat')} />
            </View>
            <Switch
              value={settings.use24}
              onValueChange={(use24) => updateSettings({ use24 })}
              trackColor={{ true: theme.primary, false: theme.border }}
              thumbColor="#fff"
            />
          </View>
        </Card>

        <Card style={{ marginTop: 14, paddingVertical: 4 }}>
          <Row icon="star" color="#FFB020" text={t('rateApp')} onPress={rate} />
          <Row icon="share-social" color="#36B5FF" text={t('shareApp')} onPress={shareApp} />
          <Row
            icon="chatbubble-ellipses"
            color="#2ED3A1"
            text={t('feedback')}
            onPress={() => router.push({ pathname: '/report', params: { kind: 'suggestion' } })}
          />
          {config.contact_email ? (
            <Row icon="mail" color="#FF4D8D" text={config.contact_email} onPress={() => void Linking.openURL(`mailto:${config.contact_email}`).catch(() => {})} />
          ) : null}
          {config.privacy_url ? <Row icon="shield-checkmark" color="#6C4CF1" text={t('privacy')} onPress={() => openUrl(config.privacy_url)} /> : null}
          {config.terms_url ? <Row icon="document-text" color="#9A95B5" text={t('terms')} onPress={() => openUrl(config.terms_url)} last /> : null}
        </Card>

        <View style={{ alignItems: 'center', marginTop: 26, gap: 4 }}>
          <Txt variant="heading">WB BusTime</Txt>
          <Txt variant="caption" faint>
            {t('version')} {Application.nativeApplicationVersion ?? '1.0.0'} ({Application.nativeBuildVersion ?? '1'})
          </Txt>
          {!isConfigured ? (
            <Txt variant="caption" color={theme.warning} style={{ marginTop: 6, textAlign: 'center' }}>
              Demo data mode — set EXPO_PUBLIC_SUPABASE_URL to connect the admin panel
            </Txt>
          ) : null}
          <Txt variant="caption" faint style={{ marginTop: 6 }}>
            Made with ❤️ in West Bengal
          </Txt>
        </View>
      </ScrollView>
    </TabRoot>
  );
}

function Label({ icon, text }: { icon: IconName; text: string }) {
  const { theme } = useApp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Ionicons name={icon} size={18} color={theme.primary} />
      <Txt variant="heading">{text}</Txt>
    </View>
  );
}

function Row({ icon, color, text, onPress, last }: { icon: IconName; color: string; text: string; onPress: () => void; last?: boolean }) {
  const { theme } = useApp();
  return (
    <PressableScale
      scaleTo={0.98}
      onPress={onPress}
      style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
      <View style={[styles.rowIcon, { backgroundColor: color + '22' }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <Txt variant="body" style={{ flex: 1, fontWeight: '600' }}>
        {text}
      </Txt>
      <Ionicons name="chevron-forward" size={18} color={theme.textFaint} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  rowIcon: { width: 36, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
