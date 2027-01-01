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
import { formatNewBus } from '@/lib/new-bus';
import { filterStops } from '@/lib/search';
import { palette, radius } from '@/lib/theme';
import { useApp } from '@/state/app-state';

/** A place: a stop from our list (id set) or a name the user typed. */
interface Place {
  id: string | null;
  name: string;
}
/** A clock time picked with buttons: hour 1–12 (null = not chosen), minute, AM/PM. */
interface Clock {
  h: number | null;
  m: number;
  pm: boolean;
}
interface Mid {
  key: string;
  place: Place;
  clock: Clock;
}

const TYPES = ['ordinary', 'express', 'superfast', 'ac', 'mini', 'night'] as const;
const NO_TIME: Clock = { h: null, m: 0, pm: false };
const HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const hhmm = (c: Clock) => (c.h === null ? '' : `${String((c.h % 12) + (c.pm ? 12 : 0)).padStart(2, '0')}:${String(c.m).padStart(2, '0')}`);

/**
 * Anyone can suggest a bus in four small steps, with no typing needed for the essentials:
 * from / to (picked from a list) -> leaving time (buttons) -> bus name + days -> check and send.
 * The stops on the way are filled in from our routes; the admin reviews every bus before it shows.
 */
export default function AddBusScreen() {
  const params = useLocalSearchParams<{ from?: string; to?: string }>();
  const { theme, t, n, stops, stopMap, routes, stopName, routeLabel, busLabel, settings, districtName } = useApp();
  const insets = useSafeAreaInsets();
  const lang = settings.lang;

  const initial = (id?: string): Place | null => {
    const s = id ? stopMap.get(id) : undefined;
    return s ? { id: s.id, name: s.name } : null;
  };
  const [step, setStep] = useState(0);
  const [from, setFrom] = useState<Place | null>(() => initial(params.from));
  const [to, setTo] = useState<Place | null>(() => initial(params.to));
  const [picking, setPicking] = useState<'from' | 'to' | 'mid' | null>(null);
  // opened by link before the stop list has loaded: fill the two places once it arrives
  const [prefilled, setPrefilled] = useState(false);
  if (!prefilled && stopMap.size > 0) {
    setPrefilled(true);
    if (!from && params.from) setFrom(initial(params.from));
    if (!to && params.to) setTo(initial(params.to));
  }
  const [query, setQuery] = useState('');
  const [dep, setDep] = useState<Clock>(NO_TIME);
  const [arr, setArr] = useState<Clock>(NO_TIME);
  const [knowArr, setKnowArr] = useState(false);
  const [busName, setBusName] = useState('');
  const [busType, setBusType] = useState<(typeof TYPES)[number]>('ordinary');
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [by, setBy] = useState<'owner' | 'passenger'>('passenger');
  const [routeId, setRouteId] = useState<string | null>(null);
  const [mids, setMids] = useState<Mid[] | null>(null);
  const [timing, setTiming] = useState<string | null>(null);
  const [contact, setContact] = useState('');
  const [busNumber, setBusNumber] = useState('');
  const [busPhone, setBusPhone] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const label = (p: Place | null) => (!p ? '' : p.id ? stopName(stopMap.get(p.id)) || p.name : p.name);

  // routes of ours that run from the chosen start to the chosen end (in either direction)
  const ways = useMemo(() => {
    if (!from?.id || !to?.id) return [];
    const out: { id: string; name: string; mid: string[] }[] = [];
    for (const r of routes) {
      const x = r.stop_ids.indexOf(from.id);
      const y = r.stop_ids.indexOf(to.id);
      if (x < 0 || y < 0 || x === y) continue;
      const mid = x < y ? r.stop_ids.slice(x + 1, y) : r.stop_ids.slice(y + 1, x).reverse();
      if (mid.length > 30) continue;
      if (!out.some((o) => o.mid.join() === mid.join())) out.push({ id: r.id, name: routeLabel(r), mid });
    }
    return out.sort((a, b) => b.mid.length - a.mid.length).slice(0, 4);
  }, [from, to, routes, routeLabel]);
  const way = ways.find((w) => w.id === routeId) ?? ways[0] ?? null;
  // the stops on the way: what the user edited, else the chosen route's stops
  const midList: Mid[] = mids ?? (way ? way.mid.map((id) => ({ key: id, place: { id, name: stopMap.get(id)?.name ?? '' }, clock: NO_TIME })) : []);
  const editMids = (fn: (list: Mid[]) => Mid[]) => setMids(fn(midList));

  const results = useMemo(() => (picking ? filterStops(stops, query, 30) : []), [picking, stops, query]);
  const choose = (p: Place) => {
    if (picking === 'from') setFrom(p);
    else if (picking === 'to') setTo(p);
    else if (picking === 'mid') editMids((l) => [...l, { key: `${p.id ?? p.name}-${l.length}`, place: p, clock: NO_TIME }]);
    if (picking !== 'mid') {
      setMids(null);
      setRouteId(null);
    }
    setPicking(null);
    setQuery('');
    setErr(null);
  };

  const next = () => {
    setErr(null);
    if (step === 0 && (!from || !to)) return setErr(t('abErrPlaces'));
    if (step === 1 && dep.h === null) return setErr(t('abErrTime'));
    if (step === 2 && days.length === 0) return setErr(t('addBusErrDays'));
    haptic('light');
    setStep((s) => s + 1);
  };

  const submit = async () => {
    if (!from || !to) return;
    setErr(null);
    setSending(true);
    try {
      await sendFeedback({
        kind: 'missing_bus',
        trip_id: null,
        stop_id: from.id,
        message: formatNewBus({
          busName,
          busNumber,
          busPhone,
          busType,
          days,
          by,
          note: '',
          stops: [
            { name: from.name, time: hhmm(dep) },
            ...midList.map((m) => ({ name: m.place.name, time: hhmm(m.clock) })),
            { name: to.name, time: knowArr ? hhmm(arr) : '' },
          ],
        }),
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

  const clockText = (c: Clock) => (c.h === null ? '— : —' : `${c.pm ? t('abEvening').split(' ')[0] : t('abMorning').split(' ')[0]} ${n(`${c.h}:${String(c.m).padStart(2, '0')}`)}`);
  const input = [styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }];

  /** Hour / minute / AM-PM chosen with big buttons — nothing to type. */
  const timePad = (c: Clock, set: (c: Clock) => void) => (
    <View style={[styles.pad, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Txt variant="display" style={{ textAlign: 'center', fontSize: 30, lineHeight: 42 }} color={c.h === null ? theme.textFaint : theme.text}>
        {clockText(c)}
      </Txt>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[false, true].map((pm) => (
          <Pressable
            key={String(pm)}
            onPress={() => set({ ...c, pm })}
            accessibilityRole="button"
            style={[styles.period, { backgroundColor: c.pm === pm ? palette.navy : theme.cardAlt }]}>
            <Ionicons name={pm ? 'moon' : 'sunny'} size={16} color={c.pm === pm ? palette.lime : theme.textDim} />
            <Txt variant="label" color={c.pm === pm ? '#fff' : theme.text}>
              {pm ? t('abEvening') : t('abMorning')}
            </Txt>
          </Pressable>
        ))}
      </View>
      <Txt variant="caption" dim>
        {t('abHour')}
      </Txt>
      <View style={styles.grid}>
        {HOURS.map((h) => (
          <Pressable key={h} onPress={() => set({ ...c, h })} accessibilityRole="button" style={[styles.key, { backgroundColor: c.h === h ? theme.primary : theme.cardAlt }]}>
            <Txt variant="heading" color={c.h === h ? '#fff' : theme.text}>
              {n(h)}
            </Txt>
          </Pressable>
        ))}
      </View>
      <Txt variant="caption" dim>
        {t('abMinute')}
      </Txt>
      <View style={styles.grid}>
        {MINUTES.map((m) => (
          <Pressable key={m} onPress={() => set({ ...c, m })} accessibilityRole="button" style={[styles.key, { backgroundColor: c.m === m ? theme.accent : theme.cardAlt }]}>
            <Txt variant="label" color={c.m === m ? '#fff' : theme.text}>
              {n(String(m).padStart(2, '0'))}
            </Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );

  const placeField = (which: 'from' | 'to', p: Place | null, title: string, color: string) => (
    <PressableScale
      scaleTo={0.98}
      onPress={() => {
        setPicking(which);
        setQuery('');
      }}
      accessibilityRole="button"
      style={[styles.place, { backgroundColor: theme.card, borderColor: p ? color : theme.border }]}>
      <View style={[styles.bigDot, { backgroundColor: color }]} />
      <View style={{ flex: 1 }}>
        <Txt variant="caption" dim>
          {title}
        </Txt>
        <Txt variant="heading" color={p ? theme.text : theme.textFaint} numberOfLines={1} style={{ fontSize: 19 }}>
          {p ? label(p) : t('abPick')}
        </Txt>
      </View>
      <Ionicons name="chevron-down" size={20} color={theme.textDim} />
    </PressableScale>
  );

  const titles = [t('abStep1'), t('abStep2'), t('abStep3'), t('abStep4')];

  if (done)
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <BrandHeader title={t('addBusTitle')} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <Animated.View entering={ZoomIn.duration(220)}>
            <BusMascot mood="happy" size={104} />
          </Animated.View>
          <Animated.View entering={FadeInUp.delay(180).duration(220)} style={{ alignItems: 'center', alignSelf: 'stretch' }}>
            <Txt variant="title" style={{ marginTop: 24, textAlign: 'center' }}>
              {t('addBusThanks')}
            </Txt>
            <Txt variant="label" dim style={{ marginTop: 8, textAlign: 'center', lineHeight: 22 }}>
              {t('addBusThanksHint')}
            </Txt>
            <View style={{ marginTop: 24, gap: 10, alignSelf: 'stretch' }}>
              <PrimaryButton
                gradient
                icon="add"
                label={t('addBusAnother')}
                onPress={() => {
                  // the next bus on the same road: keep the places, ask for the new time
                  setBusName('');
                  setBusNumber('');
                  setBusPhone('');
                  setDep(NO_TIME);
                  setArr(NO_TIME);
                  setMids(null);
                  setStep(1);
                  setDone(false);
                }}
              />
              <PrimaryButton label={t('close')} onPress={() => router.back()} style={{ backgroundColor: theme.cardAlt }} textColor={theme.text} />
            </View>
          </Animated.View>
        </View>
      </View>
    );

  // full-screen place picker: big rows, Bengali + English, or use what was typed
  if (picking)
    return (
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <BrandHeader title={picking === 'from' ? t('abFromQ') : picking === 'to' ? t('abToQ') : t('abMidTitle')} />
        <View style={{ padding: 16, paddingBottom: 8 }}>
          <TextInput value={query} onChangeText={setQuery} placeholder={t('abSearchPlace')} placeholderTextColor={theme.textFaint} autoFocus maxLength={50} style={[input, { fontSize: 18 }]} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24, gap: 8 }}>
          {query.trim().length >= 2 && !results.some((s) => s.name.toLowerCase() === query.trim().toLowerCase()) ? (
            <Pressable onPress={() => choose({ id: null, name: query.trim() })} style={[styles.result, { backgroundColor: palette.lime }]}>
              <Ionicons name="add-circle" size={22} color={palette.navy} />
              <Txt variant="label" color={palette.navy} style={{ flex: 1 }}>
                {t('abUseTyped')}: “{query.trim()}”
              </Txt>
            </Pressable>
          ) : null}
          {results.map((s) => (
            <Pressable key={s.id} onPress={() => choose({ id: s.id, name: s.name })} style={[styles.result, { backgroundColor: theme.card, borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth }]}>
              <Ionicons name="location" size={20} color={theme.primary} />
              <View style={{ flex: 1 }}>
                <Txt variant="heading" numberOfLines={1}>
                  {stopName(s)}
                </Txt>
                <Txt variant="caption" dim numberOfLines={1}>
                  {[lang === 'bn' ? s.name : s.name_bn, districtName(s.district)].filter(Boolean).join(' • ')}
                </Txt>
              </View>
            </Pressable>
          ))}
          <PrimaryButton label={t('abBack')} onPress={() => setPicking(null)} style={{ backgroundColor: theme.cardAlt, marginTop: 6 }} textColor={theme.text} />
        </ScrollView>
      </KeyboardAvoidingView>
    );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <BrandHeader title={t('addBusTitle')} />
        <View style={{ padding: 16, gap: 12 }}>
          {/* progress */}
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {titles.map((_, i) => (
              <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= step ? theme.primary : theme.border }} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={styles.step}>
              <Txt variant="label" color={palette.navy} style={{ fontWeight: '900' }}>
                {n(step + 1)}
              </Txt>
            </View>
            <Txt variant="title" style={{ flex: 1, fontSize: 21, lineHeight: 30 }}>
              {titles[step]}
            </Txt>
          </View>

          {step === 0 ? (
            <Animated.View entering={FadeInDown.duration(200)} style={{ gap: 10 }}>
              {placeField('from', from, t('abFromQ'), theme.primary)}
              {placeField('to', to, t('abToQ'), theme.accent)}
            </Animated.View>
          ) : null}

          {step === 1 ? (
            <Animated.View entering={FadeInDown.duration(200)} style={{ gap: 12 }}>
              <Txt variant="label" dim>
                {label(from)} — {t('abLeaves')}
              </Txt>
              {timePad(dep, setDep)}
              <Chip label={t('abKnowArrival')} icon={knowArr ? 'checkbox' : 'square-outline'} active={knowArr} onPress={() => setKnowArr((v) => !v)} />
              {knowArr ? (
                <>
                  <Txt variant="label" dim>
                    {label(to)} — {t('abReaches')}
                  </Txt>
                  {timePad(arr, setArr)}
                </>
              ) : null}
            </Animated.View>
          ) : null}

          {step === 2 ? (
            <Animated.View entering={FadeInDown.duration(200)} style={{ gap: 12 }}>
              <TextInput value={busName} onChangeText={setBusName} placeholder={t('abNameOptional')} placeholderTextColor={theme.textFaint} maxLength={60} style={[input, { fontSize: 18 }]} />
              <TextInput value={busNumber} onChangeText={setBusNumber} placeholder={t('abNumberOptional')} placeholderTextColor={theme.textFaint} maxLength={15} autoCapitalize="characters" style={input} />
              <TextInput
                value={busPhone}
                onChangeText={(v) => setBusPhone(v.replace(/[^\d+ ]/g, '').slice(0, 15))}
                placeholder={t('abPhoneOptional')}
                placeholderTextColor={theme.textFaint}
                keyboardType="phone-pad"
                style={input}
              />
              <Txt variant="caption" dim>
                {t('abPhoneHint')}
              </Txt>
              <View style={styles.wrap}>
                {TYPES.map((x) => (
                  <Chip key={x} label={BUS_TYPE_LABEL[lang][x] ?? x} active={busType === x} onPress={() => setBusType(x)} />
                ))}
              </View>
              <Txt variant="label">{t('addBusDays')}</Txt>
              <View style={styles.wrap}>
                <Chip label={t('allDays')} icon="checkmark-done" active={days.length === 7} onPress={() => setDays([0, 1, 2, 3, 4, 5, 6])} />
                {WEEKDAYS[lang].map((d, i) => (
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
              <Txt variant="label">{t('addBusWho')}</Txt>
              <View style={styles.wrap}>
                <Chip label={t('addBusPassenger')} icon="person" active={by === 'passenger'} onPress={() => setBy('passenger')} />
                <Chip label={t('addBusOwner')} icon="bus" active={by === 'owner'} onPress={() => setBy('owner')} />
              </View>
            </Animated.View>
          ) : null}

          {step === 3 ? (
            <Animated.View entering={FadeInDown.duration(200)} style={{ gap: 10 }}>
              {ways.length > 1 && !mids ? (
                <>
                  <Txt variant="label">{t('abWhichWay')}</Txt>
                  {ways.map((w) => (
                    <Pressable key={w.id} onPress={() => setRouteId(w.id)} style={[styles.result, { backgroundColor: way?.id === w.id ? theme.tint : theme.card, borderColor: way?.id === w.id ? theme.primary : theme.border, borderWidth: 1.5 }]}>
                      <Ionicons name={way?.id === w.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={theme.primary} />
                      <Txt variant="label" style={{ flex: 1 }} numberOfLines={2}>
                        {w.name}
                      </Txt>
                    </Pressable>
                  ))}
                </>
              ) : null}
              <View style={[styles.summary, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Txt variant="heading">
                  {busLabel({ bus_name: busName })} • {BUS_TYPE_LABEL[lang][busType]}
                </Txt>
                <View style={styles.line}>
                  <View style={[styles.dot, { backgroundColor: theme.primary, borderColor: theme.primary }]} />
                  <Txt variant="label" style={{ flex: 1 }} numberOfLines={1}>
                    {label(from)}
                  </Txt>
                  <Txt variant="mono">{clockText(dep)}</Txt>
                </View>
                {midList.map((m) => (
                  <View key={m.key}>
                    <View style={styles.line}>
                      <View style={[styles.dot, { borderColor: theme.primary }]} />
                      <Txt variant="label" dim style={{ flex: 1 }} numberOfLines={1}>
                        {label(m.place)}
                      </Txt>
                      <Pressable onPress={() => setTiming(timing === m.key ? null : m.key)} style={[styles.timeBtn, { backgroundColor: m.clock.h === null ? theme.cardAlt : theme.tint }]}>
                        <Txt variant="caption" color={theme.primary} style={{ fontWeight: '800' }}>
                          {timing === m.key ? t('abDone') : m.clock.h === null ? t('abAddTime') : clockText(m.clock)}
                        </Txt>
                      </Pressable>
                      <Pressable onPress={() => editMids((l) => l.filter((x) => x.key !== m.key))} hitSlop={8} accessibilityLabel="Remove">
                        <Ionicons name="close-circle" size={20} color={theme.textFaint} />
                      </Pressable>
                    </View>
                    {timing === m.key ? timePad(m.clock, (c) => editMids((l) => l.map((x) => (x.key === m.key ? { ...x, clock: c } : x)))) : null}
                  </View>
                ))}
                <View style={styles.line}>
                  <View style={[styles.dot, { backgroundColor: theme.accent, borderColor: theme.accent }]} />
                  <Txt variant="label" style={{ flex: 1 }} numberOfLines={1}>
                    {label(to)}
                  </Txt>
                  <Txt variant="mono">{knowArr ? clockText(arr) : '— : —'}</Txt>
                </View>
              </View>
              <Txt variant="caption" dim style={{ lineHeight: 19 }}>
                {t('abMidHint')}
              </Txt>
              <PressableScale
                onPress={() => {
                  setPicking('mid');
                  setQuery('');
                }}
                accessibilityRole="button"
                style={[styles.addStop, { borderColor: theme.primary }]}>
                <Ionicons name="add-circle" size={18} color={theme.primary} />
                <Txt variant="label" color={theme.primary}>
                  {t('abTypeStop')}
                </Txt>
              </PressableScale>
              <TextInput value={contact} onChangeText={setContact} placeholder={t('contactOptional')} placeholderTextColor={theme.textFaint} maxLength={150} style={input} />
              <Txt variant="caption" faint style={{ textAlign: 'center', lineHeight: 19 }}>
                {t('addBusReview')}
              </Txt>
            </Animated.View>
          ) : null}

          {err ? (
            <Txt variant="label" color={theme.danger}>
              {err}
            </Txt>
          ) : null}
        </View>
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: insets.bottom + 12, backgroundColor: theme.bg, borderColor: theme.border }]}>
        {step > 0 ? (
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label={t('abBack')}
              onPress={() => {
                setErr(null);
                setStep((s) => s - 1);
              }}
              style={{ backgroundColor: theme.cardAlt }}
              textColor={theme.text}
            />
          </View>
        ) : null}
        <View style={{ flex: 2 }}>
          {step < 3 ? <PrimaryButton gradient label={t('abNext')} icon="arrow-forward" onPress={next} /> : <PrimaryButton gradient label={t('addBusSend')} icon="send" onPress={submit} loading={sending} />}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  step: { width: 32, height: 32, borderRadius: 16, backgroundColor: palette.lime, alignItems: 'center', justifyContent: 'center' },
  place: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: radius.lg, paddingHorizontal: 16, minHeight: 74 },
  bigDot: { width: 16, height: 16, borderRadius: 8 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, paddingHorizontal: 16, minHeight: 58, paddingVertical: 8 },
  pad: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: 16, gap: 10 },
  period: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, borderRadius: radius.md, paddingHorizontal: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  key: { width: '14.6%', minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  summary: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: 16, gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, backgroundColor: '#fff' },
  timeBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  addStop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed' },
  bar: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
