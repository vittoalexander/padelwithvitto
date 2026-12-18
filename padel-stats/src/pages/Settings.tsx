import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { clearLocalData, useAuth } from '../lib/auth';
import { useSync } from '../lib/syncContext';
import { supabaseUrl } from '../lib/supabase';
import { loadDemoData } from '../lib/demo';
import { Confirm, Segmented, useToast } from '../components/ui';
import { SyncDot } from '../components/Nav';
import type { Role } from '../lib/types';

declare const __BUILD_TIME__: string;

export default function Settings() {
  const { mode, profile, setLocalRole } = useAuth();
  const { status, pending, syncNow, enabled } = useSync();
  const toast = useToast();
  const failing = useLiveQuery(() => db.outbox.filter((o) => !!o.last_error).toArray(), []);
  const counts = useLiveQuery(async () => ({ matches: await db.matches.count(), points: await db.points.count() }), []);
  const [askClear, setAskClear] = useState(false);
  const [name, setName] = useState(() => localStorage.getItem('ps.localName') ?? '');

  return (
    <div className="page" style={{ maxWidth: 900 }}>
      <h1>Settings</h1>
      <p className="subtitle">Account, sync and this device.</p>

      <div className="section">
        <div className="bar">Account</div>
        <div className="box stack">
          <div>
            <b>{profile?.full_name}</b> · <span style={{ textTransform: 'capitalize' }}>{profile?.role}</span>
          </div>
          <div className="small muted">
            {mode === 'supabase' ? `Connected to ${supabaseUrl?.replace(/^https?:\/\//, '')}` : 'Device-only mode: no database is set up, data stays on this device.'}
          </div>
          {mode === 'local' && (
            <>
              <label className="field">
                <span>Your name (shown as the tagger)</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={() => {
                    localStorage.setItem('ps.localName', name.trim());
                    setLocalRole(profile?.role ?? 'admin');
                  }}
                />
              </label>
              <span className="field-label">Preview the app as</span>
              <Segmented
                value={profile?.role}
                options={(['admin', 'coach', 'player'] as Role[]).map((r) => ({ id: r, label: r[0].toUpperCase() + r.slice(1) }))}
                onChange={(r) => setLocalRole(r)}
                ariaLabel="Role preview"
              />
              <span className="small muted">On the real app the role comes from the server and a player can only read their own stats.</span>
            </>
          )}
        </div>
      </div>

      <div className="section">
        <div className="bar">Sync</div>
        <div className="box stack">
          <div className="row">
            <SyncDot dark={false} />
            {enabled && (
              <button className="btn small" onClick={syncNow}>
                Sync now
              </button>
            )}
          </div>
          <div className="small muted">
            {enabled
              ? `${pending} change${pending === 1 ? '' : 's'} waiting. Last sync: ${status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleString('en-GB') : 'not yet'}.`
              : 'Sync is off on this device.'}{' '}
            Every tag is saved on this device first, so tagging never waits for the internet.
          </div>
          {status.lastError && <div className="err-msg">Last problem: {status.lastError}</div>}
          {!!failing?.length && (
            <div className="small">
              {failing.length} change{failing.length === 1 ? '' : 's'} keep failing (oldest: {failing[0].table}, {failing[0].last_error}). They stay queued and retry.
            </div>
          )}
          <div className="small muted">
            On this device: {counts?.matches ?? 0} matches, {counts?.points ?? 0} points.
          </div>
        </div>
      </div>

      {mode === 'local' && (
        <div className="section">
          <div className="bar">Demo data</div>
          <div className="box stack">
            <p className="small muted" style={{ margin: 0 }}>
              Two teams (South Navy, South Gold), four players and four finished matches with 501 tagged points. Handy to try the stats pages.
            </p>
            <button
              className="btn"
              onClick={async () => {
                const n = await loadDemoData();
                toast(`Loaded ${n} demo matches`);
              }}
            >
              Load demo data
            </button>
          </div>
        </div>
      )}

      <div className="section">
        <div className="bar">Install on iPad</div>
        <div className="box small">
          Open the app in Safari, tap the Share button, then <b>Add to Home Screen</b>. It then opens full screen and works offline. Sign in once while online.
        </div>
      </div>

      <div className="section">
        <div className="bar">This device</div>
        <div className="box stack">
          <button className="btn danger" onClick={() => setAskClear(true)}>
            Clear data on this device
          </button>
          <div className="small muted">Version built {new Date(__BUILD_TIME__).toLocaleString('en-GB')}.</div>
        </div>
      </div>

      {askClear && (
        <Confirm
          question="Clear all data on this device?"
          detail={
            mode === 'local'
              ? 'Device-only mode: everything tagged here is deleted for good.'
              : pending
                ? `${pending} change${pending === 1 ? ' is' : 's are'} not synced yet and would be lost.`
                : 'Everything is synced. It downloads again on the next sync.'
          }
          yes="Clear"
          danger
          onNo={() => setAskClear(false)}
          onYes={async () => {
            setAskClear(false);
            await clearLocalData();
            toast('Device data cleared');
          }}
        />
      )}
    </div>
  );
}
