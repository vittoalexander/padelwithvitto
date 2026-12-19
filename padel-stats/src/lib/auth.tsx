import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { AUTH_STORAGE_KEY, supabase } from './supabase';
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

/** The sign-in saved on this device, read straight from storage, with no network call. */
function savedSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) ?? 'null');
    return s?.user?.id && s.refresh_token ? (s as Session) : null;
  } catch {
    return null;
  }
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
    // Open at once with the sign-in saved on this iPad. At a court with no signal the login token may have
    // expired, and supabase-js would keep retrying the refresh before answering; tagging must not wait for that.
    // supabase-js refreshes the token by itself once there is a connection (before the first sync call).
    const saved = savedSession();
    if (saved) {
      setSession(saved);
      loadProfile(saved);
      setReady(true);
    }
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!alive) return;
      if (data.session) {
        setSession(data.session);
        if (!saved) await loadProfile(data.session);
      } else if (!saved || !isAuthRetryableFetchError(error)) {
        // Signed out, or the saved sign-in was refused by the server (not just unreachable).
        setSession(null);
        setProfile(null);
      }
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (s) {
        setSession(s);
        loadProfile(s);
      } else if (event === 'SIGNED_OUT') {
        setSession(null);
        setProfile(null);
      }
      // No session for any other reason (offline start): keep the saved sign-in.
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
    setSession(null);
    setProfile(null);
    localStorage.removeItem('ps.lastUser');
    // 'local' ends this iPad's session only (not the coach's phone). With no signal the server cannot be
    // reached, so do not wait long for it: the saved sign-in is removed here either way.
    await Promise.race([supabase.auth.signOut({ scope: 'local' }).catch(() => undefined), new Promise((r) => setTimeout(r, 3000))]);
    localStorage.removeItem(AUTH_STORAGE_KEY);
    await clearLocalData();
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
