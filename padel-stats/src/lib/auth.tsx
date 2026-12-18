import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { db } from './db';
import type { Profile, Role } from './types';

export const LOCAL_USER_ID = '00000000-0000-4000-8000-000000000001';

interface AuthCtx {
  mode: 'local' | 'supabase';
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  signIn(email: string, password: string): Promise<string | null>;
  signOut(): Promise<void>;
  refreshProfile(): Promise<void>;
  /** Local mode only: preview the app as another role. */
  setLocalRole(r: Role): void;
}

const Ctx = createContext<AuthCtx | null>(null);

const cacheKey = (uid: string) => `ps.profile.${uid}`;

export async function clearLocalData() {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear();
  });
}

function localProfile(): Profile {
  const role = (localStorage.getItem('ps.localRole') as Role) || 'admin';
  return { id: LOCAL_USER_ID, full_name: localStorage.getItem('ps.localName') || 'Coach on this device', role };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const mode: 'local' | 'supabase' = supabase ? 'supabase' : 'local';
  const [ready, setReady] = useState(mode === 'local');
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(mode === 'local' ? localProfile() : null);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!supabase || !s) {
      setProfile(null);
      return;
    }
    const uid = s.user.id;
    const cached = localStorage.getItem(cacheKey(uid));
    if (cached) setProfile(JSON.parse(cached));
    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
      if (!error && data) {
        setProfile(data as Profile);
        localStorage.setItem(cacheKey(uid), JSON.stringify(data));
      } else if (!cached) {
        setProfile({ id: uid, full_name: s.user.email ?? null, role: 'player' });
      }
    } catch {
      /* offline: keep the cached profile */
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      await loadProfile(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (s) loadProfile(s);
      else setProfile(null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return 'Not connected to a database';
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return error.message;
    // A shared iPad: never show one person's data to the next.
    // The first sign-in on a device also clears anything tagged in device-only mode.
    const last = localStorage.getItem('ps.lastUser');
    if (last !== data.user.id) await clearLocalData();
    localStorage.setItem('ps.lastUser', data.user.id);
    return null;
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    await clearLocalData();
    localStorage.removeItem('ps.lastUser');
    setProfile(null);
  }, []);

  const setLocalRole = useCallback((r: Role) => {
    localStorage.setItem('ps.localRole', r);
    setProfile(localProfile());
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({ mode, ready, session, profile, signIn, signOut, refreshProfile: () => loadProfile(session), setLocalRole }),
    [mode, ready, session, profile, signIn, signOut, loadProfile, setLocalRole],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}

export const isStaff = (p: Profile | null) => p?.role === 'admin' || p?.role === 'coach';
