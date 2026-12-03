import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { filterStops } from '@/lib/search';
import { radius } from '@/lib/theme';
import type { Stop } from '@/lib/types';
import { useApp } from '@/state/app-state';

import { haptic, Txt } from './ui';

const MAX_ROWS = 6;

/**
 * Stop field with an inline dropdown: tap to see suggestions (popular stops first),
 * or type to filter in English / Bengali. "Browse all" opens the full picker.
 */
export function StopCombo({
  label,
  valueId,
  dotColor,
  open,
  onOpenChange,
  onSelect,
  onBrowseAll,
  excludeId,
}: {
  label: string;
  valueId: string | null;
  dotColor: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (id: string) => void;
  onBrowseAll: () => void;
  /** the stop chosen in the other field (hidden from suggestions) */
  excludeId?: string | null;
}) {
  const { theme, t, stops, stopName, stopNameById, settings, districtName } = useApp();
  const [query, setQuery] = useState('');
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const suggestions = useMemo(() => {
    if (!open) return [];
    const pool = excludeId ? stops.filter((s) => s.id !== excludeId) : stops;
    if (query.trim()) return filterStops(pool, query, MAX_ROWS);
    return [...pool].sort((a, b) => Number(b.is_popular) - Number(a.is_popular) || a.name.localeCompare(b.name)).slice(0, MAX_ROWS);
  }, [open, stops, query, excludeId]);

  const selected = stopNameById(valueId);

  const close = () => {
    onOpenChange(false);
    setQuery('');
  };
  const choose = (s: Stop) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    haptic('light');
    onSelect(s.id);
    close();
    input.current?.blur();
  };

  return (
    <View>
      <View style={styles.field}>
        <View style={[styles.dot, { borderColor: dotColor }]} />
        <View style={{ flex: 1 }}>
          <Txt variant="caption" dim style={{ fontWeight: '700' }}>
            {label}
          </Txt>
          <TextInput
            ref={input}
            value={open ? query : selected}
            onChangeText={setQuery}
            onFocus={() => {
              if (closeTimer.current) clearTimeout(closeTimer.current);
              setQuery('');
              onOpenChange(true);
            }}
            onBlur={() => {
              // small delay so a tap on a suggestion registers first
              closeTimer.current = setTimeout(close, 180);
            }}
            placeholder={open && selected ? selected : t('selectStop')}
            placeholderTextColor={theme.textFaint}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={() => {
              if (suggestions[0]) choose(suggestions[0]);
            }}
            accessibilityLabel={`${label}: ${selected || t('selectStop')}`}
            style={[styles.input, { color: theme.text }]}
          />
        </View>
        <Pressable
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={open ? 'Close list' : 'Open list'}
          onPress={() => {
            if (open) {
              input.current?.blur();
              close();
            } else input.current?.focus();
          }}
          style={styles.chevron}>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.textDim} />
        </Pressable>
      </View>

      {open ? (
        <Animated.View
          entering={FadeIn.duration(140)}
          style={[styles.dropdown, { backgroundColor: theme.cardAlt, borderColor: theme.border }]}>
          {suggestions.length === 0 ? (
            <Txt dim style={{ padding: 14 }}>
              {t('noResults')}
            </Txt>
          ) : (
            suggestions.map((s, i) => (
              <Animated.View key={s.id} entering={FadeInDown.delay(i * 25).duration(160)}>
                <Pressable
                  onPress={() => choose(s)}
                  style={({ pressed }) => [styles.row, { opacity: pressed ? 0.55 : 1, borderColor: theme.border }]}
                  accessibilityRole="button">
                  <Ionicons name={s.is_popular ? 'star' : 'location-outline'} size={17} color={s.is_popular ? theme.accent : theme.primary} />
                  <View style={{ flex: 1 }}>
                    <Txt variant="label" numberOfLines={1} style={{ fontSize: 15 }}>
                      {stopName(s)}
                    </Txt>
                    <Txt variant="caption" dim numberOfLines={1}>
                      {[settings.lang === 'bn' ? s.name : s.name_bn, districtName(s.district)].filter(Boolean).join(' • ')}
                    </Txt>
                  </View>
                </Pressable>
              </Animated.View>
            ))
          )}
          <Pressable
            onPress={() => {
              if (closeTimer.current) clearTimeout(closeTimer.current);
              close();
              input.current?.blur();
              onBrowseAll();
            }}
            style={styles.browse}
            accessibilityRole="button">
            <Ionicons name="list" size={16} color={theme.primary} />
            <Txt variant="label" color={theme.primary}>
              {t('browseAllStops')}
            </Txt>
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3.5 },
  input: { fontSize: 17, fontWeight: '700', paddingVertical: 4, marginTop: 1, minHeight: 36, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
  chevron: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginRight: 52 },
  dropdown: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, marginTop: 4, marginBottom: 8, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  browse: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12 },
});
