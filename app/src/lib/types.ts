export type BusType = 'ordinary' | 'express' | 'superfast' | 'ac' | 'govt' | 'mini' | 'night';

export interface Stop {
  id: string;
  name: string;
  name_bn: string | null;
  district: string | null;
  /** 6-digit PIN code; tells apart places that share a name */
  pincode?: string | null;
  is_popular: boolean;
  lat?: number | null;
  lng?: number | null;
}

export interface RouteSummary {
  id: string;
  code: string | null;
  name: string;
  name_bn: string | null;
  is_featured: boolean;
  stop_ids: string[]; // ordered
}

export interface SearchResult {
  trip_id: string;
  route_id: string;
  route_name: string;
  route_name_bn: string | null;
  bus_name: string | null;
  bus_number: string | null;
  operator: string | null;
  bus_type: BusType;
  days: number[];
  fare: number | null;
  dep_min: number | null;
  arr_min: number | null;
  stops_between: number;
  origin_name: string;
  destination_name: string;
}

export interface Departure {
  trip_id: string;
  route_id: string;
  route_name: string;
  bus_name: string | null;
  bus_type: BusType;
  days: number[];
  time_min: number | null;
  origin_name: string;
  destination_name: string;
  is_last: boolean;
}

export interface BusSummary {
  trip_id: string;
  route_id: string;
  bus_name: string | null;
  bus_number: string | null;
  operator: string | null;
  bus_type: BusType;
  days: number[];
  route_name: string;
  route_name_bn: string | null;
  first_min: number | null;
  origin_name: string;
  destination_name: string;
}

export interface TripStop {
  seq: number;
  stop: Stop;
  arr_min: number | null;
  dep_min: number | null;
  /** added by the app from a road route: the bus passes here, but the timetable does not list it */
  inferred?: boolean;
  /** estimated by the app from road distance when the timetable gives no time for this stop */
  est_min?: number | null;
}

export interface TripDetail {
  id: string;
  route_id: string;
  route_name: string;
  route_name_bn: string | null;
  bus_name: string | null;
  bus_number: string | null;
  operator: string | null;
  bus_type: BusType;
  direction: 'up' | 'down';
  days: number[];
  fare: number | null;
  source?: string | null;
  contact_phone: string | null;
  notes: string | null;
  stops: TripStop[];
}

export interface RouteTrip {
  id: string;
  bus_name: string | null;
  bus_type: BusType;
  direction: 'up' | 'down';
  days: number[];
  first_min: number | null;
  last_min: number | null;
  origin_id: string;
  destination_id: string;
}

export interface RouteDetail {
  id: string;
  code: string | null;
  name: string;
  name_bn: string | null;
  description: string | null;
  stops: { stop: Stop; offset_min: number; distance_km: number | null }[];
  trips: RouteTrip[];
}

export interface AppConfig {
  ads_enabled: boolean;
  banner_android: string | null;
  interstitial_android: string | null;
  app_open_android: string | null;
  banner_ios: string | null;
  interstitial_ios: string | null;
  app_open_ios: string | null;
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
}

export const DEFAULT_CONFIG: AppConfig = {
  ads_enabled: false,
  banner_android: null,
  interstitial_android: null,
  app_open_android: null,
  banner_ios: null,
  interstitial_ios: null,
  app_open_ios: null,
  show_banner_home: true,
  show_banner_results: true,
  show_banner_trip: true,
  show_banner_stop: true,
  interstitial_every_n: 3,
  interstitial_min_gap_sec: 60,
  app_open_enabled: false,
  announcement_active: false,
  announcement: null,
  announcement_bn: null,
  min_version_code: 1,
  latest_version_code: 1,
  update_url: null,
  maintenance_mode: false,
  maintenance_message: null,
  privacy_url: null,
  terms_url: null,
  contact_email: null,
  share_text: null,
  data_version: 0,
};

export interface FeedbackInput {
  kind: 'timing' | 'missing_bus' | 'suggestion' | 'other';
  trip_id?: string | null;
  stop_id?: string | null;
  message: string;
  contact?: string | null;
}
