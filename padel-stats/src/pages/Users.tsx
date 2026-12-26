import { useState } from 'react';
import { db } from '../lib/db';
import { supabase } from '../lib/supabase';
import { savePlayer } from '../lib/repo';
import { useLookups } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { useToast } from '../components/ui';
import type { Profile, Role } from '../lib/types';

/**
 * Logins and roles (admin only, online), shown at the bottom of Roster. A login is a person who
 * can sign in; a player is someone whose stats are tagged. Linking the two lets a player sign in
 * and see their own stats only.
 */
export function LoginsSection() {
  const lk = useLookups();
  const toast = useToast();
  const { profile: me } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('profiles').select('*');
    if (error) return toast(`Could not load users: ${error.message}`);
    await db.profiles.bulkPut(data as Profile[]);
  };

  const setRole = async (p: Profile, role: Role) => {
    if (!supabase || role === p.role) return;
    setBusy(p.id);
    const { data, error } = await supabase.from('profiles').update({ role }).eq('id', p.id).select().maybeSingle();
    setBusy(null);
    if (error || !data) return toast(error ? `Not changed: ${error.message}` : 'Not changed: you need to be online and an admin');
    await db.profiles.put(data as Profile);
    toast(`${p.full_name ?? 'User'} is now ${role}`);
  };

  const link = async (p: Profile, playerId: string) => {
    for (const x of lk.players.filter((x) => x.profile_id === p.id && x.id !== playerId)) await savePlayer({ ...x, profile_id: null });
    const pl = lk.players.find((x) => x.id === playerId);
    if (pl) await savePlayer({ ...pl, profile_id: p.id });
    toast(pl ? `${p.full_name ?? 'Account'} linked to ${pl.name}` : 'Unlinked');
  };

  return (
    <div className="section" id="logins" data-testid="logins">
      <div className="row">
        <h2 className="grow">Logins and roles</h2>
        <button className="btn small" onClick={refresh}>
          Refresh
        </button>
      </div>
      <p className="subtitle">
        Everyone who can sign in. A coach tags matches and sees everything; a player sees only their own stats once their login is linked to their player.
        Add people in Supabase: Authentication → Users → Add user, with Auto Confirm User ticked. New logins start as players.
      </p>
      <div className="table-wrap">
        <table className="t">
          <thead>
            <tr>
              <th className="l">Name</th>
              <th>Role</th>
              <th className="l">Linked player</th>
            </tr>
          </thead>
          <tbody>
            {lk.profiles.map((p) => {
              const linked = lk.players.find((x) => x.profile_id === p.id);
              return (
                <tr key={p.id}>
                  <td className="l">
                    {p.full_name ?? p.id}
                    {p.id === me?.id && <span className="pill" style={{ marginLeft: 6 }}>you</span>}
                  </td>
                  <td>
                    <select value={p.role} disabled={busy === p.id || p.id === me?.id} onChange={(e) => setRole(p, e.target.value as Role)} aria-label={`Role of ${p.full_name}`}>
                      <option value="player">Player</option>
                      <option value="coach">Coach</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="l">
                    <select value={linked?.id ?? ''} onChange={(e) => link(p, e.target.value)} aria-label={`Player linked to ${p.full_name}`}>
                      <option value="">Not linked</option>
                      {lk.players.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small muted">You cannot change your own role, so there is always at least one admin.</p>
    </div>
  );
}

export default LoginsSection;
