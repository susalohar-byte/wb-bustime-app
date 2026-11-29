import Ionicons from '@expo/vector-icons/Ionicons';
import * as Application from 'expo-application';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette, radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

import { HeroBus } from './hero-bus';
import { PrimaryButton, Txt } from './ui';

export function currentVersionCode(): number {
  const raw = Application.nativeBuildVersion;
  const n = raw ? parseInt(raw, 10) : NaN;
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER; // web / unknown → never force update
}

function openStore(url: string | null) {
  const pkg = Application.applicationId;
  const fallback =
    Platform.OS === 'android' && pkg ? `https://play.google.com/store/apps/details?id=${pkg}` : null;
  const target = url || fallback;
  if (target) void Linking.openURL(target).catch(() => {});
}

function FullScreen({ children }: { children: React.ReactNode }) {
  const { theme } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={theme.heroGradient} style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom + 16 }}>
      {children}
    </LinearGradient>
  );
}

export function UpdateGate() {
  const { t, config } = useApp();
  return (
    <FullScreen>
      <View style={styles.center}>
        <Animated.View entering={FadeInDown.springify()} style={styles.iconBubble}>
          <Ionicons name="rocket" size={46} color="#fff" />
        </Animated.View>
        <Txt variant="title" color="#fff" style={{ textAlign: 'center', marginTop: 20 }}>
          {t('updateTitle')}
        </Txt>
        <Txt color="rgba(255,255,255,0.85)" style={{ textAlign: 'center', marginTop: 8, lineHeight: 22 }}>
          {t('updateHint')}
        </Txt>
        <PrimaryButton
          label={t('updateNow')}
          icon="download-outline"
          onPress={() => openStore(config.update_url)}
          style={{ marginTop: 28, alignSelf: 'stretch', backgroundColor: '#15122B' }}
        />
      </View>
    </FullScreen>
  );
}

export function MaintenanceGate() {
  const { t, config, reload } = useApp();
  return (
    <FullScreen>
      <View style={styles.center}>
        <Animated.View entering={FadeInDown.springify()} style={styles.iconBubble}>
          <Ionicons name="construct" size={44} color="#fff" />
        </Animated.View>
        <Txt variant="title" color="#fff" style={{ textAlign: 'center', marginTop: 20 }}>
          {t('maintenance')}
        </Txt>
        {config.maintenance_message ? (
          <Txt color="rgba(255,255,255,0.85)" style={{ textAlign: 'center', marginTop: 8, lineHeight: 22 }}>
            {config.maintenance_message}
          </Txt>
        ) : null}
        <PrimaryButton
          label={t('retry')}
          icon="refresh"
          onPress={() => void reload()}
          style={{ marginTop: 28, alignSelf: 'stretch', backgroundColor: '#15122B' }}
        />
      </View>
    </FullScreen>
  );
}

export function SoftUpdateBanner() {
  const { t, config, theme } = useApp();
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <Animated.View entering={FadeInUp} style={[styles.soft, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Ionicons name="sparkles" size={18} color={theme.primary} />
      <Txt variant="label" style={{ flex: 1 }}>
        {t('updateAvailable')}
      </Txt>
      <Pressable onPress={() => openStore(config.update_url)} hitSlop={8}>
        <Txt variant="label" color={theme.primary}>
          {t('updateNow')}
        </Txt>
      </Pressable>
      <Pressable onPress={() => setHidden(true)} hitSlop={8}>
        <Ionicons name="close" size={18} color={theme.textFaint} />
      </Pressable>
    </Animated.View>
  );
}

export function Onboarding() {
  const { t, settings, updateSettings } = useApp();
  const [step, setStep] = useState(0);
  const points = [
    { icon: 'map' as const, text: t('onboard1') },
    { icon: 'time' as const, text: t('onboard2') },
    { icon: 'cellular' as const, text: t('onboard3') },
  ];
  useEffect(() => {
    const id = setTimeout(() => setStep(1), 300);
    return () => clearTimeout(id);
  }, []);

  return (
    <FullScreen>
      <View style={{ flex: 1, paddingHorizontal: 24, justifyContent: 'space-between' }}>
        <View style={{ marginTop: 40 }}>
          <Animated.View entering={FadeInDown.delay(100).springify()}>
            <Txt variant="caption" color="rgba(255,255,255,0.8)" style={{ letterSpacing: 2, fontWeight: '800' }}>
              {t('welcome').toUpperCase()}
            </Txt>
            <Txt style={{ fontSize: 42, fontWeight: '900', letterSpacing: -1, marginTop: 6 }} color="#fff">
              WB BusTime
            </Txt>
            <Txt variant="heading" color={palette.lime} style={{ marginTop: 4 }}>
              {t('tagline')}
            </Txt>
          </Animated.View>
          <HeroBus height={120} />
          {step > 0 &&
            points.map((p, i) => (
              <Animated.View key={p.text} entering={FadeInDown.delay(200 + i * 140).springify()} style={styles.point}>
                <View style={styles.pointIcon}>
                  <Ionicons name={p.icon} size={18} color="#fff" />
                </View>
                <Txt variant="heading" color="#fff" style={{ flex: 1 }}>
                  {p.text}
                </Txt>
              </Animated.View>
            ))}
        </View>

        <Animated.View entering={FadeIn.delay(700)}>
          <Txt variant="label" color="rgba(255,255,255,0.85)" style={{ marginBottom: 10 }}>
            {t('chooseLanguage')}
          </Txt>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(['bn', 'en'] as const).map((l) => {
              const active = settings.lang === l;
              return (
                <Pressable
                  key={l}
                  onPress={() => updateSettings({ lang: l })}
                  style={[styles.lang, active && { backgroundColor: '#fff' }]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}>
                  <Txt variant="heading" color={active ? palette.violetDeep : '#fff'}>
                    {l === 'bn' ? 'বাংলা' : 'English'}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
          <PrimaryButton
            label={t('getStarted')}
            icon="arrow-forward"
            onPress={() => updateSettings({ onboarded: true })}
            style={{ marginTop: 16, backgroundColor: '#15122B' }}
          />
        </Animated.View>
      </View>
    </FullScreen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  iconBubble: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  soft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  pointIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lang: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.6)',
  },
});
