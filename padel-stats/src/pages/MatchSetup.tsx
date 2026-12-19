import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CATEGORIES, CATEGORY_TONE, COURT_SPEEDS, LEVELS, LEVEL_INFO, LEVEL_TONE, MATCH_TYPES, OUTSIDE_PLAY, SOURCES, TIMES_OF_DAY, TYPE_TONE } from '../lib/catalog';
import { DEUCE_RULES, FORMATS, type DeuceRule, type FormatId, type Team } from '../lib/engine';
import { addToTeam, createMatch, savePlayer, saveTeam } from '../lib/repo';
import { useLookups } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { nowIso, uuid } from '../lib/ids';
import { Modal, Segmented, useToast } from '../components/ui';
import { ToneDot } from '../components/pills';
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

type SlotKey = 'a_left_id' | 'a_right_id' | 'b_left_id' | 'b_right_id';
const SLOTS: { key: SlotKey; team: Team; side: 'left' | 'right' }[] = [
  { key: 'a_left_id', team: 'A', side: 'left' },
  { key: 'a_right_id', team: 'A', side: 'right' },
  { key: 'b_left_id', team: 'B', side: 'left' },
  { key: 'b_right_id', team: 'B', side: 'right' },
];
const slotName = (k: SlotKey) => {
  const sl = SLOTS.find((x) => x.key === k)!;
  return `${sl.team} ${sl.side}`;
};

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
  const [newPlayerFor, setNewPlayerFor] = useState<SlotKey | null>(null);
  const [active, setActive] = useState<SlotKey | null>(null);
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

  // Picking a team fills that side with the team's first two players not already on court.
  // The same team can be on both sides (training): the other side then gets the next two players.
  const pickTeam = (t: Team, teamId: string) => {
    const keys: SlotKey[] = t === 'A' ? ['a_left_id', 'a_right_id'] : ['b_left_id', 'b_right_id'];
    const otherIds = new Set(SLOTS.filter((x) => !keys.includes(x.key)).map((x) => cur[x.key]).filter(Boolean));
    const roster = (teamId ? lk.playersOfTeam(teamId) : []).filter((p) => !otherIds.has(p.id));
    const left = roster.find((p) => p.preferred_side === 'left') ?? roster[0];
    const right = roster.find((p) => p !== left && p.preferred_side !== 'left') ?? roster.find((p) => p !== left);
    const next = { ...cur, [t === 'A' ? 'team_a_id' : 'team_b_id']: teamId, [keys[0]]: left?.id ?? '', [keys[1]]: right?.id ?? '' };
    setR(next);
    setActive(SLOTS.find((x) => !next[x.key])?.key ?? null);
  };

  // Tap a player: they fill the highlighted spot, then the next empty spot lights up.
  const usedBy = (pid: string) => SLOTS.find((x) => cur[x.key] === pid)?.key ?? null;
  const target = active ?? SLOTS.find((x) => !cur[x.key])?.key ?? null;
  const placePlayer = (pid: string, slot: SlotKey | null = target) => {
    if (!slot || usedBy(pid)) return;
    const next = { ...cur, [slot]: pid };
    setR(next);
    setActive(SLOTS.find((x) => !next[x.key])?.key ?? null);
  };
  const clearSlot = (k: SlotKey) => {
    setR({ ...cur, [k]: '' });
    setActive(k);
  };

  const missing = useMemo(() => {
    const m: string[] = [];
    if (!cur.team_a_id) m.push('Team A');
    if (!cur.team_b_id) m.push('Team B');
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

  const teamPicker = (t: Team) => {
    const teamId = t === 'A' ? cur.team_a_id : cur.team_b_id;
    const k = t.toLowerCase();
    return (
      <div className={`team-pick ${k}`}>
        <span className="field-label req">
          <i className={`sw ${k}`} /> Team {t} <span className="small muted">· {t === 'A' ? 'top' : 'bottom'} of the tagging screen</span>
        </span>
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
      </div>
    );
  };

  const slotBtn = (k: SlotKey) => {
    const sl = SLOTS.find((x) => x.key === k)!;
    const pid = cur[k];
    const on = target === k;
    return (
      <div className={`slot ${sl.team === 'B' ? 'b' : 'a'} ${on ? 'on' : ''} ${pid ? 'filled' : ''}`} key={k}>
        <button type="button" className="slot-main" onClick={() => setActive(k)} aria-pressed={on} data-testid={`slot-${k.replace('_id', '').replace('_', '-')}`}>
          <small>{sl.side === 'left' ? 'Left' : 'Right'}</small>
          <b>{pid ? lk.playerName(pid) : on ? 'Tap a player below' : 'Empty'}</b>
        </button>
        {pid && (
          <button type="button" className="slot-x" onClick={() => clearSlot(k)} aria-label={`Clear ${slotName(k)}`}>
            ×
          </button>
        )}
      </div>
    );
  };

  // Roster chips grouped by team: the teams on court first, then other teams, then players with no team.
  const groups = (() => {
    const out: { id: string; name: string; players: PlayerRow[] }[] = [];
    const seen = new Set<string>();
    const order = [cur.team_a_id, cur.team_b_id, ...lk.teams.map((t) => t.id)].filter((x, i, a) => x && a.indexOf(x) === i);
    for (const tid of order) {
      const ps = lk.playersOfTeam(tid).filter((p) => !seen.has(p.id));
      ps.forEach((p) => seen.add(p.id));
      if (ps.length) out.push({ id: tid, name: lk.teamName(tid), players: ps });
    }
    const rest = lk.players.filter((p) => !seen.has(p.id));
    if (rest.length) out.push({ id: 'none', name: 'No team', players: rest });
    return out;
  })();

  const swapSides = (t: Team) =>
    setR({ ...cur, ...(t === 'A' ? { a_left_id: cur.a_right_id, a_right_id: cur.a_left_id } : { b_left_id: cur.b_right_id, b_right_id: cur.b_left_id }) });

  if (!lk.ready) return <div className="page muted">Loading roster…</div>;

  return (
    <div className="page">
      <div className="page-head">
        <h1>New match</h1>
      </div>
      <p className="subtitle">Required: teams and players, match type, category and level, source and tagger. Everything else can wait.</p>

      <section className="card players-card" aria-label="Teams and players">
        <div className="team-picks">
          {teamPicker('A')}
          {teamPicker('B')}
        </div>
        {cur.team_a_id && cur.team_a_id === cur.team_b_id && (
          <p className="small muted" data-testid="same-team-note">
            Same team on both sides (training): each side is named after its two players.
          </p>
        )}
        <div className="slot-court" aria-label="Players on court">
          <div className="slot-row">
            <span className="slot-team a">A</span>
            {slotBtn('a_left_id')}
            {slotBtn('a_right_id')}
            <button type="button" className="btn small ghost" onClick={() => swapSides('A')} disabled={!cur.a_left_id || !cur.a_right_id} aria-label="Swap Team A sides">
              ⇄
            </button>
          </div>
          <div className="slot-net" />
          <div className="slot-row">
            <span className="slot-team b">B</span>
            {slotBtn('b_left_id')}
            {slotBtn('b_right_id')}
            <button type="button" className="btn small ghost" onClick={() => swapSides('B')} disabled={!cur.b_left_id || !cur.b_right_id} aria-label="Swap Team B sides">
              ⇄
            </button>
          </div>
        </div>
        <p className="small muted" style={{ margin: '4px 0 8px' }}>
          {target ? `Tap a player for ${slotName(target)}. A player already on court can't be picked twice.` : 'All 4 players picked. Tap a spot to change it.'}
        </p>
        <div className="roster-pick">
          {groups.map((g) => (
            <div className="rp-group" key={g.id}>
              <span className="rp-name">{g.name}</span>
              <div className="rp-chips">
                {g.players.map((pl) => {
                  const used = usedBy(pl.id);
                  return (
                    <button
                      type="button"
                      key={pl.id}
                      className={`rp-chip ${used ? 'used' : ''}`}
                      disabled={!!used || !target}
                      onClick={() => placePlayer(pl.id)}
                      data-testid={`pick-${pl.id}`}
                      aria-label={used ? `${pl.name}, already ${slotName(used)}` : `Put ${pl.name} at ${target ? slotName(target) : ''}`}
                    >
                      {pl.name}
                      {used && <small>{slotName(used)}</small>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <button type="button" className="btn small" onClick={() => setNewPlayerFor(target ?? 'a_left_id')} disabled={!target}>
            + New player
          </button>
        </div>
      </section>

      <div className="section stack" style={{ gap: 16 }}>
        <div className="fields-grid grid2">
          <div className="stack">
            <span className="field-label req">Match type</span>
            <Segmented
              value={cur.type}
              options={MATCH_TYPES.map((t) => ({ id: t.id, label: <><ToneDot color={TYPE_TONE[t.id].fg} />{t.label}</> }))}
              onChange={(v) => setR({ ...cur, type: v })}
              ariaLabel="Match type"
            />
          </div>
          <div className="stack">
            <span className="field-label req">Source</span>
            <Segmented value={cur.source} options={SOURCES.map((s) => ({ id: s.id, label: s.label }))} onChange={(v) => setR({ ...cur, source: v })} ariaLabel="Source" />
          </div>
          <div className="stack">
            <span className="field-label req">Category</span>
            <Segmented
              value={cur.category}
              options={CATEGORIES.map((c) => ({ id: c, label: <><ToneDot color={CATEGORY_TONE[c].fg} />{c}</> }))}
              onChange={(v) => setR({ ...cur, category: v })}
              ariaLabel="Category"
            />
          </div>
          <div className="stack">
            <span className="field-label req">Level</span>
            <Segmented
              value={cur.level}
              options={LEVELS.map((l) => ({ id: l, label: <><ToneDot color={LEVEL_TONE[l].bg} />{l}</>, sub: LEVEL_INFO[l].name }))}
              onChange={(v) => setR({ ...cur, level: v })}
              ariaLabel="Level"
            />
            <span className="small muted" data-testid="level-help">
              {cur.level
                ? `Level ${cur.level}: ${LEVEL_INFO[cur.level].name}, Playtomic ${LEVEL_INFO[cur.level].range}. ${LEVEL_INFO[cur.level].desc}`
                : "Playtomic scale: the 4 players' average Playtomic level, rounded (3.6 → level 4)."}
            </span>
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
            setR({ ...cur, [newTeamFor === 'A' ? 'team_a_id' : 'team_b_id']: id });
          }}
        />
      )}
      {newPlayerFor && (
        <NewPlayerModal
          teamId={newPlayerFor.startsWith('a') ? cur.team_a_id : cur.team_b_id}
          side={newPlayerFor.includes('left') ? 'left' : 'right'}
          onClose={() => setNewPlayerFor(null)}
          onSaved={(pl) => {
            const slot = newPlayerFor;
            setNewPlayerFor(null);
            placePlayer(pl.id, slot);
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
  const toast = useToast();
  const [name, setName] = useState('');
  const [pref, setPref] = useState<'left' | 'right' | null>(side ?? null);
  const [hand, setHand] = useState<'R' | 'L' | null>('R');
  const save = async () => {
    if (!name.trim()) return;
    const p: PlayerRow = { id: uuid(), name: name.trim(), profile_id: null, hand, preferred_side: pref, goals: [], created_at: nowIso() };
    await savePlayer(p);
    if (teamId) {
      try {
        await addToTeam(teamId, p.id);
      } catch (e) {
        toast(`${p.name} saved, but not added to the team: ${(e as Error).message}`);
      }
    }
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
