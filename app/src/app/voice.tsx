import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { haptic, PrimaryButton, Txt } from '@/components/ui';
import stopNamesBn from '@/data/stop-names-bn.json';
import { radius } from '@/lib/theme';
import { askMic, voice, VOICE_MODEL_MB } from '@/lib/voice';
import { buildVoiceIndex, parseJourney } from '@/lib/voice-parse';
import { useApp } from '@/state/app-state';

const BN_NAMES = stopNamesBn as Record<string, string>;
type Phase = 'checking' | 'needModel' | 'downloading' | 'ready' | 'listening' | 'done' | 'typing';

/**
 * Say where you are going ("মেদিনীপুর থেকে পুরুলিয়া") and the buses come up.
 * The speech is recognised on the phone itself; the two places light up as they are heard.
 */
export default function VoiceSearch() {
  const insets = useSafeAreaInsets();
  const { theme, t, n, stops, stopNameById, setFromId, setToId, addRecent } = useApp();
  const [phase, setPhase] = useState<Phase>(voice ? 'checking' : 'typing');
  const [text, setText] = useState('');
  const [typed, setTyped] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const level = useSharedValue(0);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 1 + level.get() * 0.55 }], opacity: 0.18 + level.get() * 0.3 }));

  const index = useMemo(() => buildVoiceIndex(stops, BN_NAMES), [stops]);
  // the places the recogniser should expect to hear: the well-known ones first
  const names = useMemo(
    () =>
      [...stops]
        .sort((a, b) => Number(b.is_popular) - Number(a.is_popular))
        .slice(0, 400)
        .map((s) => s.name_bn || BN_NAMES[s.name])
        .filter(Boolean)
        .join(', '),
    [stops],
  );
  const found = useMemo(() => parseJourney(text, index), [text, index]);
  const gone = useRef(false);

  const finish = useCallback(
    (said: string) => {
      const r = parseJourney(said, index);
      if (r.fromId) setFromId(r.fromId);
      if (r.toId) setToId(r.toId);
      if (r.fromId && r.toId && r.fromId !== r.toId && !gone.current) {
        gone.current = true;
        haptic('success');
        addRecent({ from: r.fromId, to: r.toId });
        const params = { from: r.fromId, to: r.toId };
        // a short beat so the two names are seen lit before the list replaces this screen
        setTimeout(() => router.replace({ pathname: '/search', params }), 650);
      } else if (r.fromId || r.toId) haptic('light');
      setPhase('done');
    },
    [index, setFromId, setToId, addRecent],
  );

  const listen = useCallback(async () => {
    if (!voice) return;
    setError('');
    setText('');
    gone.current = false;
    if (!(await askMic())) {
      setError(t('voiceNoMic'));
      return setPhase('ready');
    }
    try {
      setPhase('listening');
      await voice.start(names);
      haptic('medium');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase((await voice.isModelReady().catch(() => false)) ? 'ready' : 'needModel');
    }
  }, [names, t]);

  // wire the recogniser's events; start listening at once when the model is already on the phone
  const listenRef = useRef(listen);
  const finishRef = useRef(finish);
  useEffect(() => {
    listenRef.current = listen;
    finishRef.current = finish;
  }, [listen, finish]);
  useEffect(() => {
    if (!voice) return;
    const subs = [
      voice.addListener<{ text: string }>('onText', (e) => setText(e.text)),
      voice.addListener<{ level: number }>('onLevel', (e) => level.set(withTiming(e.level, { duration: 110, easing: Easing.out(Easing.quad) }))),
      voice.addListener<{ text: string }>('onEnd', (e) => {
        level.set(withTiming(0, { duration: 200 }));
        setText(e.text);
        finishRef.current(e.text);
      }),
      voice.addListener<{ message: string }>('onError', (e) => {
        level.set(withTiming(0, { duration: 200 }));
        setError(e.message);
        setPhase('ready');
      }),
      voice.addListener<{ received: number; total: number }>('onDownload', (e) => setProgress(e.total > 0 ? e.received / e.total : 0)),
    ];
    let alive = true;
    voice
      .isModelReady()
      .then((ok) => {
        if (!alive) return;
        if (ok) void listenRef.current();
        else setPhase('needModel');
      })
      .catch(() => alive && setPhase('typing'));
    return () => {
      alive = false;
      subs.forEach((s) => s.remove());
      void voice?.release().catch(() => {});
    };
  }, [level]);

  const download = async () => {
    if (!voice) return;
    setError('');
    setProgress(0);
    setPhase('downloading');
    try {
      await voice.downloadModel();
      await listen();
    } catch {
      setError(t('voiceDownloadFailed'));
      setPhase('needModel');
    }
  };

  const listening = phase === 'listening';
  const both = !!found.fromId && !!found.toId;
  const status =
    phase === 'listening'
      ? text
        ? ''
        : t('voiceSpeak')
      : phase === 'done'
        ? both
          ? t('voiceFound')
          : found.fromId || found.toId
            ? t('voiceHalf')
            : text
              ? t('voiceNoPlace')
              : t('voiceNothing')
        : '';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenHeader title={t('voiceSearch')} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24, flexGrow: 1 }}>
        {/* the journey, filling in as it is heard */}
        <View style={[styles.journey, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.rail}>
            <View style={[styles.dot, { borderColor: theme.primary, backgroundColor: found.fromId ? theme.primary : theme.card }]} />
            <View style={{ width: 2, flex: 1, backgroundColor: both ? theme.primary : theme.border }} />
            <View style={[styles.dot, { borderColor: theme.accent, backgroundColor: found.toId ? theme.accent : theme.card }]} />
          </View>
          <View style={{ flex: 1, gap: 16 }}>
            <Slot label={t('from')} value={found.fromId ? stopNameById(found.fromId) : ''} />
            <Slot label={t('to')} value={found.toId ? stopNameById(found.toId) : ''} />
          </View>
        </View>

        {phase === 'needModel' || phase === 'downloading' ? (
          <View style={{ marginTop: 24, gap: 12 }}>
            <Txt variant="heading">{t('voiceSetupTitle')}</Txt>
            <Txt dim>{t('voiceSetupBody').replace('{mb}', n(VOICE_MODEL_MB))}</Txt>
            {phase === 'downloading' ? (
              <View style={{ gap: 8 }}>
                <View style={[styles.track, { backgroundColor: theme.cardAlt }]}>
                  <View style={[styles.fill, { backgroundColor: theme.primary, width: `${Math.round(progress * 100)}%` }]} />
                </View>
                <Txt variant="caption" dim>
                  {t('voiceDownloading').replace('{pct}', n(Math.round(progress * 100)))}
                </Txt>
              </View>
            ) : (
              <PrimaryButton label={t('voiceDownload').replace('{mb}', n(VOICE_MODEL_MB))} icon="download-outline" onPress={() => void download()} />
            )}
          </View>
        ) : null}

        {phase === 'listening' || phase === 'ready' || phase === 'done' || phase === 'checking' ? (
          <View style={{ alignItems: 'center', marginTop: 32 }}>
            <View style={styles.micWrap}>
              <Animated.View style={[styles.ring, { backgroundColor: theme.primary }, ring]} />
              <Pressable
                onPress={() => (listening ? void voice?.stop() : void listen())}
                accessibilityRole="button"
                accessibilityLabel={listening ? t('voiceStop') : t('voiceAgain')}
                style={[styles.mic, { backgroundColor: listening ? theme.primary : theme.tint }]}>
                <Ionicons name={listening ? 'stop' : 'mic'} size={34} color={listening ? '#fff' : theme.primary} />
              </Pressable>
            </View>
            {text ? (
              <Txt variant="heading" style={{ textAlign: 'center', marginTop: 20 }}>
                {text}
              </Txt>
            ) : null}
            {status ? (
              <Txt dim style={{ textAlign: 'center', marginTop: 8 }}>
                {status}
              </Txt>
            ) : null}
            {phase === 'done' && !both ? (
              <View style={{ alignSelf: 'stretch', marginTop: 16, gap: 8 }}>
                <PrimaryButton label={t('voiceAgain')} icon="mic" onPress={() => void listen()} />
                {found.fromId || found.toId ? (
                  <Pressable onPress={() => router.back()} accessibilityRole="button" style={styles.link}>
                    <Txt variant="label" color={theme.primary}>
                      {t('voicePickRest')}
                    </Txt>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {error ? (
          <Txt variant="caption" color={theme.danger} style={{ textAlign: 'center', marginTop: 12 }}>
            {error}
          </Txt>
        ) : null}

        <View style={{ flex: 1, minHeight: 24 }} />

        {/* how to say it, and a way to type the same sentence */}
        <Txt variant="caption" dim>
          {t('voiceExamples')}
        </Txt>
        <Txt style={{ marginTop: 4 }}>“মেদিনীপুর থেকে পুরুলিয়া”</Txt>
        <Txt>“বাঁকুড়া টু খাতড়া”</Txt>
        <View style={[styles.typeRow, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <TextInput
            value={typed}
            onChangeText={(v) => {
              setTyped(v);
              setText(v);
            }}
            onSubmitEditing={() => finish(typed)}
            placeholder={t('voiceType')}
            placeholderTextColor={theme.textFaint}
            returnKeyType="search"
            style={[{ flex: 1, color: theme.text, fontSize: 16, paddingVertical: 12 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
          />
          <Pressable onPress={() => finish(typed)} accessibilityRole="button" accessibilityLabel={t('findBuses')} hitSlop={8}>
            <Ionicons name="arrow-forward-circle" size={28} color={typed.trim() ? theme.primary : theme.textFaint} />
          </Pressable>
        </View>
        <Txt variant="caption" faint style={{ marginTop: 12 }}>
          {voice ? t('voicePrivate') : t('voiceAppOnly')}
        </Txt>
      </ScrollView>
    </View>
  );
}

function Slot({ label, value }: { label: string; value: string }) {
  const { theme } = useApp();
  return (
    <View>
      <Txt variant="caption" dim>
        {label}
      </Txt>
      <Txt variant="heading" color={value ? theme.text : theme.textFaint} numberOfLines={1}>
        {value || '—'}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  journey: { flexDirection: 'row', gap: 16, padding: 16, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  rail: { alignItems: 'center', paddingVertical: 8 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3 },
  micWrap: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 104, height: 104, borderRadius: 52 },
  mic: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  link: { alignItems: 'center', paddingVertical: 12 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
});
