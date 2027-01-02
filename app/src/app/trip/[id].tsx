import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { Linking, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdBanner } from '@/ads/ad-banner';
import { BusTypeBadge } from '@/components/bus-type-badge';
import { BrandHeader, HeaderIcon } from '@/components/screen-header';
import { computeProgress, TripTimeline } from '@/components/trip-timeline';
import { Card, ErrorState, HeartButton, OfflineBanner, PressableScale, SectionTitle, Skeleton, Txt } from '@/components/ui';
import { useFetch } from '@/hooks/use-fetch';
import { useNow } from '@/hooks/use-now';
import { fetchTrip } from '@/lib/api';
import { BUS_TYPE_LABEL, WEEKDAYS } from '@/lib/i18n';
import { palette, radius } from '@/lib/theme';
import { distanceKm, stopCoord } from '@/lib/geo';
import { estimateTimes, fillPath } from '@/lib/path';
import { fmtDuration, fmtTime, runsOn, todayWeekday } from '@/lib/time';
import { useApp } from '@/state/app-state';

export default function TripScreen() {
  const { id, from, to } = useLocalSearchParams<{ id: string; from?: string; to?: string }>();
  const { theme, t, n, time, stopName, settings, config, toggleSavedTrip, isTripSaved, routeLabel, busLabel, routes, stopMap } = useApp();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const { data: trip, error, loading, stale, refreshing, refresh, reload } = useFetch(id ?? null, () => fetchTrip(id));

  const today = trip ? runsOn(trip.days, todayWeekday()) : false;
  const progress = useMemo(() => computeProgress(trip?.stops ?? [], now), [trip, now]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <BrandHeader />
        <View style={{ padding: 16, gap: 12 }}>
          <Skeleton height={120} />
          <Skeleton height={380} />
        </View>
      </View>
    );
  }
  if (error || !trip) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <BrandHeader />
        <ErrorState onRetry={reload} />
      </View>
    );
  }

  const stops = trip.stops;
  // the full path for display: listed stops plus the places in between
  const pathStops = estimateTimes(fillPath(stops, routes, stopMap), stopCoord, distanceKm);
  const hasInferred = pathStops.length > stops.length;
  const hasEstimates = pathStops.some((s) => s.est_min != null);
  const fromStop = stops.find((s) => s.stop.id === from);
  const toStop = stops.find((s) => s.stop.id === to);
  const a = fromStop ?? stops[0];
  const b = toStop ?? stops[stops.length - 1];
  const depA = a ? a.dep_min ?? a.arr_min ?? null : null;
  const arrB = b ? b.arr_min ?? b.dep_min ?? null : null;
  const saved = isTripSaved(trip.id);
  const routeName = routeLabel(trip);

  const status = progress.state === 'unknown'
    ? { label: t('timeUnknown'), color: theme.textDim, icon: 'help-circle-outline' as const }
    : !today
    ? { label: t('notToday'), color: theme.textDim, icon: 'calendar-outline' as const }
    : progress.state === 'before'
      ? { label: t('notStarted'), color: theme.primary, icon: 'hourglass-outline' as const }
      : progress.state === 'after'
        ? { label: t('reached'), color: theme.successText, icon: 'checkmark-circle' as const }
        : { label: t('onTheWay'), color: theme.dark ? '#FF8FB6' : '#D81B66', icon: 'navigate' as const };

  const daysLabel =
    !trip.days.length || trip.days.length === 7
      ? t('daysAll')
      : trip.days
          .slice()
          .sort()
          .map((d) => WEEKDAYS[settings.lang][d])
          .join(', ');

  const onShare = async () => {
    const lines = stops.map((s) => `${fmtTime(s.dep_min ?? s.arr_min, settings.use24)}  ${s.stop.name}`);
    const msg = `🚌 ${trip.bus_name ?? ''} (${trip.route_name})\n${lines.join('\n')}\n\n${config.share_text ?? 'Bus Asche'}`;
    try {
      await Share.share({ message: msg });
    } catch {}
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#6C4CF1" />}>
        <BrandHeader
            right={
              <>
                <HeartButton
                  active={saved}
                  label={saved ? t('savedTxt') : t('save')}
                  onToggle={() =>
                    toggleSavedTrip({
                      trip_id: trip.id,
                      bus_name: trip.bus_name,
                      route_name: trip.route_name,
                      bus_type: trip.bus_type,
                      from_id: fromStop?.stop.id,
                      to_id: toStop?.stop.id,
                      dep_min: depA ?? undefined,
                      arr_min: arrB ?? undefined,
                    })
                  }
                />
                <HeaderIcon icon="share-social-outline" label={t('share')} onPress={onShare} />
              </>
            }>
          <Animated.View entering={FadeInDown.duration(220)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <BusTypeBadge type={trip.bus_type} />
              <Txt variant="caption" dim numberOfLines={3} style={{ flexShrink: 1 }}>
                {daysLabel}
              </Txt>
            </View>
            <Txt variant="display" style={{ marginTop: 8 }} numberOfLines={2}>
              {busLabel(trip)}
            </Txt>
            <PressableScale onPress={() => router.push({ pathname: '/route/[id]', params: { id: trip.route_id } })}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                <Ionicons name="git-branch-outline" size={14} color={theme.textDim} />
                <Txt variant="label" dim>
                  {routeName}
                </Txt>
                <Ionicons name="chevron-forward" size={14} color={theme.textDim} />
              </View>
            </PressableScale>
            {/* the two things people ask for first: the vehicle number and a number to call */}
            {trip.bus_number || trip.contact_phone ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 12 }}>
                {trip.bus_number ? (
                  <View style={[styles.plate, { borderColor: theme.text }]}>
                    <Txt variant="mono" style={{ fontSize: 15, letterSpacing: 1 }}>
                      {trip.bus_number}
                    </Txt>
                  </View>
                ) : null}
                {trip.contact_phone ? (
                  <PressableScale
                    onPress={() => void Linking.openURL(`tel:${trip.contact_phone}`).catch(() => {})}
                    accessibilityRole="button"
                    style={[styles.callBtn, { backgroundColor: theme.primary }]}>
                    <Ionicons name="call" size={16} color="#fff" />
                    <Txt variant="label" color="#fff">
                      {t('call')} {trip.contact_phone}
                    </Txt>
                  </PressableScale>
                ) : null}
              </View>
            ) : null}
          </Animated.View>
        </BrandHeader>

        <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
          <Animated.View entering={FadeInDown.delay(100).duration(220)}>
            <Card style={{ borderRadius: radius.xl }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Txt variant="caption" dim numberOfLines={1}>
                    {stopName(a?.stop)}
                  </Txt>
                  <Txt variant="mono" style={{ fontSize: 26, lineHeight: 34 }}>
                    {time(depA)}
                  </Txt>
                </View>
                <View style={{ alignItems: 'center', paddingHorizontal: 8 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: theme.highlight, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="bus" size={18} color={theme.onHighlight} />
                  </View>
                  <Txt variant="caption" dim>
                    {depA != null && arrB != null ? n(fmtDuration(arrB - depA)) : ''}
                  </Txt>
                </View>
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  <Txt variant="caption" dim numberOfLines={1}>
                    {stopName(b?.stop)}
                  </Txt>
                  <Txt variant="mono" style={{ fontSize: 26, lineHeight: 34 }}>
                    {time(arrB)}
                  </Txt>
                </View>
              </View>
              {today && progress.state === 'running' && stops.length > 1 ? (
                <View style={[styles.track, { backgroundColor: theme.cardAlt }]}>
                  <View style={[styles.trackFill, { backgroundColor: theme.primary, width: `${Math.max(4, Math.min(100, (progress.pos / (stops.length - 1)) * 100))}%` }]} />
                </View>
              ) : null}
              <View style={[styles.status, { backgroundColor: status.color + '1A' }]}>
                <Ionicons name={status.icon} size={16} color={status.color} />
                <Txt variant="label" color={status.color}>
                  {status.label}
                </Txt>
              </View>
            </Card>
          </Animated.View>

          {stale ? <View style={{ marginTop: 12 }}><OfflineBanner /></View> : null}
          {progress.state === 'unknown' ? (
            <Txt variant="caption" dim style={{ marginTop: 12 }}>
              {t('timeUnknownHint')}
            </Txt>
          ) : null}

          <SectionTitle icon="bus" color={palette.violet} title={t('busDetails')} />
          <Card style={{ gap: 12 }}>
            <InfoRow icon="bus-outline" label={t('addBusName')} value={`${busLabel(trip)} • ${BUS_TYPE_LABEL[settings.lang][trip.bus_type] ?? trip.bus_type}`} />
            {trip.operator ? <InfoRow icon="business-outline" label={t('operator')} value={trip.operator} /> : null}
            <InfoRow icon="pricetag-outline" label={t('vehicleNo')} value={trip.bus_number || t('notAddedYet')} muted={!trip.bus_number} />
            <InfoRow icon="call-outline" label={t('contactNo')} value={trip.contact_phone || t('notAddedYet')} muted={!trip.contact_phone} />
            {!trip.bus_number || !trip.contact_phone ? (
              <PressableScale
                onPress={() =>
                  router.push({
                    pathname: '/report',
                    params: { kind: 'other', tripId: trip.id, context: `${trip.bus_name ?? ''} • ${t('vehicleNo')} / ${t('contactNo')}` },
                  })
                }
                accessibilityRole="button"
                style={[styles.action, { backgroundColor: theme.tint }]}>
                <Ionicons name="add-circle-outline" size={18} color={theme.primary} />
                <Txt variant="label" color={theme.primary}>
                  {t('sendBusDetails')}
                </Txt>
              </PressableScale>
            ) : null}
            {trip.fare != null ? <InfoRow icon="cash-outline" label={t('fare')} value={`₹${n(trip.fare)}`} /> : null}
            <InfoRow icon="location-outline" label={t('totalStops')} value={n(pathStops.length)} />
            <InfoRow icon="calendar-outline" label={t('runs')} value={daysLabel} />
            {trip.notes ? <InfoRow icon="document-text-outline" label="" value={trip.notes} /> : null}
            {trip.source ? <InfoRow icon="information-circle-outline" label="" value={trip.source} /> : null}
            {trip.contact_phone ? (
              <PressableScale
                onPress={() => void Linking.openURL(`tel:${trip.contact_phone}`).catch(() => {})}
                style={[styles.action, { backgroundColor: theme.success + '1A' }]}>
                <Ionicons name="call" size={18} color={theme.successText} />
                <Txt variant="label" color={theme.successText}>
                  {t('call')} {trip.contact_phone}
                </Txt>
              </PressableScale>
            ) : null}
          </Card>

          <SectionTitle icon="pulse" color={palette.pink} title={t('timelineFull')} />
          <Card style={{ paddingHorizontal: 6 }}>
            <TripTimeline
              stops={pathStops}
              progress={progress}
              live={today && progress.state !== 'unknown' && !hasInferred}
              fromId={fromStop?.stop.id}
              toId={toStop?.stop.id}
              onStopPress={(sid) => router.push({ pathname: '/stop/[id]', params: { id: sid } })}
            />
          </Card>
          {hasEstimates ? (
            <Txt variant="caption" dim style={{ marginTop: 8, lineHeight: 18 }}>
              ≈ {t('estimatedTimesNote')}
            </Txt>
          ) : null}
          {hasInferred ? (
            <Txt variant="caption" dim style={{ marginTop: 6, lineHeight: 18 }}>
              {t('inferredStopsNote')}
            </Txt>
          ) : null}

          <AdBanner placement="trip" />


          <PressableScale
            onPress={() =>
              router.push({
                pathname: '/report',
                params: { kind: 'timing', tripId: trip.id, context: `${trip.bus_name ?? ''} • ${trip.route_name}` },
              })
            }
            style={[styles.action, { marginTop: 12, backgroundColor: theme.warning + '1A' }]}>
            <Ionicons name="flag-outline" size={18} color={theme.warningText} />
            <Txt variant="label" color={theme.warningText}>
              {t('reportTiming')}
            </Txt>
          </PressableScale>
        </View>
      </ScrollView>
    </View>
  );
}

function InfoRow({ icon, label, value, muted }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; value: string; muted?: boolean }) {
  const { theme } = useApp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Ionicons name={icon} size={18} color={theme.primary} />
      {label ? (
        <Txt dim style={{ width: 112 }}>
          {label}
        </Txt>
      ) : null}
      <Txt variant={muted ? 'body' : 'label'} dim={muted} style={{ flex: 1 }}>
        {value}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  plate: { borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4 },
  callBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, minHeight: 40, borderRadius: 12 },
  track: { height: 6, borderRadius: 3, marginTop: 16, overflow: 'hidden' },
  trackFill: { height: 6, borderRadius: 3 },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    marginTop: 16,
  },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, borderRadius: radius.md },
});
