import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { EmptyState } from '@/components/ui';
import { useApp } from '@/state/app-state';

export default function NotFound() {
  const { theme, t } = useApp();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center' }}>
      <EmptyState icon="compass-outline" title={t('noResults')} action={t('home')} onAction={() => router.replace('/')} />
    </View>
  );
}
