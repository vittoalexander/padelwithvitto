import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SetPm } from '../lib/stats';
import { fmtAvg, fmtPm } from '../lib/stats';

import { theme } from '../theme';

// Colours come from src/theme.ts. Data colours (winner, error, neutral) are for stats only.
const TREND = theme.ink;
const POS = theme.winner;
const NEG = theme.error;
const AXIS = { fontSize: 12, fill: theme.muted };
const GRID = theme.lineSoft;
const legendText = (value: string) => <span style={{ color: theme.ink }}>{value}</span>;

export interface EvoSeries {
  key: string;
  name: string;
  color: string;
  /** Dashed line: the second player of a team, so colour is never the only clue. */
  dashed?: boolean;
}

/** Even ticks (1, 2, 5, 10 ... apart) with a step of headroom above and below the data. */
function niceAxis(lo: number, hi: number, parts = 5): { domain: [number, number]; ticks: number[] } {
  const raw = Math.max(1, (hi - lo) / parts);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? 10 * mag;
  const domain: [number, number] = [Math.floor(lo / step) * step - (lo < 0 && lo % step === 0 ? step : 0), Math.ceil(hi / step) * step + (hi % step === 0 ? step : 0)];
  const ticks: number[] = [];
  for (let t = domain[0]; t <= domain[1]; t += step) ticks.push(t);
  return { domain, ticks };
}

const LEGEND_PAD = 28; // legend row is HTML, above the chart
const CHART_H = 360;
const PLOT_H = CHART_H - 16 - 8 - 30; // margins and the x axis

/**
 * Running plus-minus by point number, one line per series (two teams, or four players),
 * labelled at the end of each line. Set boundaries are marked when `marks` is on.
 */
export function EvolutionChart({ data, series, marks = true }: { data: Array<Record<string, number>>; series: EvoSeries[]; marks?: boolean }) {
  const boundaries: { n: number; set: number }[] = [];
  if (marks) for (let i = 2; i < data.length; i++) if (data[i].set !== data[i - 1].set) boundaries.push({ n: data[i - 1].n, set: data[i].set });
  const last = data[data.length - 1];
  const values = data.flatMap((d) => series.map((s) => d[s.key]));
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  // Even ticks (1, 2, 5, 10 ... apart) with a step of headroom, so the axis reads cleanly.
  const raw = Math.max(1, (hi - lo) / 5);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? 10 * mag;
  const domain: [number, number] = [Math.floor(lo / step) * step - (lo % step === 0 ? step : 0), Math.ceil(hi / step) * step + (hi % step === 0 ? step : 0)];
  const ticks: number[] = [];
  for (let t = domain[0]; t <= domain[1]; t += step) ticks.push(t);
  // End labels: keep them at least 16 px apart, top to bottom, so four lines that end close together stay readable.
  const pxPerUnit = PLOT_H / (domain[1] - domain[0]);
  const dy: Record<string, number> = {};
  let prev = -Infinity;
  for (const s of [...series].sort((a, b) => last[b.key] - last[a.key])) {
    const y = (domain[1] - last[s.key]) * pxPerUnit;
    const yy = Math.max(y, prev + 16);
    dy[s.key] = yy - y;
    prev = yy;
  }
  const longest = Math.max(...series.map((s) => `${s.name} ${fmtPm(last[s.key])}`.length));
  return (
    <div data-testid="evolution-chart">
      <div className="legend" style={{ minHeight: LEGEND_PAD }} aria-hidden="true">
        {series.map((s) => (
          <span key={s.key}>
            <i className={`pline ${s.dashed ? 'dashed' : ''}`} style={{ ['--c' as string]: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
      <div className="chart-box" style={{ height: CHART_H }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 16, right: Math.min(150, 24 + longest * 7.4), bottom: 8, left: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="n" type="number" domain={['dataMin', 'dataMax']} tick={AXIS} tickLine={false} axisLine={{ stroke: theme.line }} allowDecimals={false} label={{ value: 'Point number', position: 'insideBottomRight', offset: -2, ...AXIS }} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={40} domain={domain} ticks={ticks} interval={0} />
            <ReferenceLine y={0} stroke={theme.neutral} />
            {boundaries.map((b) => (
              <ReferenceLine key={b.n} x={b.n} stroke={theme.line} strokeDasharray="4 4" label={{ value: `Set ${b.set}`, position: 'insideTopLeft', ...AXIS }} />
            ))}
            <Tooltip formatter={(v, name) => [fmtPm(Number(v)), name]} labelFormatter={(n) => `After point ${n}`} cursor={{ stroke: theme.neutral, strokeWidth: 1 }} />
            {series.map((s) => (
              <Line
                key={s.key}
                type="linear"
                dataKey={s.key}
                name={s.name}
                stroke={s.color}
                strokeWidth={2}
                strokeDasharray={s.dashed ? '6 4' : undefined}
                dot={false}
                activeDot={{ r: 5, stroke: theme.card, strokeWidth: 2 }}
                isAnimationActive={false}
                label={(p: { index?: number; x?: number | string; y?: number | string }) =>
                  p.index === data.length - 1 ? (
                    <text x={Number(p.x) + 8} y={Number(p.y)} dy={4 + dy[s.key]} fontSize={13} fontWeight="bold" fill={theme.ink}>
                      {s.name} {fmtPm(last[s.key])}
                    </text>
                  ) : (
                    <g />
                  )
                }
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Plus-minus per set (bars, green up / red down) with the 5-set moving average (line). */
export function SetPmChart({ rows }: { rows: SetPm[] }) {
  return (
    <div className="chart-box" data-testid="set-chart">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 16, right: 16, bottom: 8, left: 0 }} barCategoryGap={4}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: theme.line }} interval="preserveStartEnd" />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
          <ReferenceLine y={0} stroke={theme.neutral} />
          <Tooltip
            formatter={(v, name) => [name === '5-set average' ? fmtAvg(v as number | null) : fmtPm(Number(v)), name]}
            cursor={{ fill: theme.primarySoft }}
            itemSorter="dataKey"
          />
          <Legend verticalAlign="top" height={28} itemSorter={null} formatter={legendText} />
          <Bar dataKey="pm" name="Plus-minus in the set" isAnimationActive={false} maxBarSize={36} fill={POS}>
            {rows.map((r) => (
              <Cell key={r.key} fill={r.pm >= 0 ? POS : NEG} radius={(r.pm >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4]) as unknown as number} />
            ))}
          </Bar>
          <Line type="linear" dataKey="sma5" name="5-set average" stroke={TREND} strokeWidth={2} dot={{ r: 3, fill: TREND }} connectNulls={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface WinPoint {
  n: number;
  set: number;
  A: number;
  B: number;
}

/**
 * Live win chance by point number: Team A's chance (0-100%). Above the 50% line Team A is
 * favoured, below it Team B. One line, so no legend: the labels name the two halves.
 */
export function WinChanceChart({ data, nameA, nameB, colorA, marks = true }: { data: WinPoint[]; nameA: string; nameB: string; colorA: string; marks?: boolean }) {
  const boundaries: { n: number; set: number }[] = [];
  if (marks) for (let i = 2; i < data.length; i++) if (data[i].set !== data[i - 1].set) boundaries.push({ n: data[i - 1].n, set: data[i].set });
  const last = data[data.length - 1];
  return (
    <div data-testid="winchance-chart">
      <div className="legend" aria-hidden="true">
        <span>
          <i className="pline" style={{ ['--c' as string]: colorA }} />
          {nameA} win chance: above 50% {nameA} are favoured, below 50% {nameB}
        </span>
      </div>
      <div className="chart-box" style={{ height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 22, right: 130, bottom: 8, left: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="n" type="number" domain={['dataMin', 'dataMax']} tick={AXIS} tickLine={false} axisLine={{ stroke: theme.line }} allowDecimals={false} label={{ value: 'Point number', position: 'insideBottomRight', offset: -2, ...AXIS }} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={44} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} />
            <ReferenceLine y={50} stroke={theme.neutral} />
            {boundaries.map((b) => (
              <ReferenceLine key={b.n} x={b.n} stroke={theme.line} strokeDasharray="4 4" label={{ value: `Set ${b.set}`, position: 'insideTopRight', ...AXIS }} />
            ))}
            <Tooltip formatter={(v) => [`${Number(v).toFixed(0)}% ${nameA} · ${(100 - Number(v)).toFixed(0)}% ${nameB}`, 'Win chance']} labelFormatter={(n) => (Number(n) === 0 ? 'Before the first point' : `After point ${n}`)} cursor={{ stroke: theme.neutral, strokeWidth: 1 }} />
            <Line
              type="linear"
              dataKey="A"
              name={`${nameA} win chance`}
              stroke={colorA}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 5, stroke: theme.card, strokeWidth: 2 }}
              isAnimationActive={false}
              label={(p: { index?: number; x?: number | string; y?: number | string }) =>
                p.index === data.length - 1 ? (
                  <text x={Number(p.x) + 8} y={Number(p.y)} dy={4} fontSize={13} fontWeight="bold" fill={theme.ink}>
                    {nameA} {Math.round(last.A)}%
                  </text>
                ) : (
                  <g />
                )
              }
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export interface SetTeamPm {
  label: string;
  A: number;
  B: number;
}

/** Team plus-minus per set: two bars per set (Team A, Team B), values on the bars. */
export function SetTeamChart({ rows, names, colors }: { rows: SetTeamPm[]; names: { A: string; B: string }; colors: { A: string; B: string } }) {
  const lo = Math.min(0, ...rows.flatMap((r) => [r.A, r.B]));
  const hi = Math.max(0, ...rows.flatMap((r) => [r.A, r.B]));
  const axis = niceAxis(lo, hi, 4);
  return (
    <div data-testid="set-team-chart">
      <div className="legend" aria-hidden="true">
        <span>
          <i className="pdot" style={{ ['--c' as string]: colors.A }} />
          {names.A}
        </span>
        <span>
          <i className="pdot" style={{ ['--c' as string]: colors.B }} />
          {names.B}
        </span>
      </div>
      <div className="chart-box" style={{ height: 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 18, right: 16, bottom: 8, left: 0 }} barCategoryGap="28%" barGap={2}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: theme.line }} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={40} domain={axis.domain} ticks={axis.ticks} interval={0} />
            <ReferenceLine y={0} stroke={theme.neutral} />
            <Tooltip formatter={(v, name) => [fmtPm(Number(v)), name]} cursor={{ fill: theme.primarySoft }} />
            {(['A', 'B'] as const).map((t) => (
              <Bar
                key={t}
                dataKey={t}
                name={names[t]}
                fill={colors[t]}
                maxBarSize={44}
                isAnimationActive={false}
                label={{ position: 'top', formatter: (v: unknown) => fmtPm(Number(v)), fontSize: 12, fill: theme.ink }}
              >
                {rows.map((r) => (
                  <Cell key={r.label} radius={(r[t] >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4]) as unknown as number} />
                ))}
              </Bar>
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
