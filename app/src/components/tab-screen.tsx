import React from 'react';
import { View } from 'react-native';

import { useApp } from '@/state/app-state';

import { BrandHeader } from './screen-header';

/** Branded header used at the top of each tab: wordmark, big title, the logo bus, optional content (search box…). */
export function TabHeader({
  title,
  subtitle,
  right,
  children,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <BrandHeader back={false} title={title} subtitle={subtitle} right={right}>
      {children}
    </BrandHeader>
  );
}

export function TabRoot({ children }: { children: React.ReactNode }) {
  const { theme } = useApp();
  return <View style={{ flex: 1, backgroundColor: theme.bg }}>{children}</View>;
}
