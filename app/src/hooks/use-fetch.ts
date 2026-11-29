import { useCallback, useEffect, useEffectEvent, useState } from 'react';

import type { Fetched } from '@/lib/api';

interface State<T> {
  resolvedFor: string | null;
  data: T | null;
  stale: boolean;
  error: string | null;
}

/**
 * Small data-fetching hook with loading / error / stale (offline) states.
 * `key` identifies the request — when it changes, data is re-fetched.
 */
export function useFetch<T>(key: string | null, fetcher: () => Promise<Fetched<T>>) {
  const [state, setState] = useState<State<T>>({ resolvedFor: null, data: null, stale: false, error: null });
  const [refreshing, setRefreshing] = useState(false);
  const [nonce, setNonce] = useState(0);
  const run = useEffectEvent(() => fetcher());

  useEffect(() => {
    if (key == null) return;
    let cancelled = false;
    run().then(
      (res) => {
        if (cancelled) return;
        setState({ resolvedFor: key, data: res.data, stale: res.stale, error: null });
        setRefreshing(false);
      },
      (e: unknown) => {
        if (cancelled) return;
        setState((s) => ({ ...s, resolvedFor: key, error: e instanceof Error ? e.message : String(e) }));
        setRefreshing(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, nonce]);

  const reload = useCallback(() => {
    setState((s) => ({ ...s, resolvedFor: null, error: null }));
    setNonce((x) => x + 1);
  }, []);
  const refresh = useCallback(() => {
    setRefreshing(true);
    setNonce((x) => x + 1);
  }, []);

  return {
    data: state.data,
    stale: state.stale,
    error: state.error,
    loading: key != null && state.resolvedFor !== key,
    refreshing,
    reload,
    refresh,
  };
}
