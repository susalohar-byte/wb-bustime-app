import { Linking } from 'react-native';

import areas from '@/data/stop-areas.json';
import coords from '@/data/stop-coords.json';

import type { Stop } from './types';

type Coord = { lat: number; lng: number };
const BUNDLED = coords as Record<string, Coord | null>;

/** A stop's coordinates: from the server when it provides them, else from the list bundled with the app. */
export function stopCoord(s: Stop): Coord | null {
  if (typeof s.lat === 'number' && typeof s.lng === 'number') return { lat: s.lat, lng: s.lng };
  return BUNDLED[`${s.name}|${s.district ?? ''}`] ?? null;
}

type Area = { block: string | null; pincode: string | null };
const AREAS = areas as Record<string, Partial<Area> | undefined>;

/** The block (sub-district) and PIN code a stop lies in, from the list bundled with the app (OpenStreetMap). */
export function stopArea(s: Pick<Stop, 'name' | 'district' | 'pincode'>): Area {
  const a = AREAS[`${s.name}|${s.district ?? ''}`];
  return { block: a?.block ?? null, pincode: s.pincode ?? a?.pincode ?? null };
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: Coord, b: Coord): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function nearestStops(stops: Stop[], here: Coord, limit = 12): { stop: Stop; km: number }[] {
  const out: { stop: Stop; km: number }[] = [];
  for (const s of stops) {
    const c = stopCoord(s);
    if (c) out.push({ stop: s, km: distanceKm(here, c) });
  }
  return out.sort((x, y) => x.km - y.km).slice(0, limit);
}

/** Open turn-by-turn directions to a place in the phone's maps app (Google Maps where installed). */
export function openDirections(c: Coord | null, label: string): void {
  const dest = c ? `${c.lat},${c.lng}` : `${label}, West Bengal`;
  const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=walking`;
  void Linking.openURL(url).catch(() => {});
}
