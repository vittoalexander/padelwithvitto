import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { matchDate, teamOfPlayer } from '../lib/matchData';
import { MATCH_TYPES } from '../lib/catalog';
import { emptyTally, addTo, fmtAvg, fmtPm, playerSets, shotTable, type SetPm } from '../lib/stats';
import { downloadText, pointsCsv, safeFileName } from '../lib/csv';
import { fmtDate, useLookups } from '../lib/hooks';
import { useAuth, isStaff } from '../lib/auth';
import { Modal, Segmented, Tile, pmClass } from '../components/ui';
import { SetPmChart } from '../components/charts';
import { CategoryPill, LevelPill, TypePill } from '../components/pills';
import { PlayerEditor } from './Roster';
import { GOAL_METRICS, goalMetric, goalProgress, personalBests } from '../lib/goals';
import { savePlayer } from '../lib/repo';
import { nowIso, uuid } from '../lib/ids';
import type { Goal, GoalMetric, MatchRow, PlayerRow, PointRow } from '../lib/types';

export default function PlayerProfile() {
  const { id = '' } = useParams();
  const lk = useLookups();
  const { profile } = useAuth();
  const player = useLiveQuery(() => db.players.get(id), [id]);
  const allMatches = useLiveQuery(() => db.matches.toArray(), []);
  const points = useLiveQuery(() => db.points.where('player_id').equals(id).toArray(), [id]);
  const [type, setType] = useState<string>('all');
  const [setsTable, setSetsTable] = useState(false);
  const [edit, setEdit] = useState(false);

  const matches = useMemo(
    () => (allMatches ?? []).filter((m) => teamOfPlayer(m, id) && (type === 'all' || m.type === type)),
    [allMatches, id, type],
  );
  const pts = useMemo(() => {
    const ids = new Set(matches.map((m) => m.id));
    return (points ?? []).filter((p) => ids.has(p.match_id));
  }, [matches, points]);
  const sets = useMemo(() => playerSets(matches, pts, id), [matches, pts, id]);

  if (player === undefined || allMatches === undefined || points === undefined || !lk.ready) return <div className="page muted">Loading player…</div>;
  if (player === null) return <div className="page">Player not found on this device (or you cannot see them).</div>;

  const total = emptyTally();
  for (const p of pts) addTo(total, p);
  const teams = lk.teamPlayers.filter((tp) => tp.player_id === id).map((tp) => lk.teamName(tp.team_id));
  const lastAvg = [...sets].reverse().find((s) => s.sma5 != null)?.sma5 ?? null;
  const perSet = sets.length ? total.pm / sets.length : null;
  const ordered = [...matches].sort((a, b) => matchDate(b).localeCompare(matchDate(a)));
  const shots = shotTable(pts);
  const bests = personalBests(id, matches, pts, sets, (m) => `${lk.sideNames(m).A} vs ${lk.sideNames(m).B}`);

  const exportCsv = () =>
    downloadText(`${safeFileName(`${player.name} points`)}.csv`, pointsCsv(matches, pts, { players: lk.playerById, teams: lk.teamById }));

  return (
    <div className="page">
      <div className="page-head">
        <h1 data-testid="player-name">{player.name}</h1>
        {isStaff(profile) && (
          <button className="btn" onClick={() => setEdit(true)}>
            Edit player
          </button>
        )}
        <button className="btn" onClick={exportCsv} disabled={!pts.length} data-testid="player-csv">
          Export CSV
        </button>
      </div>
      <p className="subtitle">
        {teams.length ? teams.join(', ') : 'No team'}
        {player.preferred_side ? ` · plays ${player.preferred_side}` : ''}
        {player.hand ? ` · ${player.hand === 'L' ? 'left' : 'right'}-handed` : ''}
      </p>

      <div className="row" style={{ marginBottom: 12 }}>
        <Segmented value={type} options={[{ id: 'all', label: 'All matches' }, ...MATCH_TYPES.map((t) => ({ id: t.id, label: t.label }))]} onChange={setType} ariaLabel="Match type" />
      </div>

      <div className="tiles">
        <Tile label="Matches" value={matches.length} />
        <Tile label="Sets" value={sets.length} />
        <Tile label="Winners" value={total.winners} />
        <Tile label="Errors" value={total.errors} />
        <Tile label="Plus-minus" value={fmtPm(total.pm)} tone={total.pm > 0 ? 'pos' : total.pm < 0 ? 'neg' : undefined} />
        <Tile label="Per set" value={perSet == null ? '–' : fmtAvg(perSet)} cap="average plus-minus" />
        <Tile label="Last 5 sets" value={<span data-testid="last-sma">{fmtAvg(lastAvg)}</span>} cap={sets.length < 5 ? 'needs 5 sets' : '5-set moving average'} />
      </div>

      <GoalsSection player={player} staff={isStaff(profile)} sets={sets} matches={matches} pts={pts} />

      <div className="section">
        <div className="bar">Personal bests</div>
        <div className="box">
          {bests.length ? (
            <div className="bests" data-testid="bests">
              {bests.map((b) => (
                <div className="best" key={b.id}>
                  <span className="b-label">{b.label}</span>
                  <b className="b-value">{b.value}</b>
                  {b.detail && (b.matchId ? <Link to={`/match/${b.matchId}`} className="small">{b.detail}</Link> : <span className="small muted">{b.detail}</span>)}
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">No matches yet.</p>
          )}
        </div>
      </div>

      <div className="section">
        <div className="bar">Plus-minus per set, with the 5-set moving average</div>
        <div className="box">
          {sets.length ? <SetPmChart rows={sets} /> : <p className="muted">No sets yet.</p>}
          <p className="small muted">
            Each bar is one set (oldest on the left). The line is the average of the last 5 sets; it starts at the 5th set.
          </p>
          <button className="btn small" onClick={() => setSetsTable(!setsTable)} data-testid="sets-table-toggle">
            {setsTable ? 'Hide table' : 'Show as a table'}
          </button>
          {setsTable && (
            <div className="table-wrap" style={{ marginTop: 10 }}>
              <table className="t" data-testid="sets-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Date</th>
                    <th className="l">Match</th>
                    <th>Set</th>
                    <th>Winners</th>
                    <th>Errors</th>
                    <th>Plus-minus</th>
                    <th>5-set average</th>
                  </tr>
                </thead>
                <tbody>
                  {sets.map((s, i) => {
                    const m = matches.find((x) => x.id === s.matchId)!;
                    return (
                      <tr key={s.key}>
                        <td>{i + 1}</td>
                        <td>{fmtDate(s.date)}</td>
                        <td className="l">
                          {lk.sideNames(m).A} vs {lk.sideNames(m).B}
                        </td>
                        <td>{s.setNo}</td>
                        <td>{s.winners}</td>
                        <td>{s.errors}</td>
                        <td className={pmClass(s.pm)}>{fmtPm(s.pm)}</td>
                        <td data-testid="sma-cell">{fmtAvg(s.sma5)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="section">
        <div className="bar">Match history</div>
        <div className="box table-wrap">
          <table className="t" data-testid="player-matches">
            <thead>
              <tr>
                <th>Date</th>
                <th className="l">Match</th>
                <th>Type</th>
                <th>Level</th>
                <th>Result</th>
                <th className="l">Score</th>
                <th>Winners</th>
                <th>Errors</th>
                <th>Plus-minus</th>
              </tr>
            </thead>
            <tbody>
              {ordered.map((m) => {
                const t = emptyTally();
                for (const p of pts) if (p.match_id === m.id) addTo(t, p);
                const mine = teamOfPlayer(m, id)!;
                const res = m.status !== 'finished' || !m.winner_team ? '–' : m.winner_team === mine ? 'Won' : 'Lost';
                return (
                  <tr key={m.id}>
                    <td>{fmtDate(matchDate(m))}</td>
                    <td className="l">
                      <Link to={`/match/${m.id}`}>
                        {lk.sideNames(m).A} vs {lk.sideNames(m).B}
                      </Link>
                    </td>
                    <td>
                      <TypePill type={m.type} />
                    </td>
                    <td>
                      <span className="match-tags">
                        <CategoryPill category={m.category} />
                        <LevelPill level={m.level} />
                      </span>
                    </td>
                    <td className={res === 'Won' ? 'w' : res === 'Lost' ? 'e' : ''}>{res}</td>
                    <td className="l">{m.score_summary}</td>
                    <td>{t.winners}</td>
                    <td>{t.errors}</td>
                    <td className={pmClass(t.pm)} style={{ fontWeight: 'bold' }}>
                      {fmtPm(t.pm)}
                    </td>
                  </tr>
                );
              })}
              {!ordered.length && (
                <tr>
                  <td colSpan={9} className="muted">
                    No matches yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="section">
        <div className="bar">Shots across these matches</div>
        <div className="box table-wrap">
          <table className="t">
            <thead>
              <tr>
                <th className="l">Shot</th>
                <th>Winners</th>
                <th>Errors</th>
                <th>Plus-minus</th>
                <th>Out back</th>
                <th>Out left</th>
                <th>Out right</th>
                <th>Net / short</th>
              </tr>
            </thead>
            <tbody>
              {shots.map((s) => (
                <tr key={s.shot}>
                  <td className="l">{s.label}</td>
                  <td className={s.winners ? 'w' : 'zero'}>{s.winners}</td>
                  <td className={s.errors ? 'e' : 'zero'}>{s.errors}</td>
                  <td className={pmClass(s.pm)}>{fmtPm(s.pm)}</td>
                  <td>{s.long}</td>
                  <td>{s.left}</td>
                  <td>{s.right}</td>
                  <td>{s.net}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {edit && <PlayerEditor player={player} onClose={() => setEdit(false)} />}
    </div>
  );
}

/** Goals a coach sets for the player, with progress over the last 5 sets (or matches). */
function GoalsSection({ player, staff, sets, matches, pts }: { player: PlayerRow; staff: boolean; sets: SetPm[]; matches: MatchRow[]; pts: PointRow[] }) {
  const [adding, setAdding] = useState(false);
  const goals = player.goals ?? [];
  const remove = async (g: Goal) => savePlayer({ ...player, goals: goals.filter((x) => x.id !== g.id) });
  if (!goals.length && !staff) return null;
  return (
    <div className="section">
      <div className="bar">Goals</div>
      <div className="box">
        {!goals.length && <p className="muted">No goals yet. Add one: for example, unforced errors per set at 3 or fewer.</p>}
        <div className="goals" data-testid="goals">
          {goals.map((g) => {
            const m = goalMetric(g.metric);
            const pr = goalProgress(g, sets, matches, pts);
            const f = (n: number) => (g.metric === 'ue_set' || g.metric === 'w_set' ? n.toFixed(1) : (n > 0 ? '+' : '') + n.toFixed(1));
            return (
              <div className={`goal ${pr.current == null ? '' : pr.met ? 'met' : 'notyet'}`} key={g.id} data-testid="goal">
                <div className="g-top">
                  <b>{m.label}</b>
                  <span className={`pill ${pr.current == null ? '' : pr.met ? 'done' : 'gold'}`}>{pr.current == null ? 'No data yet' : pr.met ? 'On target' : 'Not yet'}</span>
                </div>
                <div className="g-nums">
                  <span>
                    Target <b>{m.higher ? '≥' : '≤'} {f(g.target)}</b> {m.unit}
                  </span>
                  <span>
                    Now <b>{pr.current == null ? '–' : f(pr.current)}</b>
                    {pr.over ? ` (last ${pr.over} ${g.metric === 'pressure_pm' ? (pr.over === 1 ? 'match' : 'matches') : pr.over === 1 ? 'set' : 'sets'})` : ''}
                  </span>
                  {pr.current != null && !pr.met && <span className="muted">{pr.toGo.toFixed(1)} to go</span>}
                </div>
                {g.note && <p className="small muted" style={{ margin: '4px 0 0' }}>{g.note}</p>}
                {staff && (
                  <button className="btn small ghost" onClick={() => remove(g)} aria-label={`Remove goal ${m.label}`}>
                    Remove
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {staff && (
          <button className="btn small" onClick={() => setAdding(true)} data-testid="add-goal">
            + Goal
          </button>
        )}
      </div>
      {adding && <GoalEditor onClose={() => setAdding(false)} onSave={(g) => savePlayer({ ...player, goals: [...goals, g] }).then(() => setAdding(false))} />}
    </div>
  );
}

function GoalEditor({ onClose, onSave }: { onClose: () => void; onSave: (g: Goal) => void }) {
  const [metric, setMetric] = useState<GoalMetric>('ue_set');
  const [target, setTarget] = useState('3');
  const [note, setNote] = useState('');
  const m = goalMetric(metric);
  const n = Number(target);
  const ok = target.trim() !== '' && Number.isFinite(n);
  return (
    <Modal
      title="New goal"
      onClose={onClose}
      footer={
        <button
          className="btn primary"
          disabled={!ok}
          onClick={() => onSave({ id: uuid(), metric, target: n, note: note.trim() || null, created_at: nowIso() })}
          data-testid="save-goal"
        >
          Save goal
        </button>
      }
    >
      <div className="stack">
        <span className="field-label">What to measure</span>
        <Segmented value={metric} options={GOAL_METRICS.map((g) => ({ id: g.id, label: g.label }))} onChange={setMetric} ariaLabel="Goal metric" />
        <span className="small muted">{m.hint}</span>
        <label className="field">
          <span>
            Target ({m.higher ? 'at least' : 'at most'}, {m.unit})
          </span>
          <input type="number" step="0.5" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} data-testid="goal-target" />
        </label>
        <label className="field">
          <span>Note (optional)</span>
          <input type="text" placeholder="e.g. Fewer errors with the bandeja" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
    </Modal>
  );
}
