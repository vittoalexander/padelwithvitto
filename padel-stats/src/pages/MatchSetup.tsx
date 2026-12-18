import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CATEGORIES, COURT_SPEEDS, LEVELS, LEVEL_HINT, MATCH_TYPES, OUTSIDE_PLAY, SOURCES, TIMES_OF_DAY } from '../lib/catalog';
import { DEUCE_RULES, FORMATS, type DeuceRule, type FormatId, type Team } from '../lib/engine';
import { addToTeam, createMatch, savePlayer, saveTeam } from '../lib/repo';
import { useLookups, type LookupData } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { nowIso, uuid } from '../lib/ids';
import { Modal, Segmented, useToast } from '../components/ui';
import type { Category, MatchRow, MatchType, PlayerRow, Source } from '../lib/types';

interface Required {
  type: MatchType | null;
  category: Category | null;
  level: number | null;
  source: Source | null;
  format: FormatId;
  deuce_rule: DeuceRule;
  team_a_id: string;
  team_b_id: string;
  a_left_id: string;
  a_right_id: string;
  b_left_id: string;
  b_right_id: string;
  tagger_name: string;
}

interface Optional {
  video_url: string;
  tournament: string;
  round: string;
  venue: string;
  court: string;
  indoor: boolean | null;
  outside_play: string | null;
  ball_brand: string;
  new_balls: boolean | null;
  court_speed: MatchRow['court_speed'];
  time_of_day: MatchRow['time_of_day'];
  notes: string;
}

const LAST_KEY = 'ps.lastSetup';
const EMPTY_OPT: Optional = {
  video_url: '',
  tournament: '',
  round: '',
  venue: '',
  court: '',
  indoor: null,
  outside_play: null,
  ball_brand: '',
  new_balls: null,
  court_speed: null,
  time_of_day: null,
  notes: '',
};

function loadLast(): Partial<Required> {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) || '{}');
  } catch {
    return {};
  }
}

const nz = (s: string) => (s.trim() ? s.trim() : null);

function YesNo({ value, onChange }: { value: boolean | null; onChange: (v: boolean | null) => void }) {
  return (
    <Segmented
      value={value === null ? 'unset' : value ? 'yes' : 'no'}
      options={[
        { id: 'yes', label: 'Yes' },
        { id: 'no', label: 'No' },
      ]}
      onChange={(v) => onChange(v === (value === null ? 'unset' : value ? 'yes' : 'no') ? null : v === 'yes')}
    />
  );
}

function PlayerSelect({
  lk,
  teamId,
  value,
  onChange,
  testid,
}: {
  lk: LookupData;
  teamId: string;
  value: string;
  onChange: (id: string) => void;
  testid: string;
}) {
  const mine = teamId ? lk.playersOfTeam(teamId) : [];
  const mineIds = new Set(mine.map((p) => p.id));
  const others = lk.players.filter((p) => !mineIds.has(p.id));
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid}>
      <option value="">Pick a player</option>
      {mine.length > 0 && (
        <optgroup label="This team">
          {mine.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </optgroup>
      )}
      {others.length > 0 && (
        <optgroup label="Other players">
          {others.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}

export default function MatchSetup() {
  const lk = useLookups();
  const nav = useNavigate();
  const toast = useToast();
  const { profile } = useAuth();
  const [r, setR] = useState<Required>(() => {
    const last = loadLast();
    return {
      type: last.type ?? null,
      category: last.category ?? null,
      level: last.level ?? null,
      source: last.source ?? null,
      format: last.format ?? 'bo3',
      deuce_rule: last.deuce_rule ?? 'golden',
      team_a_id: last.team_a_id ?? '',
      team_b_id: last.team_b_id ?? '',
      a_left_id: last.a_left_id ?? '',
      a_right_id: last.a_right_id ?? '',
      b_left_id: last.b_left_id ?? '',
      b_right_id: last.b_right_id ?? '',
      tagger_name: profile?.full_name ?? '',
    };
  });
  const [o, setO] = useState<Optional>(EMPTY_OPT);
  const [newTeamFor, setNewTeamFor] = useState<Team | null>(null);
  const [newPlayerFor, setNewPlayerFor] = useState<{ team: Team; side: 'left' | 'right' } | null>(null);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  // Drop remembered ids that no longer exist on this device.
  const valid = (id: string, kind: 'team' | 'player') => (id && (kind === 'team' ? lk.teamById.has(id) : lk.playerById.has(id)) ? id : '');
  const cur: Required = lk.ready
    ? {
        ...r,
        team_a_id: valid(r.team_a_id, 'team'),
        team_b_id: valid(r.team_b_id, 'team'),
        a_left_id: valid(r.a_left_id, 'player'),
        a_right_id: valid(r.a_right_id, 'player'),
        b_left_id: valid(r.b_left_id, 'player'),
        b_right_id: valid(r.b_right_id, 'player'),
      }
    : r;

  const pickTeam = (t: Team, teamId: string) => {
    const roster = teamId ? lk.playersOfTeam(teamId) : [];
    const left = roster.find((p) => p.preferred_side === 'left') ?? roster[0];
    const right = roster.find((p) => p !== left && p.preferred_side !== 'left') ?? roster.find((p) => p !== left);
    if (t === 'A') setR({ ...cur, team_a_id: teamId, a_left_id: left?.id ?? '', a_right_id: right?.id ?? '' });
    else setR({ ...cur, team_b_id: teamId, b_left_id: left?.id ?? '', b_right_id: right?.id ?? '' });
  };

  const missing = useMemo(() => {
    const m: string[] = [];
    if (!cur.team_a_id) m.push('Team A');
    if (!cur.team_b_id) m.push('Team B');
    if (cur.team_a_id && cur.team_a_id === cur.team_b_id) m.push('two different teams');
    const ps = [cur.a_left_id, cur.a_right_id, cur.b_left_id, cur.b_right_id];
    if (ps.some((p) => !p)) m.push('all 4 players');
    else if (new Set(ps).size < 4) m.push('4 different players');
    if (!cur.type) m.push('match type');
    if (!cur.category) m.push('category');
    if (!cur.level) m.push('level');
    if (!cur.source) m.push('source');
    if (!cur.tagger_name.trim()) m.push('tagger');
    return m;
  }, [cur]);

  const submit = async () => {
    setTried(true);
    if (missing.length || !profile) return;
    setSaving(true);
    const m: MatchRow = {
      id: uuid(),
      type: cur.type!,
      category: cur.category!,
      level: cur.level!,
      format: cur.format,
      deuce_rule: cur.deuce_rule,
      source: cur.source!,
      video_url: cur.source !== 'live' ? nz(o.video_url) : null,
      tagger_id: profile.id,
      tagger_name: cur.tagger_name.trim(),
      team_a_id: cur.team_a_id,
      team_b_id: cur.team_b_id,
      a_left_id: cur.a_left_id,
      a_right_id: cur.a_right_id,
      b_left_id: cur.b_left_id,
      b_right_id: cur.b_right_id,
      server_order: null,
      server_changes: [],
      status: 'setup',
      winner_team: null,
      score_summary: null,
      tournament: nz(o.tournament),
      round: nz(o.round),
      venue: nz(o.venue),
      court: nz(o.court),
      indoor: o.indoor,
      outside_play: o.outside_play,
      ball_brand: nz(o.ball_brand),
      new_balls: o.new_balls,
      court_speed: o.court_speed,
      time_of_day: o.time_of_day,
      notes: nz(o.notes),
      started_at: null,
      ended_at: null,
      created_at: nowIso(),
    };
    try {
      await createMatch(m);
      const { tagger_name: _drop, ...remember } = cur;
      void _drop;
      localStorage.setItem(LAST_KEY, JSON.stringify(remember));
      nav(`/match/${m.id}/servers`);
    } catch (e) {
      toast(`Not saved: ${(e as Error).message}`);
      setSaving(false);
    }
  };

  const teamCol = (t: Team) => {
    const teamId = t === 'A' ? cur.team_a_id : cur.team_b_id;
    const left = t === 'A' ? cur.a_left_id : cur.b_left_id;
    const right = t === 'A' ? cur.a_right_id : cur.b_right_id;
    const set = (side: 'left' | 'right', id: string) =>
      setR({ ...cur, [t === 'A' ? (side === 'left' ? 'a_left_id' : 'a_right_id') : side === 'left' ? 'b_left_id' : 'b_right_id']: id });
    const k = t.toLowerCase();
    return (
      <div className={`team-col ${t === 'B' ? 'b' : ''}`}>
        <h3>
          <i className={`sw ${k}`} style={{ width: 12, height: 12, borderRadius: 3, display: 'inline-block' }} />
          Team {t} <span className="small muted">({t === 'A' ? 'top of the court screen' : 'bottom of the court screen'})</span>
        </h3>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <select value={teamId} onChange={(e) => pickTeam(t, e.target.value)} data-testid={`team-${k}`} aria-label={`Team ${t}`}>
            <option value="">Pick a team</option>
            {lk.teams.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn small" onClick={() => setNewTeamFor(t)}>
            + Team
          </button>
        </div>
        {(['left', 'right'] as const).map((side) => (
          <label className="field" key={side}>
            <span className="req">{side === 'left' ? 'Left player' : 'Right player'}</span>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <PlayerSelect lk={lk} teamId={teamId} value={side === 'left' ? left : right} onChange={(id) => set(side, id)} testid={`${k}-${side}`} />
              <button type="button" className="btn small" onClick={() => setNewPlayerFor({ team: t, side })}>
                + Player
              </button>
            </div>
          </label>
        ))}
        {left && right && (
          <button
            type="button"
            className="btn small ghost"
            onClick={() => setR({ ...cur, ...(t === 'A' ? { a_left_id: right, a_right_id: left } : { b_left_id: right, b_right_id: left }) })}
          >
            ⇄ Swap sides
          </button>
        )}
      </div>
    );
  };

  if (!lk.ready) return <div className="page muted">Loading roster…</div>;

  return (
    <div className="page">
      <div className="page-head">
        <h1>New match</h1>
      </div>
      <p className="subtitle">Required: teams and players, match type, category and level, source and tagger. Everything else can wait.</p>

      <div className="grid2">
        {teamCol('A')}
        {teamCol('B')}
      </div>

      <div className="section stack" style={{ gap: 16 }}>
        <div className="fields-grid grid2">
          <div className="stack">
            <span className="field-label req">Match type</span>
            <Segmented value={cur.type} options={MATCH_TYPES.map((t) => ({ id: t.id, label: t.label }))} onChange={(v) => setR({ ...cur, type: v })} ariaLabel="Match type" />
          </div>
          <div className="stack">
            <span className="field-label req">Source</span>
            <Segmented value={cur.source} options={SOURCES.map((s) => ({ id: s.id, label: s.label }))} onChange={(v) => setR({ ...cur, source: v })} ariaLabel="Source" />
          </div>
          <div className="stack">
            <span className="field-label req">Category</span>
            <Segmented value={cur.category} options={CATEGORIES.map((c) => ({ id: c, label: c }))} onChange={(v) => setR({ ...cur, category: v })} ariaLabel="Category" />
          </div>
          <div className="stack">
            <span className="field-label req">Level</span>
            <Segmented
              value={cur.level}
              options={LEVELS.map((l) => ({ id: l, label: String(l), sub: LEVEL_HINT[l] }))}
              onChange={(v) => setR({ ...cur, level: v })}
              ariaLabel="Level"
            />
          </div>
          <div className="stack">
            <span className="field-label req">Format</span>
            <Segmented value={cur.format} options={FORMATS.map((f) => ({ id: f.id, label: f.short }))} onChange={(v) => setR({ ...cur, format: v })} ariaLabel="Format" />
          </div>
          <div className="stack">
            <span className="field-label req">Deuce rule</span>
            <Segmented
              value={cur.deuce_rule}
              options={DEUCE_RULES.map((d) => ({ id: d.id, label: d.label }))}
              onChange={(v) => setR({ ...cur, deuce_rule: v })}
              ariaLabel="Deuce rule"
            />
            <span className="small muted">{DEUCE_RULES.find((d) => d.id === cur.deuce_rule)?.hint}</span>
          </div>
          <label className="field">
            <span className="req">Tagger</span>
            <input type="text" value={cur.tagger_name} onChange={(e) => setR({ ...cur, tagger_name: e.target.value })} data-testid="tagger" />
          </label>
          {cur.source && cur.source !== 'live' && (
            <label className="field">
              <span>Video link</span>
              <input type="url" placeholder="https://youtube.com/…" value={o.video_url} onChange={(e) => setO({ ...o, video_url: e.target.value })} />
            </label>
          )}
        </div>

        <details className="more">
          <summary>More details (optional)</summary>
          <div className="inner">
            <label className="field">
              <span>Tournament</span>
              <input type="text" value={o.tournament} onChange={(e) => setO({ ...o, tournament: e.target.value })} />
            </label>
            <label className="field">
              <span>Round</span>
              <input type="text" placeholder="e.g. Quarter-final" value={o.round} onChange={(e) => setO({ ...o, round: e.target.value })} />
            </label>
            <label className="field">
              <span>Venue</span>
              <input type="text" placeholder="e.g. South Padel Academy" value={o.venue} onChange={(e) => setO({ ...o, venue: e.target.value })} />
            </label>
            <label className="field">
              <span>Court</span>
              <input type="text" value={o.court} onChange={(e) => setO({ ...o, court: e.target.value })} />
            </label>
            <div className="stack">
              <span className="field-label">Indoor</span>
              <YesNo value={o.indoor} onChange={(v) => setO({ ...o, indoor: v })} />
            </div>
            <div className="stack">
              <span className="field-label">Outside play</span>
              <Segmented value={o.outside_play} options={OUTSIDE_PLAY} onChange={(v) => setO({ ...o, outside_play: v === o.outside_play ? null : v })} />
            </div>
            <label className="field">
              <span>Ball brand</span>
              <input type="text" value={o.ball_brand} onChange={(e) => setO({ ...o, ball_brand: e.target.value })} />
            </label>
            <div className="stack">
              <span className="field-label">New balls</span>
              <YesNo value={o.new_balls} onChange={(v) => setO({ ...o, new_balls: v })} />
            </div>
            <div className="stack">
              <span className="field-label">Court speed</span>
              <Segmented
                value={o.court_speed}
                options={COURT_SPEEDS as { id: NonNullable<MatchRow['court_speed']>; label: string }[]}
                onChange={(v) => setO({ ...o, court_speed: v === o.court_speed ? null : v })}
              />
            </div>
            <div className="stack">
              <span className="field-label">Time of day</span>
              <Segmented
                value={o.time_of_day}
                options={TIMES_OF_DAY as { id: NonNullable<MatchRow['time_of_day']>; label: string }[]}
                onChange={(v) => setO({ ...o, time_of_day: v === o.time_of_day ? null : v })}
              />
            </div>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              <span>Notes</span>
              <textarea value={o.notes} onChange={(e) => setO({ ...o, notes: e.target.value })} />
            </label>
          </div>
        </details>
      </div>

      <div className="sticky-foot">
        <button className="btn primary" onClick={submit} disabled={saving} data-testid="setup-next">
          Next: pick servers →
        </button>
        {tried && missing.length > 0 && (
          <span className="err-msg" role="alert">
            Still needed: {missing.join(', ')}
          </span>
        )}
        {!tried && missing.length > 0 && <span className="small muted">Still needed: {missing.join(', ')}</span>}
      </div>

      {newTeamFor && (
        <NewTeamModal
          onClose={() => setNewTeamFor(null)}
          onSaved={(id) => {
            setNewTeamFor(null);
            if (newTeamFor === 'A') setR({ ...cur, team_a_id: id, a_left_id: '', a_right_id: '' });
            else setR({ ...cur, team_b_id: id, b_left_id: '', b_right_id: '' });
          }}
        />
      )}
      {newPlayerFor && (
        <NewPlayerModal
          teamId={newPlayerFor.team === 'A' ? cur.team_a_id : cur.team_b_id}
          side={newPlayerFor.side}
          onClose={() => setNewPlayerFor(null)}
          onSaved={(p) => {
            const key = newPlayerFor.team === 'A' ? (newPlayerFor.side === 'left' ? 'a_left_id' : 'a_right_id') : newPlayerFor.side === 'left' ? 'b_left_id' : 'b_right_id';
            setNewPlayerFor(null);
            setR({ ...cur, [key]: p.id });
          }}
        />
      )}
    </div>
  );
}

export function NewTeamModal({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const [name, setName] = useState('');
  const save = async () => {
    if (!name.trim()) return;
    const id = uuid();
    await saveTeam({ id, name: name.trim(), created_at: nowIso() });
    onSaved(id);
  };
  return (
    <Modal
      title="New team"
      onClose={onClose}
      footer={
        <button className="btn primary" disabled={!name.trim()} onClick={save} data-testid="save-team">
          Save team
        </button>
      }
    >
      <label className="field">
        <span>Team name</span>
        <input type="text" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      </label>
    </Modal>
  );
}

export function NewPlayerModal({
  teamId,
  side,
  onClose,
  onSaved,
}: {
  teamId: string;
  side?: 'left' | 'right';
  onClose: () => void;
  onSaved: (p: PlayerRow) => void;
}) {
  const [name, setName] = useState('');
  const [pref, setPref] = useState<'left' | 'right' | null>(side ?? null);
  const [hand, setHand] = useState<'R' | 'L' | null>('R');
  const save = async () => {
    if (!name.trim()) return;
    const p: PlayerRow = { id: uuid(), name: name.trim(), profile_id: null, hand, preferred_side: pref, created_at: nowIso() };
    await savePlayer(p);
    if (teamId) await addToTeam(teamId, p.id);
    onSaved(p);
  };
  return (
    <Modal
      title="New player"
      onClose={onClose}
      footer={
        <button className="btn primary" disabled={!name.trim()} onClick={save} data-testid="save-player">
          Save player
        </button>
      }
    >
      <div className="stack">
        <label className="field">
          <span>Name</span>
          <input type="text" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <span className="field-label">Usual side</span>
        <Segmented
          value={pref}
          options={[
            { id: 'left', label: 'Left' },
            { id: 'right', label: 'Right' },
          ]}
          onChange={setPref}
        />
        <span className="field-label">Hand</span>
        <Segmented
          value={hand}
          options={[
            { id: 'R', label: 'Right-handed' },
            { id: 'L', label: 'Left-handed' },
          ]}
          onChange={setHand}
        />
        {teamId ? <p className="small muted">Added to the team you picked.</p> : <p className="small muted">Pick a team first to add the player to it.</p>}
      </div>
    </Modal>
  );
}
