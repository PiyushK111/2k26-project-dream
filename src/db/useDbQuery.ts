import { useEffect, useEffectEvent, useState } from 'react';
import { create } from 'zustand';

import { useDb } from './DbContext';
import type { Db } from './types';

/** A counter that changes after every local write, so open screens read again. */
export const useDataVersion = create<{ version: number }>(() => ({ version: 0 }));

/** Call after writing to the local database. */
export function bumpData(): void {
  useDataVersion.setState((state) => ({ version: state.version + 1 }));
}

interface Result<T> {
  /** Undefined until the first read for this key has finished. */
  data: T | undefined;
  failed: boolean;
}

/**
 * Reads from the local database and reads again whenever `key` changes or
 * bumpData() is called. Put everything the query depends on into `key`.
 */
export function useDbQuery<T>(key: string, query: (db: Db) => Promise<T>): Result<T> {
  const db = useDb();
  const version = useDataVersion((state) => state.version);
  const [loaded, setLoaded] = useState<{ key: string; data: T } | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const run = useEffectEvent(() => query(db));

  useEffect(() => {
    let active = true;
    run()
      .then((data) => {
        if (!active) return;
        setLoaded({ key, data });
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [key, version]);

  return { data: loaded?.key === key ? loaded.data : undefined, failed };
}
