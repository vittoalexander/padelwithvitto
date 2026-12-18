import { NavLink, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { isStaff, useAuth } from '../lib/auth';
import { useSync } from '../lib/syncContext';
import { Confirm } from './ui';
import { Logo } from './Logo';

export function SyncDot({ dark = true, className = '' }: { dark?: boolean; className?: string }) {
  const { status, pending, syncNow, enabled } = useSync();
  let cls: string = status.state;
  let label: string;
  if (!enabled) {
    cls = 'disabled';
    label = 'This device only';
  } else if (status.state === 'offline') label = pending ? `Offline · ${pending} waiting` : 'Offline';
  else if (status.state === 'error') label = `Sync problem · ${pending} waiting`;
  else if (status.state === 'syncing') label = pending ? `Syncing ${pending}` : 'Syncing';
  else if (pending) {
    cls = 'pending';
    label = `${pending} to sync`;
  } else label = 'Synced';
  return (
    <button
      className={`sync ${cls} ${className}`}
      style={dark ? undefined : { background: '#eef1f6' }}
      onClick={syncNow}
      title={status.lastError ?? label}
      aria-label={`Sync status: ${label}`}
      data-testid="sync-dot"
      data-state={cls}
      data-pending={pending}
    >
      <span className="dot" />
      <span className="sync-label">{label}</span>
    </button>
  );
}

export function Nav() {
  const { profile, mode, signOut } = useAuth();
  const { pending } = useSync();
  const nav = useNavigate();
  const [ask, setAsk] = useState(false);
  const staff = isStaff(profile);
  return (
    <header className="nav">
      <NavLink to="/" className="brand">
        <Logo size={30} />
        <span>
          Padel Stats <small>by Coach Putra</small>
        </span>
      </NavLink>
      {staff && (
        <>
          <NavLink to="/" end className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
            Matches
          </NavLink>
          <NavLink to="/new" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
            New match
          </NavLink>
          <NavLink to="/roster" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
            Roster
          </NavLink>
        </>
      )}
      {profile?.role === 'admin' && mode === 'supabase' && (
        <NavLink to="/users" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
          Users
        </NavLink>
      )}
      <NavLink to="/settings" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
        Settings
      </NavLink>
      <div className="right row" style={{ gap: 10 }}>
        <SyncDot />
        <div className="who">
          {profile?.full_name}
          <br />
          <span style={{ textTransform: 'capitalize' }}>{profile?.role}</span>
        </div>
        {mode === 'supabase' && (
          <button className="btn small on-dark" onClick={() => setAsk(true)}>
            Sign out
          </button>
        )}
      </div>
      {ask && (
        <Confirm
          question="Sign out?"
          detail={
            pending
              ? `${pending} change${pending === 1 ? ' is' : 's are'} not synced yet and would be lost. Get online first.`
              : 'Data on this iPad is cleared; it is safe on the server.'
          }
          yes="Sign out"
          danger={pending > 0}
          onNo={() => setAsk(false)}
          onYes={async () => {
            setAsk(false);
            await signOut();
            nav('/');
          }}
        />
      )}
    </header>
  );
}
