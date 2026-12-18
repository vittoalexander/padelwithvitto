import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { SyncEngine, type SyncStatus } from './sync';
import { supabase, supabaseRemote } from './supabase';
import { useAuth } from './auth';

interface SyncCtx {
  status: SyncStatus;
  pending: number;
  syncNow(): void;
  enabled: boolean;
}

const Ctx = createContext<SyncCtx>({
  status: { state: 'disabled', lastError: null, lastSyncAt: null },
  pending: 0,
  syncNow: () => {},
  enabled: false,
});

export function SyncProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [engine, setEngine] = useState<SyncEngine | null>(null);
  const [status, setStatus] = useState<SyncStatus>({ state: 'disabled', lastError: null, lastSyncAt: null });
  const pending = useLiveQuery(() => db.outbox.count(), [], 0);
  const uid = session?.user.id;

  useEffect(() => {
    if (!supabase || !uid) {
      setEngine(null);
      setStatus({ state: 'disabled', lastError: null, lastSyncAt: null });
      return;
    }
    const remote = supabaseRemote(supabase);
    const e = new SyncEngine(remote, remote);
    const unsub = e.subscribe(setStatus);
    e.start();
    setEngine(e);
    return () => {
      unsub();
      e.stop();
    };
  }, [uid]);

  const value = useMemo<SyncCtx>(
    () => ({ status, pending, syncNow: () => engine?.schedule(0), enabled: !!engine }),
    [status, pending, engine],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useSync = () => useContext(Ctx);
