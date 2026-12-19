import { useState } from 'react';
import type { Team } from '../lib/engine';
import type { MatchRow, PointRow } from '../lib/types';
import type { LookupData } from '../lib/hooks';
import { fmtPm, missDirTotals, servingContext, shotTable, type Context } from '../lib/stats';
import { setName, slotsOf } from '../lib/slots';
import { Segmented, pmClass } from './ui';

const cell = (n: number, cls: 'w' | 'e') => <td className={n ? cls : 'zero'}>{n}</td>;

export const Dot = ({ color }: { color: string }) => (
  <i className="pdot" style={{ ['--c' as string]: color }} aria-hidden="true" />
);

/** Shots per player: winners, errors, plus-minus and miss direction, with player, serve/return and set filters. */
export function StatsPanel({
  match,
  rows,
  lk,
  teamName,
  setNo: fixedSet,
}: {
  match: MatchRow;
  rows: PointRow[];
  lk: LookupData;
  teamName: Record<Team, string>;
  /** When given, the set comes from the page's period toggle and this panel shows no set filter. */
  setNo?: number;
}) {
  const [who, setWho] = useState<string>('all');
  const [ctx, setCtx] = useState<Context | 'pressure'>('all');
  const [ownSet, setSetNo] = useState<number>(0); // 0 = every set
  const setNo = fixedSet ?? ownSet;
  const slots = slotsOf(match);
  const sets = [...new Set(rows.map((p) => p.set_no))].sort((a, b) => a - b);

  const statPts = rows.filter(
    (p) => (who === 'all' || p.player_id === who) && (ctx === 'all' || (ctx === 'pressure' ? !!p.is_pressure : servingContext(match, p) === ctx)) && (!setNo || p.set_no === setNo),
  );
  const shots = shotTable(statPts);
  const dirs = missDirTotals(statPts);
  const sum = statPts.reduce(
    (a, p) => {
      if (p.outcome === 'winner') a.w++;
      else a.e++;
      return a;
    },
    { w: 0, e: 0 },
  );
  const scope = [who !== 'all' ? lk.playerName(who) : '', setNo ? setName(match, setNo) : '', ctx === 'serve' ? 'serving' : ctx === 'return' ? 'returning' : ctx === 'pressure' ? 'pressure points' : ''].filter(Boolean).join(' · ');

  return (
    <>
      <div className="filter-row">
        <Segmented
          value={who}
          options={[
            { id: 'all', label: 'All players' },
            ...slots.map((s) => ({
              id: s.id,
              label: (
                <>
                  <Dot color={s.color} />
                  {lk.playerName(s.id)}
                </>
              ),
              sub: teamName[s.team],
            })),
          ]}
          onChange={setWho}
          ariaLabel="Player"
        />
      </div>
      <div className="filter-row">
        {fixedSet === undefined && sets.length > 1 && (
          <Segmented
            value={setNo}
            options={[{ id: 0, label: 'All sets' }, ...sets.map((n) => ({ id: n, label: setName(match, n) }))]}
            onChange={setSetNo}
            ariaLabel="Set"
          />
        )}
        <Segmented
          value={ctx}
          options={[
            { id: 'all', label: 'All points' },
            { id: 'serve', label: 'Serving' },
            { id: 'return', label: 'Returning' },
            { id: 'pressure', label: 'Pressure points' },
          ]}
          onChange={setCtx}
          ariaLabel="Serve or return"
        />
      </div>
      <p className="small muted" style={{ margin: '0 0 10px' }}>
        Serving = the tagged player's team served the point.
      </p>
      <div className="bar">Shots{scope ? `: ${scope}` : ''}</div>
      <div className="box table-wrap">
        <table className="t" data-testid="stats-table">
          <thead>
            <tr>
              <th className="l">Shot</th>
              <th>Winners</th>
              <th>Errors</th>
              <th>Plus-minus</th>
              <th>Out back ↑</th>
              <th>Out left ←</th>
              <th>Out right →</th>
              <th>Net / short ↓</th>
            </tr>
          </thead>
          <tbody>
            {shots.map((s) => (
              <tr key={s.shot}>
                <td className="l">{s.label}</td>
                {cell(s.winners, 'w')}
                {cell(s.errors, 'e')}
                <td className={pmClass(s.pm)} style={{ fontWeight: 'bold' }}>
                  {fmtPm(s.pm)}
                </td>
                <td className={s.long ? '' : 'zero'}>{s.long}</td>
                <td className={s.left ? '' : 'zero'}>{s.left}</td>
                <td className={s.right ? '' : 'zero'}>{s.right}</td>
                <td className={s.net ? '' : 'zero'}>{s.net}</td>
              </tr>
            ))}
            {!shots.length && (
              <tr>
                <td colSpan={8} className="muted">
                  No points here yet.
                </td>
              </tr>
            )}
            <tr className="total">
              <td className="l">Total</td>
              <td data-testid="stats-total-w">{sum.w}</td>
              <td data-testid="stats-total-e">{sum.e}</td>
              <td className={pmClass(sum.w - sum.e)}>{fmtPm(sum.w - sum.e)}</td>
              <td>{dirs.long}</td>
              <td>{dirs.left}</td>
              <td>{dirs.right}</td>
              <td>{dirs.net}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="small muted">
        {dirs.none} error{dirs.none === 1 ? '' : 's'} without a miss direction. Winners are the last shot that won the point; errors are unforced errors only.
      </p>
    </>
  );
}
