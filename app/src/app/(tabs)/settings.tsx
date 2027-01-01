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
import { BusGlyph, Wordmark } from '@/components/brand';
import { Card, IconTile, PressableScale, Txt, type IconName } from '@/components/ui';
import { isConfigured } from '@/lib/server';
import { palette, radius } from '@/lib/theme';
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
      await Share.share({ message: `${config.share_text ?? 'Bus Asche — West Bengal bus timetable'} ${storeUrl}`.trim() });
    } catch {}
  };

  return (
    <TabRoot>
      
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: TAB_BAR_SPACE + insets.bottom }}>
        <View style={{ marginHorizontal: -16, marginBottom: 16 }}>
          <TabHeader title={t('settings')} />
        </View>
        <GroupLabel text={t('preferences')} />
        <Card style={{ gap: 20 }}>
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
            <Label icon="location" text={t('stopNamesIn')} />
            <Segmented
              value={settings.stopLang ?? 'bn'}
              onChange={(stopLang) => updateSettings({ stopLang })}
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
              trackColor={{ true: theme.dark ? palette.lime : palette.navy, false: theme.border }}
              thumbColor={settings.use24 ? (theme.dark ? palette.navy : palette.lime) : '#fff'}
              {...(Platform.OS === 'web' ? ({ activeThumbColor: theme.dark ? palette.navy : palette.lime } as object) : null)}
            />
          </View>
        </Card>

        <GroupLabel text={t('support')} />
        <Card style={{ paddingVertical: 4 }}>
          <Row icon="star" tone="lime" text={t('rateApp')} onPress={rate} />
          <Row icon="share-social" tone="tint" text={t('shareApp')} onPress={shareApp} />
          <Row icon="add-circle" tone="lime" text={t('addBusCard')} onPress={() => router.push('/add-bus')} />
          <Row
            icon="chatbubble-ellipses"
            tone="pink"
            text={t('feedback')}
            onPress={() => router.push({ pathname: '/report', params: { kind: 'suggestion' } })}
            last={!config.contact_email}
          />
          {config.contact_email ? (
            <Row icon="mail" tone="tint" text={config.contact_email} onPress={() => void Linking.openURL(`mailto:${config.contact_email}`).catch(() => {})} last />
          ) : null}
        </Card>

        {config.privacy_url || config.terms_url ? (
          <>
            <GroupLabel text={t('legal')} />
            <Card style={{ paddingVertical: 4 }}>
              {config.privacy_url ? (
                <Row icon="shield-checkmark" tone="tint" text={t('privacy')} onPress={() => openUrl(config.privacy_url)} last={!config.terms_url} />
              ) : null}
              {config.terms_url ? <Row icon="document-text" tone="tint" text={t('terms')} onPress={() => openUrl(config.terms_url)} last /> : null}
            </Card>
          </>
        ) : null}

        {/* brand footer: the logo bus + wordmark + version */}
        <View style={[styles.brand, { backgroundColor: theme.heroGradient[0] }]}>
          <View style={styles.brandBlobA} />
          <View style={styles.brandBlobB} />
          <BusGlyph size={104} />
          <View style={{ flex: 1, gap: 2 }}>
            <Wordmark size={20} />
            <Txt variant="caption" color="rgba(255,255,255,0.9)" style={{ fontWeight: '700' }}>
              {t('version')} {Application.nativeApplicationVersion ?? '1.0.0'} ({Application.nativeBuildVersion ?? '1'})
            </Txt>
          </View>
        </View>
        <View style={{ alignItems: 'center', marginTop: 16, gap: 4 }}>
          {!isConfigured ? (
            <Txt variant="caption" color={theme.warningText} style={{ textAlign: 'center' }}>
              Demo data mode — set EXPO_PUBLIC_API_URL to connect to your server
            </Txt>
          ) : null}
          <Txt variant="caption" dim>
            {t('madeIn')}
          </Txt>
        </View>
      </ScrollView>
    </TabRoot>
  );
}

function GroupLabel({ text }: { text: string }) {
  return (
    <Txt variant="label" dim style={{ marginTop: 20, marginBottom: 8, marginLeft: 4 }} accessibilityRole="header">
      {text}
    </Txt>
  );
}

function Label({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <IconTile icon={icon} tone="tint" size={32} />
      <Txt variant="heading">{text}</Txt>
    </View>
  );
}

function Row({ icon, tone, text, onPress, last }: { icon: IconName; tone: 'lime' | 'tint' | 'pink'; text: string; onPress: () => void; last?: boolean }) {
  const { theme } = useApp();
  return (
    <PressableScale
      scaleTo={0.98}
      onPress={onPress}
      style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
      <IconTile icon={icon} tone={tone} size={38} />
      <Txt variant="body" numberOfLines={1} style={{ flex: 1, fontWeight: '600' }}>
        {text}
      </Txt>
      <Ionicons name="chevron-forward" size={18} color={theme.textFaint} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 24, padding: 20, borderRadius: radius.lg, overflow: 'hidden' },
  brandBlobA: { position: 'absolute', width: 150, height: 150, borderRadius: 75, top: -70, right: -40, backgroundColor: 'rgba(255,255,255,0.10)' },
  brandBlobB: { position: 'absolute', width: 90, height: 90, borderRadius: 45, bottom: -50, left: 60, backgroundColor: 'rgba(198,244,50,0.14)' },
});
