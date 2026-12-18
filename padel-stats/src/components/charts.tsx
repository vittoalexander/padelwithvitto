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
import type { EvoPoint, SetPm } from '../lib/stats';
import { fmtAvg, fmtPm } from '../lib/stats';

const NAVY = '#1F3864';
const GOLD = '#BF9000';
const POS = '#1D7B45';
const NEG = '#BF0000';
const AXIS = { fontSize: 12, fill: '#595959' };
const GRID = '#E6EAF2';
const legendText = (value: string) => <span style={{ color: '#333333' }}>{value}</span>;

/** Running team plus-minus by point number, one line per team, set boundaries marked. */
export function EvolutionChart({ data, teamA, teamB }: { data: EvoPoint[]; teamA: string; teamB: string }) {
  const boundaries: { n: number; set: number }[] = [];
  for (let i = 1; i < data.length; i++) if (data[i].set !== data[i - 1].set && i > 1) boundaries.push({ n: data[i - 1].n, set: data[i].set });
  const last = data[data.length - 1];
  return (
    <div className="chart-box" data-testid="evolution-chart">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 16, right: 110, bottom: 8, left: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="n" type="number" domain={[0, 'dataMax']} tick={AXIS} tickLine={false} axisLine={{ stroke: '#BFBFBF' }} allowDecimals={false} label={{ value: 'Point number', position: 'insideBottomRight', offset: -2, ...AXIS }} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
          <ReferenceLine y={0} stroke="#7F7F7F" />
          {boundaries.map((b) => (
            <ReferenceLine key={b.n} x={b.n} stroke="#BFBFBF" strokeDasharray="4 4" label={{ value: `Set ${b.set}`, position: 'insideTopLeft', ...AXIS }} />
          ))}
          <Tooltip
            formatter={(v, name) => [fmtPm(Number(v)), name]}
            labelFormatter={(n) => `After point ${n}`}
            itemSorter="dataKey"
            cursor={{ stroke: '#7F7F7F', strokeWidth: 1 }}
          />
          <Legend verticalAlign="top" height={28} itemSorter={null} formatter={legendText} />
          <Line type="linear" dataKey="A" name={teamA} stroke={NAVY} strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false}
            label={(p: { index?: number; x?: number | string; y?: number | string }) =>
              p.index === data.length - 1 ? (
                <text x={Number(p.x) + 8} y={Number(p.y)} dy={4} fontSize={13} fontWeight="bold" fill="#1a1a1a">
                  {teamA} {fmtPm(last.A)}
                </text>
              ) : <g />}
          />
          <Line type="linear" dataKey="B" name={teamB} stroke={GOLD} strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false}
            label={(p: { index?: number; x?: number | string; y?: number | string }) =>
              p.index === data.length - 1 ? (
                <text x={Number(p.x) + 8} y={Number(p.y)} dy={last.A === last.B ? 18 : 4} fontSize={13} fontWeight="bold" fill="#1a1a1a">
                  {teamB} {fmtPm(last.B)}
                </text>
              ) : <g />}
          />
        </LineChart>
      </ResponsiveContainer>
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
          <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: '#BFBFBF' }} interval="preserveStartEnd" />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
          <ReferenceLine y={0} stroke="#7F7F7F" />
          <Tooltip
            formatter={(v, name) => [name === '5-set average' ? fmtAvg(v as number | null) : fmtPm(Number(v)), name]}
            cursor={{ fill: 'rgba(31,56,100,0.06)' }}
            itemSorter="dataKey"
          />
          <Legend verticalAlign="top" height={28} itemSorter={null} formatter={legendText} />
          <Bar dataKey="pm" name="Plus-minus in the set" isAnimationActive={false} maxBarSize={36} fill={POS}>
            {rows.map((r) => (
              <Cell key={r.key} fill={r.pm >= 0 ? POS : NEG} radius={(r.pm >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4]) as unknown as number} />
            ))}
          </Bar>
          <Line type="linear" dataKey="sma5" name="5-set average" stroke={NAVY} strokeWidth={2} dot={{ r: 3, fill: NAVY }} connectNulls={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
