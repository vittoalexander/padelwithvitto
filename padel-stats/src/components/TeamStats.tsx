import { useMemo, useState } from 'react';
import type { Team } from '../lib/engine';
import type { LookupData } from '../lib/hooks';
import { setName, TEAM_COLOR } from '../lib/slots';
import { fmtPm } from '../lib/stats';
import { pct, teamStats, type Period, type Ratio, type TeamLine } from '../lib/teamStats';
import type { MatchRow, PointRow } from '../lib/types';
import { StatsPanel } from './StatsPanel';
import { CourtHeatmaps } from './Heatmap';
import { Segmented, pmClass } from './ui';

type Kind = 'ratio' | 'count' | 'pm';
interface StatDef {
  id: string;
  label: string;
  hint?: string;
  get: (l: TeamLine) => Ratio | number;
  kind: Kind;
  /** Percent first ("62%") or the fraction first ("2/6"). */
  main?: 'pct' | 'frac';
  /** Lower is better (errors, double faults). */
  low?: boolean;
  /** Hide the row when neither team has any. */
  optional?: boolean;
}

const SECTIONS: { title: string; rows: StatDef[] }[] = [
  {
    title: 'Points',
    rows: [
      { id: 'points', label: 'Total points won', get: (l) => l.pointsWon, kind: 'ratio', main: 'frac' },
      { id: 'serve', label: 'Service points won', get: (l) => l.serveWon, kind: 'ratio', main: 'pct' },
      { id: 'return', label: 'Return points won', get: (l) => l.returnWon, kind: 'ratio', main: 'pct' },
      { id: 'streak', label: 'Longest points streak', get: (l) => l.streak, kind: 'count' },
    ],
  },
  {
    title: 'Serve and break',
    rows: [
      { id: 'holds', label: 'Service games won', get: (l) => l.holds, kind: 'ratio', main: 'frac' },
      { id: 'breaks', label: 'Break points won', get: (l) => l.breaks, kind: 'ratio', main: 'frac' },
      { id: 'saved', label: 'Break points saved', get: (l) => l.breakSaved, kind: 'ratio', main: 'frac' },
      { id: 'games', label: 'Games won', get: (l) => l.gamesWon, kind: 'count' },
      { id: 'tiebreaks', label: 'Tiebreaks won', get: (l) => l.tiebreaks, kind: 'ratio', main: 'frac', optional: true },
    ],
  },
  {
    title: 'Winners and unforced errors',
    rows: [
      { id: 'winners', label: 'Winners', get: (l) => l.winners, kind: 'count' },
      { id: 'errors', label: 'Unforced errors', get: (l) => l.errors, kind: 'count', low: true },
      { id: 'pm', label: 'Plus-minus', hint: 'winners minus unforced errors', get: (l) => l.pm, kind: 'pm' },
      { id: 'aces', label: 'Aces (serve winners)', get: (l) => l.aces, kind: 'count' },
      { id: 'df', label: 'Double faults', get: (l) => l.doubleFaults, kind: 'count', low: true },
      { id: 'rw', label: 'Return winners', get: (l) => l.returnWinners, kind: 'count' },
      { id: 're', label: 'Return errors', get: (l) => l.returnErrors, kind: 'count', low: true },
    ],
  },
  {
    title: 'Pressure',
    rows: [
      { id: 'pressure', label: 'Pressure points won', hint: 'deuce, deciding, break and set points', get: (l) => l.pressure, kind: 'ratio', main: 'frac' },
      { id: 'deciding', label: 'Deciding points won', hint: 'golden, silver and star points', get: (l) => l.deciding, kind: 'ratio', main: 'frac', optional: true },
      { id: 'deuce', label: 'Points won at deuce', get: (l) => l.deuce, kind: 'ratio', main: 'frac', optional: true },
      { id: 'setpoints', label: 'Set points converted', get: (l) => l.setPoints, kind: 'ratio', main: 'frac', optional: true },
    ],
  },
];

const num = (v: Ratio | number) => (typeof v === 'number' ? v : pct(v) ?? -1);

function Value({ v, kind, main, strong }: { v: Ratio | number; kind: Kind; main?: 'pct' | 'frac'; strong: boolean }) {
  if (kind === 'pm') return <b className={`ts-v ${pmClass(v as number)}`}>{fmtPm(v as number)}</b>;
  if (typeof v === 'number') return <span className={`ts-v ${strong ? 'best' : ''}`}>{v}</span>;
  if (!v.of) return <span className="ts-v none">–</span>;
  const p = `${pct(v)}%`;
  const f = `${v.won}/${v.of}`;
  return (
    <span className={`ts-v ${strong ? 'best' : ''}`}>
      {main === 'pct' ? p : f}
      <small>{main === 'pct' ? f : p}</small>
    </span>
  );
}

/** One row: Team A value, a two-sided bar from the middle, the label, Team B value. */
function StatRow({ def, a, b }: { def: StatDef; a: TeamLine; b: TeamLine }) {
  const va = def.get(a);
  const vb = def.get(b);
  const na = num(va);
  const nb = num(vb);
  // Bar length: a percentage of the half for ratios, share of the larger count for counts.
  const len = (n: number, o: number) => (def.kind === 'ratio' ? Math.max(0, n) : Math.max(n, o) > 0 ? (n / Math.max(n, o)) * 100 : 0);
  const better = na === nb || na < 0 || nb < 0 ? null : (na > nb) !== !!def.low ? 'A' : 'B';
  return (
    <div className="ts-row" data-testid={`ts-${def.id}`}>
      <Value v={va} kind={def.kind} main={def.main} strong={better === 'A'} />
      <div className="ts-mid">
        <div className="ts-label">
          {def.label}
          {def.hint && <small>{def.hint}</small>}
        </div>
        {def.kind !== 'pm' && (
          <div className="ts-bars" aria-hidden="true">
            <div className="ts-half a">
              <i style={{ width: `${len(na, nb)}%`, background: TEAM_COLOR.A }} />
            </div>
            <div className="ts-half b">
              <i style={{ width: `${len(nb, na)}%`, background: TEAM_COLOR.B }} />
            </div>
          </div>
        )}
      </div>
      <Value v={vb} kind={def.kind} main={def.main} strong={better === 'B'} />
    </div>
  );
}

export function TeamStatsTable({ match, rows, names, period }: { match: MatchRow; rows: PointRow[]; names: Record<Team, string>; period: Period }) {
  const ts = useMemo(() => teamStats(match, rows, period), [match, rows, period]);
  if (!ts.points) return <p className="muted">No points in this period yet.</p>;
  return (
    <div className="ts" data-testid="team-stats">
      <div className="ts-head">
        <span className="ts-team a">
          <i className="sw a" />
          {names.A}
        </span>
        <span className="small muted">{ts.points} points</span>
        <span className="ts-team b">
          {names.B}
          <i className="sw b" />
        </span>
      </div>
      {SECTIONS.map((sec) => {
        const rowsShown = sec.rows.filter((d) => {
          if (!d.optional) return true;
          const va = d.get(ts.A);
          const vb = d.get(ts.B);
          return (typeof va === 'number' ? va : va.of) + (typeof vb === 'number' ? vb : vb.of) > 0;
        });
        if (!rowsShown.length) return null;
        return (
          <section className="ts-sec" key={sec.title}>
            <h4>{sec.title}</h4>
            {rowsShown.map((d) => (
              <StatRow key={d.id} def={d} a={ts.A} b={ts.B} />
            ))}
          </section>
        );
      })}
      <p className="small muted">
        Bold = better. Serve and return come from the serving order. An ace is a serve winner and a double fault is a serve error, because only the last shot of a
        point is tagged.
      </p>
    </div>
  );
}

/** Stats tab: one period toggle (Overall, Set 1, Set 2, Set 3) for the team stats and the per-player shot table. */
export function MatchStats({ match, rows, lk, names, full }: { match: MatchRow; rows: PointRow[]; lk: LookupData; names: Record<Team, string>; full: boolean }) {
  const sets = useMemo(() => [...new Set(rows.map((p) => p.set_no))].sort((a, b) => a - b), [rows]);
  const [period, setPeriod] = useState<Period>('all');
  const p: Period = period !== 'all' && !sets.includes(period) ? 'all' : period;
  return (
    <>
      {sets.length > 1 && (
        <div className="filter-row period-toggle">
          <Segmented value={p} options={[{ id: 'all' as Period, label: 'Overall' }, ...sets.map((n) => ({ id: n as Period, label: setName(match, n) }))]} onChange={setPeriod} ariaLabel="Period" />
        </div>
      )}
      <h3>Team stats</h3>
      {full ? (
        <TeamStatsTable match={match} rows={rows} names={names} period={p} />
      ) : (
        <p className="small muted">Team stats need every point of the match, so only coaches see them. Your own shots are below.</p>
      )}
      <h3 style={{ marginTop: 22 }}>Players and shots</h3>
      <StatsPanel match={match} rows={rows} lk={lk} teamName={names} setNo={p === 'all' ? 0 : p} />
      <h3 style={{ marginTop: 22 }}>Court map: where points ended</h3>
      <CourtHeatmaps match={match} rows={p === 'all' ? rows : rows.filter((r) => r.set_no === p)} lk={lk} names={names} />
    </>
  );
}
