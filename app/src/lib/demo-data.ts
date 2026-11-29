/**
 * Built-in demo dataset, used only when EXPO_PUBLIC_SUPABASE_URL is not set.
 * Mirrors supabase/seed.sql so the app can be previewed without a backend.
 */
import type { BusType, Stop } from './types';

type RawStop = [name: string, bn: string, district: string, popular?: boolean];
const RAW_STOPS: RawStop[] = [
  ['Bankura', 'বাঁকুড়া', 'Bankura', true],
  ['Taldangra', 'তালডাংরা', 'Bankura'],
  ['Simlapal', 'সিমলাপাল', 'Bankura'],
  ['Pi More', 'পি মোড়', 'Bankura'],
  ['Sarenga', 'সারেঙ্গা', 'Bankura'],
  ['Goaltore', 'গোয়ালতোড়', 'Paschim Medinipur'],
  ['Pirakata', 'পিড়াকাটা', 'Paschim Medinipur'],
  ['Medinipur', 'মেদিনীপুর', 'Paschim Medinipur', true],
  ['Kolkata (Esplanade)', 'কলকাতা (ধর্মতলা)', 'Kolkata', true],
  ['Kolaghat', 'কোলাঘাট', 'Purba Medinipur'],
  ['Nandakumar', 'নন্দকুমার', 'Purba Medinipur'],
  ['Contai', 'কাঁথি', 'Purba Medinipur'],
  ['Digha', 'দীঘা', 'Purba Medinipur', true],
  ['Durgapur', 'দুর্গাপুর', 'Paschim Bardhaman', true],
  ['Beliatore', 'বেলিয়াতোড়', 'Bankura'],
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export const demoStops: Stop[] = RAW_STOPS.map(([name, bn, district, popular]) => ({
  id: `s-${slug(name)}`,
  name,
  name_bn: bn,
  district,
  is_popular: !!popular,
}));

const sid = (name: string) => `s-${slug(name)}`;

export interface DemoRoute {
  id: string;
  code: string;
  name: string;
  name_bn: string;
  is_featured: boolean;
  stops: { stop_id: string; offset_min: number; distance_km: number }[];
}

export const demoRoutes: DemoRoute[] = [
  {
    id: 'r-bnk-mdn', code: 'BNK-MDN', name: 'Bankura – Medinipur', name_bn: 'বাঁকুড়া – মেদিনীপুর', is_featured: true,
    stops: [
      ['Bankura', 0, 0], ['Taldangra', 45, 33], ['Simlapal', 65, 45], ['Pi More', 80, 53],
      ['Sarenga', 100, 64], ['Goaltore', 135, 86], ['Pirakata', 155, 98], ['Medinipur', 190, 120],
    ].map(([n, o, k]) => ({ stop_id: sid(n as string), offset_min: o as number, distance_km: k as number })),
  },
  {
    id: 'r-kol-dgh', code: 'KOL-DGH', name: 'Kolkata – Digha', name_bn: 'কলকাতা – দীঘা', is_featured: true,
    stops: [
      ['Kolkata (Esplanade)', 0, 0], ['Kolaghat', 90, 70], ['Nandakumar', 140, 110], ['Contai', 200, 150], ['Digha', 250, 185],
    ].map(([n, o, k]) => ({ stop_id: sid(n as string), offset_min: o as number, distance_km: k as number })),
  },
  {
    id: 'r-dgp-bnk', code: 'DGP-BNK', name: 'Durgapur – Bankura', name_bn: 'দুর্গাপুর – বাঁকুড়া', is_featured: false,
    stops: [['Durgapur', 0, 0], ['Beliatore', 40, 25], ['Bankura', 80, 50]].map(([n, o, k]) => ({
      stop_id: sid(n as string), offset_min: o as number, distance_km: k as number,
    })),
  },
];

export interface DemoTrip {
  id: string;
  route_id: string;
  bus_name: string;
  bus_type: BusType;
  direction: 'up' | 'down';
  days: number[];
  fare: number | null;
  stops: { stop_id: string; min: number }[];
}

const T: [string, string, BusType, string, boolean, number][] = [
  ['r-bnk-mdn', 'Maa Tara', 'ordinary', '05:30', false, 95],
  ['r-bnk-mdn', 'Joy Baba Loknath', 'express', '07:15', false, 110],
  ['r-bnk-mdn', 'SBSTC', 'govt', '09:00', false, 100],
  ['r-bnk-mdn', 'Shyam Sundar', 'ordinary', '11:40', false, 95],
  ['r-bnk-mdn', 'Bhai Bhai', 'express', '14:20', false, 110],
  ['r-bnk-mdn', 'Maa Manasa', 'ordinary', '17:00', false, 95],
  ['r-bnk-mdn', 'Maa Tara', 'ordinary', '06:00', true, 95],
  ['r-bnk-mdn', 'SBSTC', 'govt', '10:30', true, 100],
  ['r-bnk-mdn', 'Bhai Bhai', 'express', '13:00', true, 110],
  ['r-bnk-mdn', 'Joy Baba Loknath', 'express', '16:45', true, 110],
  ['r-kol-dgh', 'SBSTC Volvo', 'ac', '06:30', false, 350],
  ['r-kol-dgh', 'CSTC', 'govt', '08:00', false, 180],
  ['r-kol-dgh', 'Digha Express', 'express', '10:15', false, 200],
  ['r-kol-dgh', 'SBSTC Volvo', 'ac', '15:30', true, 350],
  ['r-kol-dgh', 'Digha Express', 'express', '17:00', true, 200],
  ['r-dgp-bnk', 'Durgapur Express', 'express', '07:00', false, 60],
  ['r-dgp-bnk', 'SBSTC', 'govt', '12:00', false, 55],
  ['r-dgp-bnk', 'Durgapur Express', 'express', '09:30', true, 60],
  ['r-dgp-bnk', 'SBSTC', 'govt', '15:00', true, 55],
];

export const demoTrips: DemoTrip[] = T.map(([routeId, bus, type, start, rev, fare], i) => {
  const route = demoRoutes.find((r) => r.id === routeId)!;
  const [h, m] = start.split(':').map(Number);
  const startMin = h * 60 + m;
  const total = route.stops[route.stops.length - 1].offset_min;
  const ordered = rev ? [...route.stops].reverse() : route.stops;
  return {
    id: `t-${i + 1}`,
    route_id: routeId,
    bus_name: bus,
    bus_type: type,
    direction: rev ? 'down' : 'up',
    days: [0, 1, 2, 3, 4, 5, 6],
    fare,
    stops: ordered.map((s) => ({
      stop_id: s.stop_id,
      min: startMin + (rev ? total - s.offset_min : s.offset_min),
    })),
  };
});
