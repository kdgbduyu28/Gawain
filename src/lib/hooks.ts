import { useEffect, useState, useSyncExternalStore } from 'react';
import { useHome } from '../store/useHome';

/** The current time, refreshed every `ms` (default: each minute) so due labels and gaps stay current. */
export function useNow(ms = 60_000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

type Persisted = { persist: { hasHydrated: () => boolean; onFinishHydration: (f: () => void) => () => void } };

/**
 * True once saved data has loaded, so first-run checks don't fire on an empty store and forms
 * opened from an address or a reload start from what's saved.
 */
export function useHydrated(store: Persisted = useHome): boolean {
  return useSyncExternalStore(store.persist.onFinishHydration, store.persist.hasHydrated, store.persist.hasHydrated);
}

/** Whether any of a form's values changed since it opened. */
export function useDirty(...values: unknown[]): boolean {
  const now = JSON.stringify(values);
  const [first] = useState(now);
  return now !== first;
}
