import React from 'react';

import { BUS_TYPE_LABEL } from '@/lib/i18n';
import { busTypeColor } from '@/lib/theme';
import { useApp } from '@/state/app-state';

import { Chip } from './ui';

export function BusTypeBadge({ type }: { type: string }) {
  const { settings } = useApp();
  return <Chip small label={BUS_TYPE_LABEL[settings.lang][type] ?? type} color={busTypeColor[type] ?? '#888'} />;
}
