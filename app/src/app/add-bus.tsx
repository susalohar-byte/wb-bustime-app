import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BusMascot } from '@/components/brand';
import { BrandHeader } from '@/components/screen-header';
import { Chip, haptic, PressableScale, PrimaryButton, Txt } from '@/components/ui';
import { sendFeedback } from '@/lib/api';
import { BUS_TYPE_LABEL, WEEKDAYS } from '@/lib/i18n';
import { formatNewBus, to24h } from '@/lib/new-bus';
import { filterStops } from '@/lib/search';
import { palette, radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

interface Row {
  key: number;
  name: string;
  time: string;
  pm: boolean;
}

const TYPES = ['ordinary', 'express', 'superfast', 'ac', 'mini', 'night'] as const;
let nextKey = 1;
const row = (name = ''): Row => ({ key: nextKey++, name, time: '', pm: false });

/** Anyone can suggest a bus: its name, the stops it passes and the time at each. The admin approves it. */
export default function AddBusScreen() {
  const params = useLocalSearchParams<{ from?: string; to?: string }>();
  const { theme, t, stops, stopMap, settings } = useApp();
  const insets = useSafeAreaInsets();
  const bn = settings.lang === 'bn';

  const [busName, setBusName] = useState('');
  const [busType, setBusType] = useState<(typeof TYPES)[number]>('ordinary');
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [by, setBy] = useState<'owner' | 'passenger'>('passenger');
  const [rows, setRows] = useState<Row[]>(() => [row(stopMap.get(params.from ?? '')?.name ?? ''), row(stopMap.get(params.to ?? '')?.name ?? '')]);
  const [focus, setFocus] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [contact, setContact] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const setRow = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const focused = rows.find((r) => r.key === focus);
  const suggestions = useMemo(
    () => (focused && focused.name.trim().length >= 2 ? filterStops(stops, focused.name, 5).filter((s) => s.name.toLowerCase() !== focused.name.trim().toLowerCase()) : []),
    [focused, stops],
  );

  const submit = async () => {
    setErr(null);
    if (busName.trim().length < 2) return setErr(t('addBusErrName'));
    const used = rows.filter((r) => r.name.trim());
    if (used.length < 2) return setErr(t('addBusErrStops'));
    if (days.length === 0) return setErr(t('addBusErrDays'));
    const times = used.map((r) => to24h(r.time, r.pm));
    const bad = times.findIndex((x) => x === null);
    if (bad >= 0) return setErr(`${t('addBusErrTime')} (${used[bad]!.name})`);
    if (!times[0]) return setErr(t('addBusErrFirst'));
    setSending(true);
    try {
      await sendFeedback({
        kind: 'missing_bus',
        trip_id: null,
        stop_id: null,
        message: formatNewBus({ busName, busType, days, by, note, stops: used.map((r, i) => ({ name: r.name, time: times[i] ?? '' })) }),
        contact,
      });
      haptic('success');
      setDone(true);
    } catch {
      setErr(t('errorHint'));
    } finally {
      setSending(false);
    }
  };

  const input = [styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }];
  const label = (text: string, step?: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
      {step ? (
        <View style={styles.step}>
          <Txt variant="caption" color={palette.navy} style={{ fontWeight: '900' }}>
            {step}
          </Txt>
        </View>
      ) : null}
      <Txt variant="label">{text}</Txt>
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {done ? (
        <>
          <BrandHeader title={t('addBusTitle')} />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <Animated.View entering={ZoomIn.springify()}>
              <BusMascot mood="happy" size={104} />
            </Animated.View>
            <Animated.View entering={FadeInUp.delay(180).springify()} style={{ alignItems: 'center' }}>
              <Txt variant="title" style={{ marginTop: 22, textAlign: 'center' }}>
                {t('addBusThanks')}
              </Txt>
              <Txt variant="label" dim style={{ marginTop: 8, textAlign: 'center', lineHeight: 22 }}>
                {t('addBusThanksHint')}
              </Txt>
              <View style={{ marginTop: 22, gap: 10, alignSelf: 'stretch' }}>
                <PrimaryButton
                  gradient
                  icon="add"
                  label={t('addBusAnother')}
                  onPress={() => {
                    setBusName('');
                    setRows((rs) => rs.map((r) => ({ ...r, time: '' })));
                    setNote('');
                    setDone(false);
                  }}
                />
                <PrimaryButton label={t('close')} onPress={() => router.back()} style={{ backgroundColor: theme.cardAlt }} textColor={theme.text} />
              </View>
            </Animated.View>
          </View>
        </>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 28 }} keyboardShouldPersistTaps="handled">
          <BrandHeader title={t('addBusTitle')} subtitle={t('addBusSub')} />
          <View style={{ padding: 16, gap: 10 }}>
            {label(t('addBusName'), '1')}
            <TextInput value={busName} onChangeText={setBusName} placeholder={t('addBusNameHint')} placeholderTextColor={theme.textFaint} maxLength={60} style={input} />
            <View style={styles.wrap}>
              {TYPES.map((x) => (
                <Chip key={x} label={BUS_TYPE_LABEL[settings.lang][x] ?? x} active={busType === x} onPress={() => setBusType(x)} />
              ))}
            </View>

            {label(t('addBusStops'), '2')}
            <Txt variant="caption" dim style={{ lineHeight: 19 }}>
              {t('addBusStopsHint')}
            </Txt>
            {rows.map((r, i) => (
              <Animated.View key={r.key} entering={FadeInDown.duration(180)} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={[styles.dot, i === 0 ? { backgroundColor: theme.primary } : i === rows.length - 1 ? { backgroundColor: theme.accent, borderColor: theme.accent } : null, { borderColor: i === rows.length - 1 ? theme.accent : theme.primary }]} />
                  <TextInput
                    value={r.name}
                    onChangeText={(v) => setRow(r.key, { name: v })}
                    onFocus={() => setFocus(r.key)}
                    placeholder={i === 0 ? t('addBusFrom') : i === rows.length - 1 ? t('addBusTo') : t('addBusMid')}
                    placeholderTextColor={theme.textFaint}
                    maxLength={50}
                    style={[input, { flex: 1, minWidth: 0 }]}
                  />
                  <TextInput
                    value={r.time}
                    onChangeText={(v) => setRow(r.key, { time: v.replace(/[^\d:.]/g, '').slice(0, 5) })}
                    onFocus={() => setFocus(null)}
                    placeholder="6:30"
                    placeholderTextColor={theme.textFaint}
                    keyboardType="numbers-and-punctuation"
                    style={[input, styles.time]}
                  />
                  <Pressable
                    onPress={() => setRow(r.key, { pm: !r.pm })}
                    accessibilityRole="button"
                    accessibilityLabel={r.pm ? 'PM' : 'AM'}
                    style={[styles.ampm, { backgroundColor: r.pm ? palette.navy : palette.lime }]}>
                    <Txt variant="caption" color={r.pm ? '#fff' : palette.navy} style={{ fontWeight: '900' }}>
                      {r.pm ? 'PM' : 'AM'}
                    </Txt>
                  </Pressable>
                  {rows.length > 2 ? (
                    <Pressable onPress={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} hitSlop={8} accessibilityLabel="Remove">
                      <Ionicons name="close-circle" size={22} color={theme.textFaint} />
                    </Pressable>
                  ) : null}
                </View>
                {focus === r.key && suggestions.length > 0 ? (
                  <View style={[styles.wrap, { marginLeft: 22 }]}>
                    {suggestions.map((s) => (
                      <Chip key={s.id} label={bn && s.name_bn ? `${s.name_bn} (${s.name})` : s.name} onPress={() => setRow(r.key, { name: s.name })} />
                    ))}
                  </View>
                ) : null}
              </Animated.View>
            ))}
            <PressableScale
              onPress={() => setRows((rs) => [...rs.slice(0, -1), row(), rs[rs.length - 1]!])}
              accessibilityRole="button"
              style={[styles.addStop, { borderColor: theme.primary }]}>
              <Ionicons name="add-circle" size={18} color={theme.primary} />
              <Txt variant="label" color={theme.primary}>
                {t('addBusMore')}
              </Txt>
            </PressableScale>

            {label(t('addBusDays'), '3')}
            <View style={styles.wrap}>
              <Chip label={t('allDays')} icon="checkmark-done" active={days.length === 7} onPress={() => setDays([0, 1, 2, 3, 4, 5, 6])} />
              {WEEKDAYS[settings.lang].map((d, i) => (
                <Chip
                  key={i}
                  label={d}
                  active={days.length < 7 && days.includes(i)}
                  onPress={() =>
                    setDays((cur) => {
                      const base = cur.length === 7 ? [] : cur;
                      return base.includes(i) ? base.filter((x) => x !== i) : [...base, i].sort();
                    })
                  }
                />
              ))}
            </View>

            {label(t('addBusWho'))}
            <View style={styles.wrap}>
              <Chip label={t('addBusPassenger')} icon="person" active={by === 'passenger'} onPress={() => setBy('passenger')} />
              <Chip label={t('addBusOwner')} icon="bus" active={by === 'owner'} onPress={() => setBy('owner')} />
            </View>
            <TextInput value={contact} onChangeText={setContact} placeholder={t('contactOptional')} placeholderTextColor={theme.textFaint} maxLength={150} style={input} />
            <TextInput value={note} onChangeText={setNote} placeholder={t('addBusNote')} placeholderTextColor={theme.textFaint} maxLength={300} style={input} />

            {err ? (
              <Txt variant="label" color={theme.danger}>
                {err}
              </Txt>
            ) : null}
            <PrimaryButton gradient label={t('addBusSend')} icon="send" onPress={submit} loading={sending} />
            <Txt variant="caption" faint style={{ textAlign: 'center', lineHeight: 19 }}>
              {t('addBusReview')}
            </Txt>
          </View>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  time: { width: 66, textAlign: 'center', paddingHorizontal: 4 },
  ampm: { width: 42, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, backgroundColor: '#fff' },
  step: { width: 24, height: 24, borderRadius: 12, backgroundColor: palette.lime, alignItems: 'center', justifyContent: 'center' },
  addStop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 46, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed' },
});
