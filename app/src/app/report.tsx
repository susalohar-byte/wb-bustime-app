import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInUp, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import { ScreenHeader } from '@/components/screen-header';
import { Chip, haptic, PrimaryButton, Txt } from '@/components/ui';
import { sendFeedback } from '@/lib/api';
import { radius } from '@/lib/theme';
import type { FeedbackInput } from '@/lib/types';
import { useApp } from '@/state/app-state';

type Kind = FeedbackInput['kind'];

export default function ReportScreen() {
  const params = useLocalSearchParams<{ kind?: string; tripId?: string; stopId?: string; context?: string }>();
  const { theme, t } = useApp();
  const insets = useSafeAreaInsets();
  const initialKind: Kind = (['timing', 'missing_bus', 'suggestion', 'other'] as const).includes(params.kind as Kind)
    ? (params.kind as Kind)
    : 'timing';
  const [kind, setKind] = useState<Kind>(initialKind);
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    if (message.trim().length < 3) return;
    setSending(true);
    setErr(null);
    try {
      const ctx = params.context ? `[${params.context}] ` : '';
      await sendFeedback({
        kind,
        trip_id: params.tripId || null,
        stop_id: params.stopId || null,
        message: ctx + message,
        contact,
      });
      haptic('success');
      setDone(true);
      setTimeout(() => router.back(), 1600);
    } catch {
      setErr(t('errorHint'));
    } finally {
      setSending(false);
    }
  };

  const kinds: { k: Kind; label: string }[] = [
    { k: 'timing', label: t('reportKindTiming') },
    { k: 'missing_bus', label: t('reportKindMissing') },
    { k: 'suggestion', label: t('reportKindSuggestion') },
    { k: 'other', label: t('reportKindOther') },
  ];

  const inputStyle = [styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader title={t('reportTitle')} subtitle={params.context} />
      {done ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <View style={{ alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View entering={ZoomIn.delay(80).duration(500)} style={[styles.okHalo, { backgroundColor: theme.success + '22' }]} />
            <Animated.View entering={ZoomIn.springify()} style={[styles.okBubble, { backgroundColor: theme.success }]}>
              <Ionicons name="checkmark" size={56} color="#fff" />
            </Animated.View>
          </View>
          <Animated.View entering={FadeInUp.delay(180).springify()}>
            <Txt variant="title" style={{ marginTop: 22, textAlign: 'center', lineHeight: 32 }}>
              {t('thanks')}
            </Txt>
          </Animated.View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {kinds.map((x) => (
              <Chip key={x.k} label={x.label} active={kind === x.k} onPress={() => setKind(x.k)} />
            ))}
          </View>
          <TextInput
            value={message}
            onChangeText={setMessage}
            placeholder={t('reportPlaceholder')}
            placeholderTextColor={theme.textFaint}
            multiline
            maxLength={1500}
            style={[inputStyle, { minHeight: 140, textAlignVertical: 'top' }]}
          />
          <TextInput
            value={contact}
            onChangeText={setContact}
            placeholder={t('contactOptional')}
            placeholderTextColor={theme.textFaint}
            maxLength={150}
            style={inputStyle}
          />
          {err ? (
            <Txt variant="label" color={theme.danger}>
              {err}
            </Txt>
          ) : null}
          <PrimaryButton label={t('submit')} icon="send" onPress={submit} loading={sending} disabled={message.trim().length < 3} />
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: 14, fontSize: 16 },
  okHalo: { position: 'absolute', width: 170, height: 170, borderRadius: 85 },
  okBubble: { width: 110, height: 110, borderRadius: 55, alignItems: 'center', justifyContent: 'center' },
});
