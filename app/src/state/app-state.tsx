import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';

import { fetchConfig, fetchRoutes, fetchStops } from '@/lib/api';
import stopNamesBn from '@/data/stop-names-bn.json';
import { DISTRICT_BN, dictionaries, localDigits, type Lang, type TKey } from '@/lib/i18n';
import { getJSON, setJSON } from '@/lib/storage';
import { darkTheme, lightTheme, type Theme } from '@/lib/theme';
import { fmtTime } from '@/lib/time';
import { DEFAULT_CONFIG, type AppConfig, type RouteSummary, type Stop } from '@/lib/types';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Settings {
  lang: Lang;
  /** language of stop / place names — Bengali by default, whatever the app language is */
  stopLang: Lang;
  themeMode: ThemeMode;
  use24: boolean;
  onboarded: boolean;
}

export interface SavedTrip {
  trip_id: string;
  bus_name: string | null;
  route_name: string;
  bus_type: string;
  from_id?: string;
  to_id?: string;
  dep_min?: number;
  arr_min?: number;
}

export interface SearchPair {
  from: string;
  to: string;
}

/** Bengali spellings for stops whose database entry has none yet (transliterated; a name set in the admin panel wins). */
const BN_NAMES = stopNamesBn as Record<string, string>;

const DEFAULT_SETTINGS: Settings = { lang: 'bn', stopLang: 'bn', themeMode: 'system', use24: false, onboarded: false };
const K = {
  settings: 'wbbt:settings',
  savedTrips: 'wbbt:savedTrips',
  savedSearches: 'wbbt:savedSearches',
  recents: 'wbbt:recents',
};

interface Ctx {
  ready: boolean;
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
  theme: Theme;
  t: (k: TKey) => string;
  n: (v: string | number) => string;
  time: (min: number | null | undefined) => string;
  /** the stop's name; places that share a name get "(district)" or "(district, PIN)" appended */
  stopName: (s: (Pick<Stop, 'name' | 'name_bn'> & Partial<Pick<Stop, 'district' | 'pincode'>>) | null | undefined) => string;
  stopNameById: (id: string | undefined | null) => string;
  /** a place or route name coming from the server in English, shown in the chosen language */
  place: (name: string | null | undefined) => string;
  routeLabel: (r: { name?: string | null; name_bn?: string | null; route_name?: string | null; route_name_bn?: string | null }) => string;
  /** the bus's name; when the timetable has none: "<operator> Bus" */
  busLabel: (b: { bus_name?: string | null; operator?: string | null }) => string;
  districtName: (d: string | null | undefined) => string;
  config: AppConfig;
  stops: Stop[];
  stopMap: Map<string, Stop>;
  routes: RouteSummary[];
  dataStale: boolean;
  dataError: string | null;
  loadingData: boolean;
  reload: () => Promise<void>;
  // search selection shared by home + picker
  fromId: string | null;
  toId: string | null;
  setFromId: (id: string | null) => void;
  setToId: (id: string | null) => void;
  // saved
  savedTrips: SavedTrip[];
  toggleSavedTrip: (t: SavedTrip) => void;
  isTripSaved: (id: string) => boolean;
  savedSearches: SearchPair[];
  toggleSavedSearch: (p: SearchPair) => void;
  isSearchSaved: (p: SearchPair) => boolean;
  recents: SearchPair[];
  addRecent: (p: SearchPair) => void;
  clearRecents: () => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [stops, setStops] = useState<Stop[]>([]);
  const [routes, setRoutes] = useState<RouteSummary[]>([]);
  const [dataStale, setDataStale] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [fromId, setFromId] = useState<string | null>(null);
  const [toId, setToId] = useState<string | null>(null);
  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>([]);
  const [savedSearches, setSavedSearches] = useState<SearchPair[]>([]);
  const [recents, setRecents] = useState<SearchPair[]>([]);
  const lastConfigFetch = useRef(0);

  const loadData = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);
    try {
      const cfg = await fetchConfig();
      setConfig(cfg.data);
      lastConfigFetch.current = Date.now();
      const [s, r] = await Promise.all([
        fetchStops(cfg.data.data_version),
        fetchRoutes(cfg.data.data_version),
      ]);
      setStops(s.data);
      setRoutes(r.data);
      setDataStale(cfg.stale || s.stale || r.stale);
    } catch (e) {
      setDataError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingData(false);
    }
  }, []);

  // initial boot: load persisted state, then data
  useEffect(() => {
    let alive = true;
    (async () => {
      const [st, sv, ss, rc] = await Promise.all([
        getJSON<Settings>(K.settings),
        getJSON<SavedTrip[]>(K.savedTrips),
        getJSON<SearchPair[]>(K.savedSearches),
        getJSON<SearchPair[]>(K.recents),
      ]);
      if (!alive) return;
      if (st) setSettings({ ...DEFAULT_SETTINGS, ...st });
      if (sv) setSavedTrips(sv);
      if (ss) setSavedSearches(ss);
      if (rc) setRecents(rc);
      setReady(true);
      await loadData();
    })();
    return () => {
      alive = false;
    };
  }, [loadData]);

  // refresh when app returns to foreground (at most every 5 minutes)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && Date.now() - lastConfigFetch.current > 5 * 60 * 1000) void loadData();
    });
    return () => sub.remove();
  }, [loadData]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void setJSON(K.settings, next);
      return next;
    });
  }, []);

  const dark = settings.themeMode === 'system' ? system === 'dark' : settings.themeMode === 'dark';
  const theme = dark ? darkTheme : lightTheme;
  const lang = settings.lang;
  const stopLang: Lang = settings.stopLang ?? 'bn';

  const stopMap = useMemo(() => new Map(stops.map((s) => [s.id, s])), [stops]);

  const t = useCallback((k: TKey) => dictionaries[lang][k] ?? k, [lang]);
  const n = useCallback(
    (v: string | number) => {
      const out = localDigits(v, lang);
      // durations ("1h 40m") and distances ("33 km") read naturally in Bengali
      return lang === 'bn' ? out.replace(/([০-৯])h/g, '$1 ঘ.').replace(/([০-৯])m\b/g, '$1 মি.').replace(/ km\b/g, ' কিমি') : out;
    },
    [lang],
  );
  const time = useCallback(
    (min: number | null | undefined) => {
      const s = fmtTime(min, settings.use24);
      return lang === 'bn' ? localDigits(s, 'bn') : s;
    },
    [settings.use24, lang],
  );
  // names used by more than one stop -> how to tell those stops apart ('district' or 'pin')
  const sharedNames = useMemo(() => {
    const groups = new Map<string, Stop[]>();
    for (const s of stops) {
      const k = s.name.trim().toLowerCase();
      groups.set(k, [...(groups.get(k) ?? []), s]);
    }
    const m = new Map<string, 'district' | 'pin'>();
    for (const [k, g] of groups) {
      if (g.length < 2) continue;
      const districts = new Set(g.map((s) => (s.district ?? '').toLowerCase()));
      m.set(k, districts.size === g.length ? 'district' : 'pin');
    }
    return m;
  }, [stops]);
  const stopName = useCallback(
    (s: (Pick<Stop, 'name' | 'name_bn'> & Partial<Pick<Stop, 'district' | 'pincode'>>) | null | undefined) => {
      if (!s) return '';
      const bn = s.name_bn || BN_NAMES[s.name];
      const base = stopLang === 'bn' && bn ? bn : s.name;
      const how = sharedNames.get(s.name.trim().toLowerCase());
      if (!how) return base;
      const d = !s.district ? '' : stopLang === 'bn' ? (DISTRICT_BN[s.district] ?? s.district) : s.district;
      const pin = s.pincode ? (stopLang === 'bn' ? localDigits(s.pincode, 'bn') : s.pincode) : '';
      const extra = (how === 'pin' ? [d, pin] : [d || pin]).filter(Boolean).join(', ');
      return extra ? `${base} (${extra})` : base;
    },
    [stopLang, sharedNames],
  );
  const stopNameById = useCallback(
    (id: string | undefined | null) => (id ? stopName(stopMap.get(id)) : ''),
    [stopMap, stopName],
  );

  const bnByName = useMemo(() => {
    // the bundled transliterations first, then the database's own Bengali names (which win)
    const m = new Map<string, string>(Object.entries(BN_NAMES).map(([en, bn]) => [en.toLowerCase(), bn]));
    for (const s of stops) if (s.name_bn) m.set(s.name.toLowerCase(), s.name_bn);
    return m;
  }, [stops]);
  const placeIn = useCallback(
    (name: string | null | undefined, inLang: Lang) => {
      if (!name) return '';
      if (inLang !== 'bn') return name;
      const whole = bnByName.get(name.toLowerCase());
      if (whole) return whole;
      // composite names such as "Bankura – Medinipur (via Taldangra, Simlapal)"
      return name
        .split(/( – | \(via |, |\)$)/)
        .map((part) => (part === ' (via ' ? ' (ভায়া ' : (bnByName.get(part.toLowerCase()) ?? part)))
        .join('');
    },
    [bnByName],
  );
  const place = useCallback((name: string | null | undefined) => placeIn(name, stopLang), [placeIn, stopLang]);
  const routeLabel = useCallback(
    (r: { name?: string | null; name_bn?: string | null; route_name?: string | null; route_name_bn?: string | null }) => {
      const en = r.name ?? r.route_name ?? '';
      const bn = r.name_bn ?? r.route_name_bn;
      return lang === 'bn' ? bn || placeIn(en, 'bn') : en;
    },
    [lang, placeIn],
  );
  const busLabel = useCallback(
    (b: { bus_name?: string | null; operator?: string | null }) => {
      const name = (b.bus_name ?? '').trim();
      if (name) return name;
      const word = lang === 'bn' ? 'বাস' : 'Bus';
      const op = (b.operator ?? '').trim();
      return op ? `${op} ${word}` : word;
    },
    [lang],
  );
  const districtName = useCallback((d: string | null | undefined) => (!d ? '' : lang === 'bn' ? (DISTRICT_BN[d] ?? d) : d), [lang]);

  const toggleSavedTrip = useCallback((trip: SavedTrip) => {
    setSavedTrips((prev) => {
      const exists = prev.some((p) => p.trip_id === trip.trip_id);
      const next = exists ? prev.filter((p) => p.trip_id !== trip.trip_id) : [trip, ...prev].slice(0, 100);
      void setJSON(K.savedTrips, next);
      return next;
    });
  }, []);
  const isTripSaved = useCallback((id: string) => savedTrips.some((p) => p.trip_id === id), [savedTrips]);

  const samePair = (a: SearchPair, b: SearchPair) => a.from === b.from && a.to === b.to;
  const toggleSavedSearch = useCallback((p: SearchPair) => {
    setSavedSearches((prev) => {
      const exists = prev.some((x) => samePair(x, p));
      const next = exists ? prev.filter((x) => !samePair(x, p)) : [p, ...prev].slice(0, 50);
      void setJSON(K.savedSearches, next);
      return next;
    });
  }, []);
  const isSearchSaved = useCallback((p: SearchPair) => savedSearches.some((x) => samePair(x, p)), [savedSearches]);

  const addRecent = useCallback((p: SearchPair) => {
    setRecents((prev) => {
      const next = [p, ...prev.filter((x) => !samePair(x, p))].slice(0, 8);
      void setJSON(K.recents, next);
      return next;
    });
  }, []);
  const clearRecents = useCallback(() => {
    setRecents([]);
    void setJSON(K.recents, []);
  }, []);

  const value: Ctx = {
    ready, settings, updateSettings, theme, t, n, time, stopName, stopNameById, place, routeLabel, busLabel, districtName,
    config, stops, stopMap, routes, dataStale, dataError, loadingData, reload: loadData,
    fromId, toId, setFromId, setToId,
    savedTrips, toggleSavedTrip, isTripSaved, savedSearches, toggleSavedSearch, isSearchSaved,
    recents, addRecent, clearRecents,
  };

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
