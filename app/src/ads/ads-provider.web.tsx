import React from 'react';

import { AdsContext } from './ads-context';

/** AdMob is not available on web — provide a no-op implementation. */
export function AdsProvider({ children }: { children: React.ReactNode }) {
  return (
    <AdsContext.Provider
      value={{ ready: false, maybeShowInterstitial: () => {}, bannerUnitId: null, isPlacementOn: () => false }}>
      {children}
    </AdsContext.Provider>
  );
}
