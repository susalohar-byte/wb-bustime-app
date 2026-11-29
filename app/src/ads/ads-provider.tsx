import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import mobileAds, {
  AdEventType,
  AdsConsent,
  AppOpenAd,
  InterstitialAd,
  TestIds,
} from 'react-native-google-mobile-ads';

import { useApp } from '@/state/app-state';

import { AdsContext, type AdsApi, type BannerPlacement } from './ads-context';

const clean = (s: string | null | undefined) => (s && s.trim().startsWith('ca-app-pub-') ? s.trim() : null);

export function AdsProvider({ children }: { children: React.ReactNode }) {
  const { config, settings, ready: appReady } = useApp();
  const enabled = config.ads_enabled;
  const [sdkReady, setSdkReady] = useState(false);
  const ios = Platform.OS === 'ios';

  const bannerUnitId = __DEV__ ? TestIds.ADAPTIVE_BANNER : clean(ios ? config.banner_ios : config.banner_android);
  const interstitialId = __DEV__ ? TestIds.INTERSTITIAL : clean(ios ? config.interstitial_ios : config.interstitial_android);
  const appOpenId = __DEV__ ? TestIds.APP_OPEN : clean(ios ? config.app_open_ios : config.app_open_android);

  // ---- init SDK (with UMP consent where legally required) ----
  useEffect(() => {
    if (!enabled || sdkReady) return;
    let cancelled = false;
    (async () => {
      try {
        const consent = await AdsConsent.gatherConsent().catch(() => null);
        if (consent && !consent.canRequestAds) return;
        await mobileAds().initialize();
        if (!cancelled) setSdkReady(true);
      } catch {
        // ads are optional – never crash the app
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, sdkReady]);

  const ready = enabled && sdkReady;

  // ---- interstitial: preload & reload after close ----
  const interstitial = useRef<InterstitialAd | null>(null);
  useEffect(() => {
    if (!ready || !interstitialId) return;
    const ad = InterstitialAd.createForAdRequest(interstitialId);
    let retry: ReturnType<typeof setTimeout> | undefined;
    const offs = [
      ad.addAdEventListener(AdEventType.CLOSED, () => ad.load()),
      ad.addAdEventListener(AdEventType.ERROR, () => {
        clearTimeout(retry);
        retry = setTimeout(() => ad.load(), 45_000);
      }),
    ];
    ad.load();
    interstitial.current = ad;
    return () => {
      clearTimeout(retry);
      offs.forEach((off) => off());
      interstitial.current = null;
    };
  }, [ready, interstitialId]);

  const actions = useRef(0);
  const lastShown = useRef(0);
  const everyN = Math.max(1, config.interstitial_every_n || 3);
  const minGapMs = Math.max(0, config.interstitial_min_gap_sec ?? 60) * 1000;

  const maybeShowInterstitial = useCallback(() => {
    if (!ready) return;
    actions.current += 1;
    if (actions.current % everyN !== 0) return;
    if (Date.now() - lastShown.current < minGapMs) return;
    const ad = interstitial.current;
    if (ad?.loaded) {
      lastShown.current = Date.now();
      ad.show().catch(() => {});
    }
  }, [ready, everyN, minGapMs]);

  // ---- app open ad: once per cold start, never on first launch ----
  const appOpenDone = useRef(false);
  useEffect(() => {
    if (!ready || !appReady || appOpenDone.current) return;
    if (!config.app_open_enabled || !appOpenId || !settings.onboarded) return;
    appOpenDone.current = true;
    const ad = AppOpenAd.createForAdRequest(appOpenId);
    const startedAt = Date.now();
    const off = ad.addAdEventListener(AdEventType.LOADED, () => {
      // only show if it loaded quickly, so it never interrupts the user mid-task
      if (Date.now() - startedAt < 4500) ad.show().catch(() => {});
    });
    ad.load();
    return () => off();
  }, [ready, appReady, config.app_open_enabled, appOpenId, settings.onboarded]);

  const isPlacementOn = useCallback(
    (p: BannerPlacement) => {
      if (!ready || !bannerUnitId) return false;
      switch (p) {
        case 'home': return config.show_banner_home;
        case 'results': return config.show_banner_results;
        case 'trip': return config.show_banner_trip;
        case 'stop': return config.show_banner_stop;
      }
    },
    [ready, bannerUnitId, config.show_banner_home, config.show_banner_results, config.show_banner_trip, config.show_banner_stop],
  );

  const api = useMemo<AdsApi>(
    () => ({ ready, maybeShowInterstitial, bannerUnitId, isPlacementOn }),
    [ready, maybeShowInterstitial, bannerUnitId, isPlacementOn],
  );

  return <AdsContext.Provider value={api}>{children}</AdsContext.Provider>;
}
