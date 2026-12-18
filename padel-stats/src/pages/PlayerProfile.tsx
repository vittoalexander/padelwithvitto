import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { matchDate, teamOfPlayer } from '../lib/matchData';
import { MATCH_TYPES, typeLabel } from '../lib/catalog';
import { emptyTally, addTo, fmtAvg, fmtPm, playerSets, shotTable } from '../lib/stats';
import { downloadText, pointsCsv, safeFileName } from '../lib/csv';
import { fmtDate, useLookups } from '../lib/hooks';
import { useAuth, isStaff } from '../lib/auth';
import { Segmented, Tile, pmClass } from '../components/ui';
import { SetPmChart } from '../components/charts';
import { PlayerEditor } from './Roster';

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
                          {lk.teamName(m.team_a_id)} vs {lk.teamName(m.team_b_id)}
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
                        {lk.teamName(m.team_a_id)} vs {lk.teamName(m.team_b_id)}
                      </Link>
                    </td>
                    <td>{typeLabel(m.type)}</td>
                    <td>
                      {m.category} {m.level}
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
