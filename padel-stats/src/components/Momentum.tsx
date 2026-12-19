import { other, pointWinner, type Team } from '../lib/engine';
import type { LookupData } from '../lib/hooks';
import { setName, TEAM_COLOR } from '../lib/slots';
import { errorRuns, type ErrorRun } from '../lib/stats';
import type { MatchRow, PointRow } from '../lib/types';

/** Who lost the run, in words: "Raka 3, Dimas 1". */
export const runPlayers = (r: ErrorRun, lk: LookupData) =>
  Object.entries(r.byPlayer)
    .sort((a, b) => b[1] - a[1])
    .map(([pid, n]) => `${lk.playerName(pid)} ${n}`)
    .join(', ');

/**
 * Momentum strip: one cell per point in the colour of the team that won it, one row per set.
 * A red bar under a cell marks a run of 3 or more unforced errors in a row by one team.
 */
export function MomentumStrip({ match, rows, names, lk }: { match: MatchRow; rows: PointRow[]; names: Record<Team, string>; lk: LookupData }) {
  const runs = errorRuns(rows, 3);
  const inRun = new Map<number, ErrorRun>();
  for (const r of runs) for (let n = r.from; n <= r.to; n++) inRun.set(n, r);
  const sets = [...new Set(rows.map((p) => p.set_no))].sort((a, b) => a - b);
  // Longest run of points won in a row, per team.
  const best: Record<Team, number> = { A: 0, B: 0 };
  let cur: { t: Team | null; n: number } = { t: null, n: 0 };
  for (const p of rows) {
    const w = pointWinner(p);
    cur = cur.t === w ? { t: w, n: cur.n + 1 } : { t: w, n: 1 };
    best[w] = Math.max(best[w], cur.n);
  }
  return (
    <div className="momentum" data-testid="momentum">
      <div className="legend" aria-hidden="true">
        <span>
          <i className="ms-key" style={{ background: TEAM_COLOR.A }} />
          {names.A} won the point
        </span>
        <span>
          <i className="ms-key" style={{ background: TEAM_COLOR.B }} />
          {names.B} won the point
        </span>
        <span>
          <i className="ms-key run" />3+ unforced errors in a row
        </span>
      </div>
      {sets.map((sn) => (
        <div className="ms-set" key={sn}>
          <span className="ms-label">{setName(match, sn)}</span>
          <div className="ms-cells">
            {rows
              .filter((p) => p.set_no === sn)
              .map((p) => {
                const w = pointWinner(p);
                const r = inRun.get(p.seq);
                return (
                  <i
                    key={p.client_uuid}
                    className={`ms-c ${r ? 'run' : ''}`}
                    style={{ ['--c' as string]: TEAM_COLOR[w] }}
                    title={`Point ${p.seq}: ${names[w]} won (${lk.playerName(p.player_id)} ${p.outcome === 'winner' ? 'winner' : 'unforced error'}) · ${p.score_after}`}
                  />
                );
              })}
          </div>
        </div>
      ))}
      <p className="small muted" style={{ margin: '6px 0 0' }}>
        Longest run of points won: {names.A} {best.A}, {names.B} {best.B}.
      </p>
      {runs.length > 0 ? (
        <ul className="ms-alerts" data-testid="momentum-alerts">
          {runs.map((r) => (
            <li key={r.from}>
              <b>
                {names[r.team]}: {r.count} unforced errors in a row
              </b>{' '}
              (points {r.from}–{r.to}: {runPlayers(r, lk)}), {r.count} points given to {names[other(r.team)]}.
            </li>
          ))}
        </ul>
      ) : (
        <p className="small muted" data-testid="momentum-alerts">
          No team made 3 or more unforced errors in a row here.
        </p>
      )}
    </div>
  );
}
