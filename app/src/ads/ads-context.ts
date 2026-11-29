import { createContext, useContext } from 'react';

export type BannerPlacement = 'home' | 'results' | 'trip' | 'stop';

export interface AdsApi {
  /** true once the SDK is initialised and ads are enabled from admin */
  ready: boolean;
  /** Count a user action; shows an interstitial every N actions (admin-controlled). */
  maybeShowInterstitial: () => void;
  bannerUnitId: string | null;
  isPlacementOn: (p: BannerPlacement) => boolean;
}

export const AdsContext = createContext<AdsApi>({
  ready: false,
  maybeShowInterstitial: () => {},
  bannerUnitId: null,
  isPlacementOn: () => false,
});

export const useAds = () => useContext(AdsContext);
