import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { BrandHeader } from '@/components/screen-header';
import { EmptyState } from '@/components/ui';
import { useApp } from '@/state/app-state';

export default function NotFound() {
  const { theme, t } = useApp();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <BrandHeader />
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <EmptyState mood="question" icon="compass" title={t('noResults')} action={t('home')} onAction={() => router.replace('/')} />
      </View>
    </View>
  );
}
