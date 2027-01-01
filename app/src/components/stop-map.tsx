import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { distanceKm, stopCoord } from '@/lib/geo';
import { palette } from '@/lib/theme';
import type { Stop } from '@/lib/types';
import { useApp } from '@/state/app-state';

import { Txt } from './ui';

type Coord = { lat: number; lng: number };
interface Pt {
  stop: Stop;
  c: Coord;
}

/** Where the map looks when nothing is chosen: the middle of south-west Bengal. */
const HOME: Coord = { lat: 23.15, lng: 87.1 };
const MIN_SPAN = 0.35;
const MAX_SPAN = 6;

/**
 * The home screen's map: every bus stand drawn at its real position, joined along the bus routes.
 * Drawn with plain Views (no map SDK, no API key, works offline). Tap a stand to choose it,
 * drag to move, +/- to zoom. With both ends chosen, the road between them is highlighted and a bus runs along it.
 */
export function StopMap({
  height,
  fromId,
  toId,
  onPick,
  active = true,
}: {
  height: number;
  fromId: string | null;
  toId: string | null;
  onPick: (stopId: string) => void;
  active?: boolean;
}) {
  const { theme, stops, routes, stopName } = useApp();
  const [w, setW] = useState(360);
  const [center, setCenter] = useState<Coord>(HOME);
  /** degrees of longitude across the map */
  const [span, setSpan] = useState(2.1);

  const points = useMemo(() => {
    const out: Pt[] = [];
    for (const s of stops) {
      const c = stopCoord(s);
      if (c) out.push({ stop: s, c });
    }
    return out;
  }, [stops]);
  const coordOf = useMemo(() => new Map(points.map((p) => [p.stop.id, p.c])), [points]);

  // how many routes use each stand (busier stands get a label first)
  const weight = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of routes) for (const id of r.stop_ids) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [routes]);

  // every stretch of road a route uses, once
  const roads = useMemo(() => {
    const seen = new Set<string>();
    const out: [Coord, Coord][] = [];
    for (const r of routes) {
      let prev: { id: string; c: Coord } | null = null;
      for (const id of r.stop_ids) {
        const c = coordOf.get(id);
        if (!c) continue;
        if (prev && prev.id !== id) {
          const key = prev.id < id ? `${prev.id}|${id}` : `${id}|${prev.id}`;
          // a hop longer than ~45 km is two far-apart listed towns, not one stretch of road: no line
          if (!seen.has(key) && distanceKm(prev.c, c) < 45) {
            seen.add(key);
            out.push([prev.c, c]);
          }
        }
        prev = { id, c };
      }
    }
    return out;
  }, [routes, coordOf]);

  // the road between the two chosen stands: the shortest of our routes that links them
  const path = useMemo(() => {
    const a = fromId ? coordOf.get(fromId) : undefined;
    const b = toId ? coordOf.get(toId) : undefined;
    if (!fromId || !toId || !a || !b) return null;
    // candidates: every route of ours that links the two stands
    const cands: { cs: Coord[]; km: number }[] = [];
    for (const r of routes) {
      const x = r.stop_ids.indexOf(fromId);
      const y = r.stop_ids.indexOf(toId);
      if (x < 0 || y < 0 || x === y) continue;
      const ids = x < y ? r.stop_ids.slice(x, y + 1) : r.stop_ids.slice(y, x + 1).reverse();
      const cs = ids.map((id) => coordOf.get(id)).filter((c): c is Coord => !!c);
      if (cs.length < 2) continue;
      let km = 0;
      for (let i = 1; i < cs.length; i++) km += distanceKm(cs[i - 1]!, cs[i]!);
      cands.push({ cs, km });
    }
    // the most detailed one (most stands on the way) that is not a long detour
    const minKm = Math.min(...cands.map((c) => c.km));
    const best = cands.filter((c) => c.km <= minKm * 1.35).sort((p, q) => q.cs.length - p.cs.length)[0]?.cs ?? null;
    return best ?? [a, b];
  }, [fromId, toId, routes, coordOf]);

  // look at what was chosen: both ends -> fit the road; one end -> centre on it.
  // (state adjusted while rendering, when the choice changes — no effect needed)
  const choice = `${fromId ?? ''}|${toId ?? ''}|${path ? path.length : 0}`;
  const [seenChoice, setSeenChoice] = useState('||0');
  if (choice !== seenChoice) {
    setSeenChoice(choice);
    const a = fromId ? coordOf.get(fromId) : undefined;
    const b = toId ? coordOf.get(toId) : undefined;
    if (path && path.length >= 2) {
      const lats = path.map((c) => c.lat);
      const lngs = path.map((c) => c.lng);
      const c = { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 };
      const kc = Math.cos((c.lat * Math.PI) / 180);
      const needLng = Math.max(...lngs) - Math.min(...lngs);
      const needLat = ((Math.max(...lats) - Math.min(...lats)) * (w / Math.max(1, height))) / kc;
      setCenter(c);
      setSpan(Math.min(MAX_SPAN, Math.max(MIN_SPAN, Math.max(needLng, needLat) * 1.5)));
    } else if (a || b) {
      setCenter((a ?? b)!);
    }
  }

  // equirectangular projection around the centre
  const k = Math.cos((center.lat * Math.PI) / 180);
  const scale = w / span; // px per degree of longitude
  const px = (c: Coord) => ({ x: w / 2 + (c.lng - center.lng) * scale, y: height / 2 - ((c.lat - center.lat) * scale) / k });
  const inView = (p: { x: number; y: number }, pad = 0.5) => p.x > -w * pad && p.x < w * (1 + pad) && p.y > -height * pad && p.y < height * (1 + pad);

  // drag to move: the layer follows the finger, the centre is committed on release
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          dragX.set(g.dx);
          dragY.set(g.dy);
        },
        onPanResponderRelease: (_, g) => {
          const sc = w / span;
          setCenter((c) => ({
            lat: Math.max(21, Math.min(27.6, c.lat + (g.dy * Math.cos((c.lat * Math.PI) / 180)) / sc)),
            lng: Math.max(85.2, Math.min(90.2, c.lng - g.dx / sc)),
          }));
          dragX.set(0);
          dragY.set(0);
        },
        onPanResponderTerminate: () => {
          dragX.set(0);
          dragY.set(0);
        },
      }),
    [dragX, dragY, w, span],
  );
  const dragStyle = useAnimatedStyle(() => ({ transform: [{ translateX: dragX.get() }, { translateY: dragY.get() }] }));

  const visible = points.map((p) => ({ ...p, p: px(p.c) })).filter((v) => inView(v.p));

  // labels: the chosen stands first, then the busiest; skip a label that would sit on another
  const labelled = useMemo(() => {
    const order = [...visible].sort((a, b) => {
      const sa = a.stop.id === fromId || a.stop.id === toId ? 1e6 : (a.stop.is_popular ? 500 : 0) + (weight.get(a.stop.id) ?? 0);
      const sb = b.stop.id === fromId || b.stop.id === toId ? 1e6 : (b.stop.is_popular ? 500 : 0) + (weight.get(b.stop.id) ?? 0);
      return sb - sa;
    });
    const boxes: { x: number; y: number; w: number }[] = [];
    const ids = new Set<string>();
    for (const v of order) {
      if (boxes.length >= 14) break;
      const bw = stopName(v.stop).length * 7 + 14;
      const box = { x: v.p.x + 8, y: v.p.y - 9, w: bw };
      if (boxes.some((o) => Math.abs(o.y - box.y) < 20 && box.x < o.x + o.w + 6 && o.x < box.x + box.w + 6)) continue;
      boxes.push(box);
      ids.add(v.stop.id);
    }
    return ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible.length, center.lat, center.lng, span, w, fromId, toId, weight, stopName]);

  const line = (a: Coord, b: Coord, key: string, color: string, thick: number) => {
    const p = px(a);
    const q = px(b);
    if (!inView(p, 0.8) && !inView(q, 0.8)) return null;
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (len < 1) return null;
    return (
      <View
        key={key}
        style={{
          position: 'absolute',
          left: (p.x + q.x) / 2 - len / 2,
          top: (p.y + q.y) / 2 - thick / 2,
          width: len,
          height: thick,
          borderRadius: thick / 2,
          backgroundColor: color,
          transform: [{ rotate: `${Math.atan2(q.y - p.y, q.x - p.x)}rad` }],
        }}
      />
    );
  };

  // the bus running along the chosen road
  const run = useSharedValue(0);
  const pathPx = path ? path.map(px) : [];
  const cum: number[] = [0];
  for (let i = 1; i < pathPx.length; i++) cum.push(cum[i - 1]! + Math.hypot(pathPx[i]!.x - pathPx[i - 1]!.x, pathPx[i]!.y - pathPx[i - 1]!.y));
  const total = cum[cum.length - 1] ?? 0;
  const stopsAt = total > 0 ? cum.map((d) => d / total) : [0, 1];
  const xs = total > 0 ? pathPx.map((p) => p.x) : [0, 0];
  const ys = total > 0 ? pathPx.map((p) => p.y) : [0, 0];
  const moving = active && total > 0;
  useEffect(() => {
    if (!moving) return;
    run.set(0);
    run.set(withRepeat(withTiming(1, { duration: Math.min(9000, Math.max(3500, total * 14)), easing: Easing.inOut(Easing.quad) }), -1, false));
  }, [moving, total, run]);
  const busStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(run.get(), stopsAt, xs) - 15 }, { translateY: interpolate(run.get(), stopsAt, ys) - 15 }],
  }));

  const land = theme.dark ? '#171332' : '#ECE8FB';
  const road = theme.dark ? 'rgba(170,150,255,0.30)' : 'rgba(108,76,241,0.26)';
  const dot = theme.dark ? '#A896FF' : palette.violet;
  const zoom = (f: number) => setSpan((s) => Math.min(MAX_SPAN, Math.max(MIN_SPAN, s * f)));

  return (
    <View style={{ height, backgroundColor: land, overflow: 'hidden' }} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} {...pan.panHandlers}>
      <Animated.View style={[StyleSheet.absoluteFill, dragStyle]}>
        {roads.map(([a, b], i) => line(a, b, `r${i}`, road, 2))}
        {path ? path.slice(1).map((c, i) => line(path[i]!, c, `p${i}`, theme.dark ? '#C6F432' : palette.violet, 5)) : null}
        {visible.map((v) => {
          const chosen = v.stop.id === fromId ? 'from' : v.stop.id === toId ? 'to' : null;
          const size = chosen ? 18 : labelled.has(v.stop.id) ? 10 : 7;
          return (
            <Pressable
              key={v.stop.id}
              onPress={() => onPick(v.stop.id)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={stopName(v.stop)}
              style={{ position: 'absolute', left: v.p.x - 14, top: v.p.y - 14, width: 28, height: 28, alignItems: 'center', justifyContent: 'center', zIndex: chosen ? 3 : 1 }}>
              <View
                style={{
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: chosen === 'to' ? palette.pink : chosen === 'from' ? palette.violet : dot,
                  borderWidth: chosen ? 4 : 1.5,
                  borderColor: '#fff',
                }}
              />
            </Pressable>
          );
        })}
        {visible
          .filter((v) => labelled.has(v.stop.id))
          .map((v) => {
            const chosen = v.stop.id === fromId || v.stop.id === toId;
            return (
              <View
                key={`l${v.stop.id}`}
                pointerEvents="none"
                style={[styles.label, { left: v.p.x + 8, top: v.p.y - 9, backgroundColor: chosen ? palette.navy : theme.dark ? 'rgba(23,19,50,0.8)' : 'rgba(255,255,255,0.86)' }]}>
                <Txt variant="caption" numberOfLines={1} color={chosen ? '#fff' : theme.text} style={{ fontSize: 11, lineHeight: 15, fontWeight: chosen ? '800' : '600' }}>
                  {stopName(v.stop)}
                </Txt>
              </View>
            );
          })}
        {moving ? (
          <Animated.View style={[styles.bus, busStyle]} pointerEvents="none">
            <Ionicons name="bus" size={16} color={palette.navy} />
          </Animated.View>
        ) : null}
      </Animated.View>

      <View style={styles.zoom}>
        <Pressable onPress={() => zoom(0.65)} accessibilityRole="button" accessibilityLabel="Zoom in" style={[styles.zoomBtn, { backgroundColor: theme.card }]}>
          <Ionicons name="add" size={20} color={theme.text} />
        </Pressable>
        <Pressable onPress={() => zoom(1.55)} accessibilityRole="button" accessibilityLabel="Zoom out" style={[styles.zoomBtn, { backgroundColor: theme.card }]}>
          <Ionicons name="remove" size={20} color={theme.text} />
        </Pressable>
      </View>
      <Txt variant="caption" faint style={styles.credit} pointerEvents="none">
        © OpenStreetMap
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { position: 'absolute', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 7, zIndex: 2 },
  bus: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: palette.lime,
    borderWidth: 2,
    borderColor: palette.navy,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  zoom: { position: 'absolute', right: 12, bottom: 44, gap: 8 },
  zoomBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', elevation: 3, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  credit: { position: 'absolute', left: 10, bottom: 34, fontSize: 9 },
});
