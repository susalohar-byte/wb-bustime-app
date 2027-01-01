import { BUS_TYPES, type BusType } from './types';

/** A bus suggested from the app's "Add a bus" form (sent as a missing_bus feedback message). */
export interface SuggestedBus {
  busName: string;
  busNumber: string;
  busPhone: string;
  busType: BusType;
  days: number[];
  by: string;
  note: string;
  stops: { name: string; time: string }[];
}

/** Parses the "#NEWBUS v1" text the app sends; null for ordinary feedback. */
export function parseSuggestedBus(message: string): SuggestedBus | null {
  const lines = message.split('\n').map((l) => l.trim());
  if (!lines[0]?.startsWith('#NEWBUS')) return null;
  const field = (k: string) => lines.find((l) => l.toLowerCase().startsWith(`${k}:`))?.slice(k.length + 1).trim() ?? '';
  const at = lines.findIndex((l) => l.toLowerCase() === 'stops:');
  const stops: SuggestedBus['stops'] = [];
  if (at >= 0)
    for (const l of lines.slice(at + 1)) {
      if (!l.includes('|')) break;
      const [name, time] = l.split('|').map((x) => x.trim());
      if (name) stops.push({ name, time: /^\d{2}:\d{2}$/.test(time ?? '') ? time! : '' });
    }
  const type = field('type').toLowerCase();
  const d = field('days').toLowerCase();
  const days = d === 'all' || !/^[0-6]+$/.test(d) ? [0, 1, 2, 3, 4, 5, 6] : Array.from(new Set(d.split('').map(Number))).sort();
  return {
    busName: field('bus'),
    busNumber: field('number'),
    busPhone: field('phone'),
    busType: (BUS_TYPES as readonly string[]).includes(type) ? (type as BusType) : 'ordinary',
    days,
    by: field('by'),
    note: field('note'),
    stops,
  };
}
