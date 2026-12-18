import { useRef, useState, type CSSProperties } from 'react';
import type { Team } from '../lib/engine';
import { MISS_DIRS, SHOT_GROUPS, bounceLabel, missDirLabel, missSpotLabel, shotLabel, spotName, type Half } from '../lib/catalog';
import type { MatchRow, PlayerRow, PointRow } from '../lib/types';
import { fmtPm, type Tally } from '../lib/stats';
import { fmtTime, type LookupData } from '../lib/hooks';
import { Confirm, Modal, Segmented, pmClass } from './ui';

export const HOLD_MS = 450;

/** Tap = winner, long-press = unforced error. Right-click also = error (laptop). */
function useTapHold(onTap: () => void, onHold: () => void, disabled?: boolean) {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const lastType = useRef<string>('mouse');
  const [pressing, setPressing] = useState(false);
  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    setPressing(false);
  };
  return {
    pressing,
    handlers: {
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        lastType.current = e.pointerType;
        if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
        start.current = { x: e.clientX, y: e.clientY };
        setPressing(true);
        e.currentTarget.setPointerCapture?.(e.pointerId);
        timer.current = window.setTimeout(() => {
          timer.current = null;
          start.current = null;
          setPressing(false);
          navigator.vibrate?.(35);
          onHold();
        }, HOLD_MS);
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        if (!start.current) return;
        if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 16) {
          start.current = null;
          clear();
        }
      },
      onPointerUp: () => {
        if (timer.current && start.current) {
          clear();
          onTap();
        }
        start.current = null;
      },
      onPointerCancel: () => {
        start.current = null;
        clear();
      },
      onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
        e.preventDefault();
        if (!disabled && lastType.current === 'mouse') onHold();
      },
    },
  };
}

export function PlayerBox({
  player,
  team,
  side,
  tally,
  maxBar,
  serving,
  flash,
  disabled,
  onTap,
  onHold,
  index,
}: {
  player: PlayerRow | undefined;
  team: Team;
  side: 'left' | 'right';
  tally: Tally;
  maxBar: number;
  serving: boolean;
  flash: 'w' | 'e' | null;
  disabled?: boolean;
  onTap: () => void;
  onHold: () => void;
  index: number;
}) {
  const { pressing, handlers } = useTapHold(onTap, onHold, disabled);
  const scale = Math.max(maxBar, 5);
  return (
    <button
      type="button"
      className={`pbox ${team === 'B' ? 'b' : 'a'} ${pressing ? 'pressing' : ''} ${flash === 'w' ? 'flash-w' : flash === 'e' ? 'flash-e' : ''} ${disabled ? 'disabled' : ''}`}
      data-testid={`box-${team}-${side}`}
      aria-label={`${player?.name ?? 'Player'}${serving ? ' (serving)' : ''}: tap for a winner, hold for an unforced error. Key ${index}`}
      {...handlers}
    >
      <div className="pbox-head">
        {serving && <i className="serving" title="Serving" data-testid="serving" />}
        <span className="pname">{player?.name ?? '—'}</span>
        <span className="side">{side}</span>
      </div>
      <div className="pbox-body">
        <div className="bars">
          <div className="bar-row">
            <span className="cap w" title="Winners">
              <span className="k">W</span>
              <span className="n" data-testid="winners">{tally.winners}</span>
            </span>
            <div className="track">
              <div className="fill w" style={{ width: `${(tally.winners / scale) * 100}%` }} />
            </div>
          </div>
          <div className="bar-row">
            <span className="cap e" title="Unforced errors">
              <span className="k">E</span>
              <span className="n" data-testid="errors">{tally.errors}</span>
            </span>
            <div className="track">
              <div className="fill e" style={{ width: `${(tally.errors / scale) * 100}%` }} />
            </div>
          </div>
        </div>
        <div className={`pm ${pmClass(tally.pm)}`} data-testid="pm">
          {fmtPm(tally.pm)}
        </div>
      </div>
      <div className="hint">Tap = winner · Hold = error</div>
    </button>
  );
}

export function ShotTiles({ value, onPick }: { value: string | null; onPick: (id: string) => void }) {
  return (
    <div>
      {SHOT_GROUPS.map((g) => (
        <div className="shot-group" key={g.id}>
          <div className="gl">{g.label}</div>
          <div className="shot-tiles">
            {g.shots.map((s) => (
              <button type="button" key={s.id} className={value === s.id ? 'on' : ''} onClick={() => onPick(s.id)} data-testid={`shot-${s.id}`}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function MissDirPad({ value, onPick }: { value: string | null; onPick: (id: string) => void }) {
  const pos: Record<string, string> = { long: 'up', left: 'left', right: 'right', net: 'down' };
  return (
    <div className="dpad">
      {MISS_DIRS.map((d) => (
        <button
          type="button"
          key={d.id}
          className={pos[d.id]}
          onClick={() => onPick(d.id)}
          data-testid={`dir-${d.id}`}
          style={value === d.id ? { background: 'var(--err)', color: '#fff' } : undefined}
        >
          <span className="ar">{d.arrow}</span>
          {d.label}
        </button>
      ))}
      <div className="mid">Where did the miss go?</div>
    </div>
  );
}

/** Opponent half split in four, for the winner's first bounce. Half A is the top of the screen. */
export function QuadrantPicker({ half, teamName, onPick }: { half: Half; teamName: string; onPick: (code: string) => void }) {
  const btn = (zone: string, label: string) => (
    <button type="button" key={zone} onClick={() => onPick(`${half}:${zone}`)} data-testid={`quad-${zone}`}>
      {label}
    </button>
  );
  const netRow = [btn('net-left', 'Net side, left'), btn('net-right', 'Net side, right')];
  const backRow = [btn('back-left', 'Back, left'), btn('back-right', 'Back, right')];
  return (
    <div className="quad">
      {half === 'A' ? (
        <>
          <div className="net-label">{teamName} end (back wall)</div>
          {backRow}
          {netRow}
          <div className="netline" />
          <div className="net-label">Net</div>
        </>
      ) : (
        <>
          <div className="net-label">Net</div>
          <div className="netline" />
          {netRow}
          {backRow}
          <div className="net-label">{teamName} end (back wall)</div>
        </>
      )}
    </div>
  );
}

/** Both halves: fence, side glass 1-2, back glass 1-5, net left/right, out of court. */
export function CourtDiagram({ teamNames, onPick }: { teamNames: Record<Team, string>; onPick: (code: string) => void }) {
  const b = (half: Half, spot: string, label: string, cls: string, style: CSSProperties) => (
    <button type="button" key={`${half}:${spot}`} className={cls} style={style} onClick={() => onPick(`${half}:${spot}`)} data-testid={`spot-${half}-${spot}`}>
      {label}
    </button>
  );
  // 15-column grid: side wall (2) | 5 back panels (2 each) | side wall (2) | out (1).
  const at = (c: number, span: number, r: number, rs = 1): CSSProperties => ({ gridColumn: `${c} / span ${span}`, gridRow: `${r} / span ${rs}` });
  const half = (h: Half, top: number) => {
    // Rows inside a half, from the back wall to the net; reversed for the bottom half.
    const row = (i: number) => (h === 'A' ? top + i : top + 4 - i);
    return [
      ...[1, 2, 3, 4, 5].map((n, i) => b(h, `back-${n}`, `Back ${n}`, 'glass', at(3 + i * 2, 2, row(0)))),
      b(h, 'side-left-1', 'Side 1', 'glass', at(1, 2, row(1))),
      b(h, 'side-right-1', 'Side 1', 'glass', at(13, 2, row(1))),
      b(h, 'side-left-2', 'Side 2', 'glass', at(1, 2, row(2))),
      b(h, 'side-right-2', 'Side 2', 'glass', at(13, 2, row(2))),
      b(h, 'fence-left', 'Fence', 'fence', at(1, 2, row(3))),
      b(h, 'fence-right', 'Fence', 'fence', at(13, 2, row(3))),
      b(h, 'net-left', 'Net, left', 'netb', at(3, 5, row(4))),
      b(h, 'net-right', 'Net, right', 'netb', at(8, 5, row(4))),
      b(h, 'out', 'Out', 'out', at(15, 1, top, 5)),
      <div key={`${h}-floor`} className="floor" style={at(3, 10, h === 'A' ? top + 1 : top + 1, 3)} />,
    ];
  };
  return (
    <div>
      <div className="court-diagram" style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr)) 64px', maxWidth: 720 }}>
        <div className="halfname" style={{ gridRow: 1 }}>
          {teamNames.A} end (top)
        </div>
        {half('A', 2)}
        <div className="netline" style={{ gridRow: 7 }} />
        {half('B', 8)}
        <div className="halfname" style={{ gridRow: 13 }}>
          {teamNames.B} end (bottom)
        </div>
      </div>
      <p className="small muted center">Left and right as on the screen. Side 1 is the glass next to the back wall.</p>
    </div>
  );
}

export function describePoint(p: PointRow, lk: LookupData): string {
  const parts = [lk.playerName(p.player_id), p.outcome === 'winner' ? 'Winner' : 'Error'];
  if (p.shot) parts.push(shotLabel(p.shot));
  if (p.miss_dir) parts.push(missDirLabel(p.miss_dir));
  return parts.join(' · ');
}

export function HistoryRow({ p, lk, onClick }: { p: PointRow; lk: LookupData; onClick?: () => void }) {
  const w = p.outcome === 'winner';
  return (
    <button type="button" className={`hist-row ${w ? 'w' : 'e'}`} onClick={onClick} disabled={!onClick} data-testid="hist-row">
      <span className="num">#{p.seq}</span>
      <span className="tm">{fmtTime(p.created_at)}</span>
      <span>
        <span className="who">{lk.playerName(p.player_id)}</span>{' '}
        <span className="what">
          {w ? 'Winner' : 'Unforced error'}
          {p.shot ? ` · ${shotLabel(p.shot)}` : ''}
          {p.miss_dir ? ` · ${missDirLabel(p.miss_dir)}` : ''}
          {p.is_pressure ? ' · pressure' : ''}
        </span>
      </span>
      <span className="sc">{p.score_after}</span>
    </button>
  );
}

/** Fix a tagged point: player, outcome, shot, direction and court spots, or delete it. */
export function PointEditor({
  point,
  match,
  lk,
  onSave,
  onDelete,
  onClose,
}: {
  point: PointRow;
  match: MatchRow;
  lk: LookupData;
  onSave: (p: PointRow) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [p, setP] = useState<PointRow>(point);
  const [diagram, setDiagram] = useState<null | 'bounce' | 'spot'>(null);
  const [pending, setPending] = useState<{ field: 'bounce_zone' | 'miss_spot'; code: string } | null>(null);
  const [askDelete, setAskDelete] = useState(false);
  const slots: { id: string; team: Team }[] = [
    { id: match.a_left_id, team: 'A' },
    { id: match.a_right_id, team: 'A' },
    { id: match.b_left_id, team: 'B' },
    { id: match.b_right_id, team: 'B' },
  ];
  const teamNames = { A: lk.teamName(match.team_a_id), B: lk.teamName(match.team_b_id) };
  const opp: Half = p.team === 'A' ? 'B' : 'A';
  return (
    <Modal
      title={`Fix point #${point.seq}`}
      onClose={onClose}
      size="wide"
      footer={
        <>
          <button className="btn danger" onClick={() => setAskDelete(true)}>
            Delete point
          </button>
          <span className="grow" />
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => onSave(p)} data-testid="save-point">
            Save
          </button>
        </>
      }
    >
      <div className="stack">
        <div>
          <div className="small muted">Player</div>
          <Segmented
            value={p.player_id}
            options={slots.map((s) => ({ id: s.id, label: lk.playerName(s.id), sub: teamNames[s.team] }))}
            onChange={(id) => {
              const team = slots.find((s) => s.id === id)!.team;
              setP({ ...p, player_id: id, team, bounce_zone: team === p.team ? p.bounce_zone : null });
            }}
          />
        </div>
        <div>
          <div className="small muted">Outcome</div>
          <Segmented
            value={p.outcome}
            options={[
              { id: 'winner', label: 'Winner' },
              { id: 'error', label: 'Unforced error' },
            ]}
            onChange={(o) => setP({ ...p, outcome: o, miss_dir: o === 'winner' ? null : p.miss_dir, miss_spot: o === 'winner' ? null : p.miss_spot, bounce_zone: o === 'error' ? null : p.bounce_zone })}
          />
        </div>
        <div>
          <div className="row">
            <div className="small muted grow">Shot</div>
            {p.shot && (
              <button className="btn small ghost" onClick={() => setP({ ...p, shot: null })}>
                Clear shot
              </button>
            )}
          </div>
          <ShotTiles value={p.shot} onPick={(s) => setP({ ...p, shot: s })} />
        </div>
        {p.outcome === 'error' ? (
          <>
            <div>
              <div className="row">
                <div className="small muted grow">Miss direction</div>
                {p.miss_dir && (
                  <button className="btn small ghost" onClick={() => setP({ ...p, miss_dir: null })}>
                    Clear
                  </button>
                )}
              </div>
              <MissDirPad value={p.miss_dir} onPick={(d) => setP({ ...p, miss_dir: d })} />
            </div>
            <div className="row">
              <span className="grow">Miss spot: {p.miss_spot ? <b>{missSpotLabel(p.miss_spot)}</b> : <span className="muted">not set</span>}</span>
              <button className="btn small" onClick={() => setDiagram('spot')}>
                Pick on court
              </button>
              {p.miss_spot && (
                <button className="btn small ghost" onClick={() => setP({ ...p, miss_spot: null })}>
                  Clear
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="row">
            <span className="grow">First bounce: {p.bounce_zone ? <b>{bounceLabel(p.bounce_zone)}</b> : <span className="muted">not set</span>}</span>
            <button className="btn small" onClick={() => setDiagram('bounce')}>
              Pick on court
            </button>
            {p.bounce_zone && (
              <button className="btn small ghost" onClick={() => setP({ ...p, bounce_zone: null })}>
                Clear
              </button>
            )}
          </div>
        )}
      </div>
      {diagram && (
        <Modal title={diagram === 'bounce' ? 'Where did the winner first bounce?' : 'Where did the miss go?'} onClose={() => setDiagram(null)} size="wide">
          {diagram === 'bounce' ? (
            <QuadrantPicker half={opp} teamName={teamNames[opp]} onPick={(code) => setPending({ field: 'bounce_zone', code })} />
          ) : (
            <CourtDiagram teamNames={teamNames} onPick={(code) => setPending({ field: 'miss_spot', code })} />
          )}
        </Modal>
      )}
      {pending && (
        <Confirm
          question={`${pending.field === 'bounce_zone' ? bounceLabel(pending.code) : spotName(pending.code.split(':')[1])}?`}
          detail={pending.field === 'miss_spot' ? `Team ${pending.code.split(':')[0]} end` : undefined}
          onNo={() => setPending(null)}
          onYes={() => {
            setP({ ...p, [pending.field]: pending.code });
            setPending(null);
            setDiagram(null);
          }}
        />
      )}
      {askDelete && (
        <Confirm
          question={`Delete point #${point.seq}?`}
          detail="The score is recalculated without it."
          yes="Delete"
          danger
          onNo={() => setAskDelete(false)}
          onYes={() => {
            setAskDelete(false);
            onDelete();
          }}
        />
      )}
    </Modal>
  );
}
