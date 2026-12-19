import { useState, type CSSProperties } from 'react';
import { povCode } from '../lib/catalog';
import type { Team } from '../lib/engine';
import type { LookupData } from '../lib/hooks';
import { slotsOf } from '../lib/slots';
import type { MatchRow, PointRow } from '../lib/types';
import { Dot } from './StatsPanel';
import { Segmented } from './ui';
import { heat } from '../theme';

// One hue per picture, light to dark: winners green, unforced errors red. Step 0 = none. Colours: src/theme.ts.
type Ramp = { fill: readonly string[]; text: readonly string[] };
const WIN_RAMP: Ramp = { fill: heat.winner, text: heat.winnerText };
const ERR_RAMP: Ramp = { fill: heat.error, text: heat.errorText };

function step(n: number, max: number) {
  if (!n || !max) return 0;
  return Math.max(1, Math.ceil((n / max) * 5));
}

function Cell({ n, max, ramp, label, style, cls = '' }: { n: number; max: number; ramp: Ramp; label: string; style: CSSProperties; cls?: string }) {
  const k = step(n, max);
  return (
    <div className={`hm-cell ${cls} ${n ? '' : 'zero'}`} style={{ ...style, background: ramp.fill[k], color: ramp.text[k] }} title={`${label}: ${n}`}>
      <span className="hm-l">{label}</span>
      <b>{n || ''}</b>
    </div>
  );
}

const count = (codes: (string | null)[]) => {
  const m = new Map<string, number>();
  for (const c of codes) if (c) m.set(c, (m.get(c) ?? 0) + 1);
  return m;
};

/** Where the winners first bounced: the opponents' half, seen by the hitter (net at the bottom). */
function WinnerMap({ pts, oppLabel }: { pts: PointRow[]; oppLabel: string }) {
  const m = count(pts.map((p) => povCode(p.bounce_zone, p.team)));
  const zones = ['back-left', 'back-right', 'net-left', 'net-right'];
  const max = Math.max(0, ...zones.map((z) => m.get(`opp:${z}`) ?? 0));
  const names: Record<string, string> = { 'back-left': 'Deep left', 'back-right': 'Deep right', 'net-left': 'Short left', 'net-right': 'Short right' };
  const missing = pts.filter((p) => !p.bounce_zone).length;
  return (
    <div className="hm" data-testid="heat-winners">
      <h4>Winners · first bounce</h4>
      <div className="hm-quad">
        <div className="hm-cap">{oppLabel} · back glass</div>
        {zones.map((z) => (
          <Cell key={z} n={m.get(`opp:${z}`) ?? 0} max={max} ramp={WIN_RAMP} label={names[z]} style={{}} />
        ))}
        <div className="hm-net" />
        <div className="hm-cap">Net · the hitter faces up</div>
      </div>
      <p className="small muted">
        {pts.length} winners{missing ? `, ${missing} without a first-bounce spot` : ''}.
      </p>
    </div>
  );
}

/** Where the unforced errors went: the whole court, seen by the player who missed. */
function ErrorMap({ pts, oppLabel }: { pts: PointRow[]; oppLabel: string }) {
  const m = count(
    pts.map((p) => {
      const c = povCode(p.miss_spot, p.team);
      if (!c) return null;
      const [half, spot] = c.split(':');
      return spot?.startsWith('net-') ? `own:${spot}` : `${half}:${spot}`;
    }),
  );
  const max = Math.max(0, ...m.values());
  const at = (c: number, span: number, r: number, rs = 1): CSSProperties => ({ gridColumn: `${c} / span ${span}`, gridRow: `${r} / span ${rs}` });
  const half = (h: 'opp' | 'own') => {
    const row = (i: number) => (h === 'opp' ? 2 + i : 10 - i);
    const c = (spot: string, label: string, style: CSSProperties, cls = '') => (
      <Cell key={`${h}:${spot}`} n={m.get(`${h}:${spot}`) ?? 0} max={max} ramp={ERR_RAMP} label={label} style={style} cls={cls} />
    );
    return [
      ...[1, 2, 3, 4, 5].map((n, i) => c(`back-${n}`, `Back ${n}`, at(3 + i * 2, 2, row(0)))),
      c('side-left-1', 'Side 1', at(1, 2, row(1))),
      c('side-right-1', 'Side 1', at(13, 2, row(1))),
      c('side-left-2', 'Side 2', at(1, 2, row(2))),
      c('side-right-2', 'Side 2', at(13, 2, row(2))),
      c('fence-left', 'Fence', at(1, 2, row(3))),
      c('fence-right', 'Fence', at(13, 2, row(3))),
      c('out', 'Out', at(15, 1, h === 'opp' ? 2 : 7, 4), 'out'),
      <div key={`${h}-floor`} className="hm-floor" style={at(3, 10, h === 'opp' ? 3 : 7, 3)} />,
    ];
  };
  const missing = pts.filter((p) => !p.miss_spot).length;
  return (
    <div className="hm" data-testid="heat-errors">
      <h4>Unforced errors · where the miss went</h4>
      <div className="hm-court">
        <div className="hm-cap" style={{ gridRow: 1, gridColumn: '1 / -1' }}>
          {oppLabel} · their side
        </div>
        {half('opp')}
        <div className="hm-netrow" style={{ gridRow: 6, gridColumn: '1 / -1' }} />
        <Cell n={m.get('own:net-left') ?? 0} max={max} ramp={ERR_RAMP} label="Net left" style={at(3, 5, 6)} cls="net" />
        <Cell n={m.get('own:net-right') ?? 0} max={max} ramp={ERR_RAMP} label="Net right" style={at(8, 5, 6)} cls="net" />
        {half('own')}
        <div className="hm-cap" style={{ gridRow: 11, gridColumn: '1 / -1' }}>
          The player who missed · own side
        </div>
      </div>
      <p className="small muted">
        {pts.length} unforced errors{missing ? `, ${missing} without a court spot` : ''}.
      </p>
    </div>
  );
}

/**
 * Heatmaps of where points ended, always from the hitter's point of view, so both teams and all
 * four players add up on the same picture. Darker = more.
 */
export function CourtHeatmaps({ match, rows, lk, names }: { match: MatchRow; rows: PointRow[]; lk: LookupData; names: Record<Team, string> }) {
  const [who, setWho] = useState<string>('all');
  const slots = slotsOf(match);
  const pts = rows.filter((p) => who === 'all' || p.team === who || p.player_id === who);
  const oppLabel = who === 'A' ? names.B : who === 'B' ? names.A : 'Opponents';
  return (
    <div className="heatmaps" data-testid="heatmaps">
      <div className="filter-row">
        <Segmented
          value={who}
          options={[
            { id: 'all', label: 'Everyone' },
            { id: 'A', label: names.A },
            { id: 'B', label: names.B },
            ...slots.map((s) => ({
              id: s.id,
              label: (
                <>
                  <Dot color={s.color} />
                  {lk.playerName(s.id)}
                </>
              ),
            })),
          ]}
          onChange={setWho}
          ariaLabel="Whose shots"
        />
      </div>
      <div className="hm-grid">
        <WinnerMap pts={pts.filter((p) => p.outcome === 'winner')} oppLabel={oppLabel} />
        <ErrorMap pts={pts.filter((p) => p.outcome === 'error')} oppLabel={oppLabel} />
      </div>
      <p className="small muted">Seen by the player who hit the last shot: the net is below them and left and right are theirs. Darker = more points.</p>
    </div>
  );
}
