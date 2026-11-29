import React, { useState } from 'react';
import { View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';

import { useAds, type BannerPlacement } from './ads-context';

export function AdBanner({ placement }: { placement: BannerPlacement }) {
  const { isPlacementOn, bannerUnitId } = useAds();
  const [failed, setFailed] = useState(false);
  if (!bannerUnitId || failed || !isPlacementOn(placement)) return null;
  return (
    <View style={{ alignItems: 'center', marginVertical: 8 }}>
      <BannerAd
        unitId={bannerUnitId}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdFailedToLoad={() => setFailed(true)}
      />
    </View>
  );
}
