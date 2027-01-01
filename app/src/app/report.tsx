import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInUp, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BusMascot } from '@/components/brand';
import { BrandHeader } from '@/components/screen-header';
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
      <BrandHeader title={t('reportTitle')} subtitle={params.context} />
      {done ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <Animated.View entering={ZoomIn.duration(220)}>
            <BusMascot mood="happy" size={104} />
          </Animated.View>
          <Animated.View entering={FadeInUp.delay(180).duration(220)}>
            <Txt variant="title" style={{ marginTop: 24, textAlign: 'center' }}>
              {t('thanks')}
            </Txt>
          </Animated.View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 20, paddingBottom: insets.bottom + 24, gap: 16 }} keyboardShouldPersistTaps="handled">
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
          <PrimaryButton gradient label={t('submit')} icon="send" onPress={submit} loading={sending} disabled={message.trim().length < 3} />
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: 16, fontSize: 16, lineHeight: 24 },
});
