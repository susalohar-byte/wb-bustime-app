export const BUS_TYPES = ['ordinary', 'express', 'superfast', 'ac', 'govt', 'mini', 'night'] as const;
export type BusType = (typeof BUS_TYPES)[number];

export const BUS_TYPE_LABELS: Record<BusType, string> = {
  ordinary: 'Ordinary',
  express: 'Express',
  superfast: 'Superfast',
  ac: 'AC',
  govt: 'Government',
  mini: 'Mini',
  night: 'Night',
};

export type Direction = 'up' | 'down';

export interface Stop {
  id: string;
  name: string;
  name_bn: string | null;
  district: string | null;
  /** 6-digit PIN code; tells apart places that share a name */
  pincode?: string | null;
  lat: number | null;
  lng: number | null;
  is_popular: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Route {
  id: string;
  code: string | null;
  name: string;
  name_bn: string | null;
  description: string | null;
  is_featured: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

/** GET /api/admin/routes row. */
export interface RouteRow extends Route {
  stop_count: number;
  trip_count: number;
  first_stop: string | null;
  last_stop: string | null;
  /** all stops in order, "Name নাম · Name নাম …" (for search) */
  stop_names: string | null;
}

/** GET /api/admin/routes/:id (also returned by PUT /:id/stops). */
export interface RouteDetail {
  route: Route;
  stops: { seq: number; stop_id: string; offset_min: number; distance_km: number | null; stop: Stop }[];
}

export interface Trip {
  id: string;
  route_id: string;
  bus_name: string | null;
  bus_number: string | null;
  operator: string | null;
  bus_type: BusType;
  direction: Direction;
  days: number[];
  fare: number | null;
  contact_phone: string | null;
  notes: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

/** GET /api/admin/trips row. */
export interface TripRow extends Trip {
  route_name: string;
  stop_count: number;
  first_min: number | null;
  last_min: number | null;
  origin_name: string | null;
  destination_name: string | null;
}

/** GET /api/admin/trips/:id (also returned by PUT /:id/stops and POST /:id/generate). */
export interface TripDetail {
  trip: Trip & { route_name?: string };
  stops: { seq: number; stop_id: string; arr_min: number | null; dep_min: number | null; stop: Stop }[];
}

export type FeedbackKind = 'timing' | 'missing_bus' | 'suggestion' | 'other';
export type FeedbackStatus = 'new' | 'seen' | 'resolved';

export interface Feedback {
  id: string;
  kind: FeedbackKind;
  trip_id: string | null;
  stop_id: string | null;
  message: string;
  contact: string | null;
  status: FeedbackStatus;
  created_at: string;
}

/** GET /api/admin/feedback row. */
export interface FeedbackRow extends Feedback {
  trip_bus_name: string | null;
  trip_route_name: string | null;
  stop_name: string | null;
}

/** GET /api/admin/stats */
export interface Stats {
  stops: number;
  routes: number;
  trips: number;
  new_feedback: number;
  data_version: number;
}

/** One row of POST /api/admin/import. */
export interface ImportRow {
  trip_key: string;
  route_name: string;
  bus_name: string | null;
  bus_type: BusType;
  operator: string | null;
  direction: Direction;
  days: number[];
  stop_name: string;
  stop_name_bn: string | null;
  district: string | null;
  pincode?: string | null;
  time_min: number | null;
  /** when the bus leaves, if it halts at this stop */
  dep_min?: number | null;
  bus_number?: string | null;
  fare?: number | null;
  contact_phone?: string | null;
}

export interface ImportResult {
  ok: boolean;
  stops_created: number;
  routes_created: number;
  route_stop_lists_created: number;
  trips_created: number;
  trip_stops_created: number;
}

export interface AppConfig {
  id: number;
  ads_enabled: boolean;
  admob_android_app_id: string | null;
  admob_ios_app_id: string | null;
  banner_android: string | null;
  interstitial_android: string | null;
  app_open_android: string | null;
  rewarded_android: string | null;
  banner_ios: string | null;
  interstitial_ios: string | null;
  app_open_ios: string | null;
  rewarded_ios: string | null;
  show_banner_home: boolean;
  show_banner_results: boolean;
  show_banner_trip: boolean;
  show_banner_stop: boolean;
  interstitial_every_n: number;
  interstitial_min_gap_sec: number;
  app_open_enabled: boolean;
  announcement_active: boolean;
  announcement: string | null;
  announcement_bn: string | null;
  min_version_code: number;
  latest_version_code: number;
  update_url: string | null;
  maintenance_mode: boolean;
  maintenance_message: string | null;
  privacy_url: string | null;
  terms_url: string | null;
  contact_email: string | null;
  share_text: string | null;
  data_version: number;
  updated_at: string;
}

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
