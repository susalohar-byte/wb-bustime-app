import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { stopCoord } from '@/lib/geo';
import { mapHtml } from '@/lib/map-html';
import { pathBetween, type Coord } from '@/lib/map-path';
import { useApp } from '@/state/app-state';

import { StopMap } from './stop-map';

// react-native-webview's prop types do not resolve against this React Native version; the component itself is fine.
const Web = WebView as unknown as React.ComponentType<any>;
type WebHandle = { postMessage: (data: string) => void };

/**
 * The home screen's map: a real street map with every bus stand on it. Tap a stand to choose it;
 * with both ends chosen the road between them is drawn and a bus runs along it.
 * Needs the internet for the map itself — without it (or if it fails to load) the built-in
 * drawn map of the stands is shown instead, so the screen always works.
 */
export function RealMap({
  height,
  fromId,
  toId,
  onPick,
  active = true,
  bottomInset = 38,
}: {
  height: number;
  fromId: string | null;
  toId: string | null;
  onPick: (stopId: string) => void;
  active?: boolean;
  /** px kept clear at the bottom (for whatever floats over the map there) */
  bottomInset?: number;
}) {
  const { theme, stops, routes, stopNameById } = useApp();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const web = useRef<WebHandle | null>(null);
  const frame = useRef<HTMLIFrameElement | null>(null);

  const located = useMemo(() => {
    const out: { id: string; lat: number; lng: number }[] = [];
    for (const s of stops) {
      const c = stopCoord(s);
      if (c) out.push({ id: s.id, lat: c.lat, lng: c.lng });
    }
    return out;
  }, [stops]);
  const coordOf = useMemo(() => new Map<string, Coord>(located.map((s) => [s.id, { lat: s.lat, lng: s.lng }])), [located]);
  const html = useMemo(() => (located.length ? mapHtml(located, theme.dark, bottomInset) : null), [located, theme.dark, bottomInset]);

  // web only: the page is served from a blob: address, which keeps this site's origin (an inline
  // srcdoc frame has none, and the map's tile requests then never complete)
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !html) return;
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBlobUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [html]);

  const message = useMemo(() => {
    const path = pathBetween(fromId, toId, routes, coordOf);
    return JSON.stringify({
      t: 'sel',
      from: fromId,
      to: toId,
      path: path ? path.map((c) => [c.lng, c.lat]) : null,
      fromName: stopNameById(fromId),
      toName: stopNameById(toId),
    });
  }, [fromId, toId, routes, coordOf, stopNameById]);

  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);
  const handle = (raw: unknown) => {
    try {
      const m = JSON.parse(String(raw)) as { t?: string; id?: string };
      if (m.t === 'ready') setState('ready');
      else if (m.t === 'fail') setState((s) => (s === 'ready' ? s : 'failed'));
      else if (m.t === 'pick' && m.id) onPickRef.current(m.id);
    } catch {}
  };

  // tell the page what is chosen, whenever it changes (and once the page is ready)
  useEffect(() => {
    if (state !== 'ready') return;
    if (Platform.OS === 'web') frame.current?.contentWindow?.postMessage(message, '*');
    else web.current?.postMessage(message);
  }, [message, state]);

  // no answer from the map in time (offline, blocked): use the drawn map
  useEffect(() => {
    if (state !== 'loading' || !html) return;
    const id = setTimeout(() => setState((s) => (s === 'loading' ? 'failed' : s)), 20000);
    return () => clearTimeout(id);
  }, [state, html]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const on = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow) handle(e.data);
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);

  if (state === 'failed' || !html) return <StopMap height={height} fromId={fromId} toId={toId} onPick={onPick} active={active} bottomInset={bottomInset} />;

  return (
    <View style={{ height, backgroundColor: theme.dark ? '#171332' : '#ECE8FB', overflow: 'hidden' }}>
      {Platform.OS === 'web' ? (
        blobUrl &&
        React.createElement('iframe', {
          ref: frame,
          src: blobUrl,
          title: 'map',
          style: { border: 0, width: '100%', height: '100%' },
        })
      ) : (
        <Web
          ref={web}
          source={{ html, baseUrl: 'https://localhost/' }}
          originWhitelist={['*']}
          onMessage={(e: { nativeEvent: { data: string } }) => handle(e.nativeEvent.data)}
          onError={() => setState('failed')}
          onHttpError={() => undefined}
          javaScriptEnabled
          domStorageEnabled
          nestedScrollEnabled
          overScrollMode="never"
          setSupportMultipleWindows={false}
          style={{ flex: 1, backgroundColor: 'transparent' }}
        />
      )}
    </View>
  );
}
