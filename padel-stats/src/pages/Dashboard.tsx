import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { CATEGORIES, LEVELS, MATCH_TYPES, sourceLabel, typeLabel } from '../lib/catalog';
import { formatInfo } from '../lib/engine';
import { matchDate, playerIdsOf } from '../lib/matchData';
import { downloadText, pointsCsv, safeFileName } from '../lib/csv';
import { fmtDate, useLookups, useStoredState } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { loadDemoData } from '../lib/demo';
import { Tile, useToast } from '../components/ui';
import type { MatchRow } from '../lib/types';

interface Filters {
  type: string;
  category: string;
  level: string;
  player: string;
}
const NO_FILTERS: Filters = { type: '', category: '', level: '', player: '' };

function StatusPill({ m }: { m: MatchRow }) {
  if (m.status === 'finished') return <span className="pill done">Finished</span>;
  if (m.status === 'live') return <span className="pill live">In progress</span>;
  return <span className="pill gold">Not started</span>;
}

export default function Dashboard() {
  const lk = useLookups();
  const toast = useToast();
  const { mode, profile } = useAuth();
  const matches = useLiveQuery(() => db.matches.toArray(), []);
  const counts = useLiveQuery(async () => {
    const keys = await db.points.orderBy('match_id').keys();
    const c: Record<string, number> = {};
    for (const k of keys) c[k as string] = (c[k as string] ?? 0) + 1;
    return c;
  }, []);
  const [f, setF] = useStoredState<Filters>('ps.filters', NO_FILTERS);
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => {
    return (matches ?? [])
      .filter(
        (m) =>
          (!f.type || m.type === f.type) &&
          (!f.category || m.category === f.category) &&
          (!f.level || String(m.level) === f.level) &&
          (!f.player || playerIdsOf(m).includes(f.player)),
      )
      .sort((a, b) => matchDate(b).localeCompare(matchDate(a)));
  }, [matches, f]);

  const csvLookups = { players: lk.playerById, teams: lk.teamById };
  const exportMatches = async (ms: MatchRow[], name: string) => {
    const ids = new Set(ms.map((m) => m.id));
    const pts = (await db.points.where('match_id').anyOf([...ids]).toArray()).filter((p) => ids.has(p.match_id));
    downloadText(`${safeFileName(name)}.csv`, pointsCsv(ms, pts, csvLookups));
  };

  if (!matches || !lk.ready) return <div className="page muted">Loading matches…</div>;
  const totalPts = list.reduce((s, m) => s + (counts?.[m.id] ?? 0), 0);
  const filtered = f.type || f.category || f.level || f.player;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Matches</h1>
        <button className="btn" disabled={!list.length} onClick={() => exportMatches(list, filtered ? 'padel-stats-filtered' : 'padel-stats-all')}>
          Export CSV
        </button>
        <Link className="btn primary" to="/new" data-testid="new-match">
          + New match
        </Link>
      </div>
      <p className="subtitle">Every tagged match on this {mode === 'local' ? 'device' : 'account'}. Hi {profile?.full_name ?? 'coach'}.</p>

      <div className="tiles">
        <Tile label="Matches" value={list.length} cap={filtered ? 'with these filters' : 'all'} />
        <Tile label="Points tagged" value={totalPts} />
        <Tile label="Live now" value={list.filter((m) => m.status === 'live').length} />
        <Tile label="Players" value={lk.players.length} />
      </div>

      <div className="filters">
        <label className="field">
          <span>Type</span>
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} data-testid="filter-type">
            <option value="">All types</option>
            {MATCH_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Category</span>
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} data-testid="filter-category">
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Level</span>
          <select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })} data-testid="filter-level">
            <option value="">All levels</option>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                Level {l}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Player</span>
          <select value={f.player} onChange={(e) => setF({ ...f, player: e.target.value })} data-testid="filter-player">
            <option value="">All players</option>
            {lk.players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {filtered && (
          <button className="btn ghost" style={{ alignSelf: 'end' }} onClick={() => setF(NO_FILTERS)}>
            Clear filters
          </button>
        )}
      </div>

      {!list.length && (
        <div className="empty stack" style={{ alignItems: 'center' }}>
          <h2>{matches.length ? 'No matches with these filters' : 'No matches yet'}</h2>
          {!matches.length && <p>Set up a match, pick the servers, then tap a player for a winner or hold for an unforced error.</p>}
          <div className="row">
            <Link className="btn primary" to="/new">
              + New match
            </Link>
            {mode === 'local' && !matches.length && (
              <button
                className="btn"
                disabled={busy}
                data-testid="load-demo"
                onClick={async () => {
                  setBusy(true);
                  const n = await loadDemoData();
                  setBusy(false);
                  toast(`Loaded ${n} demo matches`);
                }}
              >
                Load demo data
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid2" data-testid="match-list">
        {list.map((m) => {
          const fi = formatInfo(m.format);
          return (
            <div className="card match-card" key={m.id} data-testid="match-card">
              <div className="row small" style={{ gap: 6 }}>
                <b>{fmtDate(matchDate(m))}</b>
                <span className="pill">{typeLabel(m.type)}</span>
                <span className="pill">
                  {m.category} · L{m.level}
                </span>
                <span className="pill">{sourceLabel(m.source)}</span>
                <span className="right">
                  <StatusPill m={m} />
                </span>
              </div>
              <div className="teams">
                {(['A', 'B'] as const).map((t) => (
                  <div key={t}>
                    <div className="tname">
                      <i className={`sw ${t === 'A' ? 'a' : 'b'}`} />
                      {lk.teamName(t === 'A' ? m.team_a_id : m.team_b_id)}
                      {m.status === 'finished' && m.winner_team === t && <span className="pill done">Won</span>}
                    </div>
                    <div className="tplayers">
                      {lk.playerName(t === 'A' ? m.a_left_id : m.b_left_id)} · {lk.playerName(t === 'A' ? m.a_right_id : m.b_right_id)}
                    </div>
                  </div>
                ))}
              </div>
              <div className="row">
                <div className="score" style={{ fontWeight: 'bold', fontSize: 20, color: 'var(--navy)' }} data-testid="card-score">
                  {m.score_summary || '0–0'}
                </div>
                <span className="small muted">
                  {fi.short} · {counts?.[m.id] ?? 0} points
                  {m.venue ? ` · ${m.venue}` : ''}
                </span>
              </div>
              <div className="row">
                <Link className="btn small primary" to={`/match/${m.id}`}>
                  Open
                </Link>
                {m.status !== 'finished' && (
                  <Link className="btn small" to={m.server_order || m.status === 'live' ? `/match/${m.id}/live` : `/match/${m.id}/servers`}>
                    Tag points
                  </Link>
                )}
                <button className="btn small ghost" onClick={() => exportMatches([m], `${lk.teamName(m.team_a_id)} vs ${lk.teamName(m.team_b_id)} ${matchDate(m).slice(0, 10)}`)}>
                  CSV
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
