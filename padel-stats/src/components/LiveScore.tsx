import type { MatchState, Team } from '../lib/engine';
import { gamePointLabels } from '../lib/engine';
import { fmtClock, useNow } from '../lib/hooks';
import { TEAM_COLOR } from '../lib/slots';

/**
 * The three big score boxes under the serving order: set score, game score and running time.
 * Rows follow the court (the team at the top of the court comes first).
 */
export function ScoreBoxes({
  s,
  order,
  names,
  servingTeam,
  label,
  hot,
  startedAt,
  endedAt,
  setStart,
  setName,
  winA,
  limitMin,
}: {
  s: MatchState;
  order: [Team, Team];
  names: Record<Team, string>;
  servingTeam: Team | null;
  /** "Golden point", "Set point South Navy"... shown in the game box. */
  label: string | null;
  hot: boolean;
  startedAt: string | null;
  endedAt: string | null;
  setStart: string | null;
  setName: string;
  /** Team A's win chance, 0-1. */
  winA: number | null;
  /** Timed match: planned length in minutes. */
  limitMin?: number | null;
}) {
  const gp = gamePointLabels(s);
  const gameHead = s.finished
    ? 'Final'
    : s.mode === 'points'
      ? 'Points'
      : s.mode === 'super'
        ? s.sets.length
          ? 'Super tiebreak'
          : 'Tiebreak'
        : s.mode === 'tiebreak'
          ? 'Tiebreak'
          : 'Game';
  return (
    <div className="scorebox-row" data-testid="scoreboard">
      <section className="scorebox sets" aria-label="Set score">
        <div className="sb-head">
          <span>Sets</span>
          <span className="sb-sub">{s.finished ? 'Match over' : setName}</span>
        </div>
        {order.map((t) => (
          <div className="sb-line" key={t}>
            <i className="sw" style={{ background: TEAM_COLOR[t] }} />
            <span className="sb-name">{names[t]}</span>
            {s.sets.map((st, i) => (
              <span className={`sb-set ${st.winner === t ? 'won' : ''}`} key={i}>
                {st.super ? (t === 'A' ? st.tbA : st.tbB) : st[t]}
                {st.tbA != null && !st.super && st.winner !== t ? <sup>{t === 'A' ? st.tbA : st.tbB}</sup> : null}
              </span>
            ))}
            {!s.finished && (
              <span className="sb-cur" data-testid={`games-${t}`}>
                {s.mode === 'super' || s.mode === 'points' ? '' : s.games[t]}
              </span>
            )}
          </div>
        ))}
      </section>
      <section className={`scorebox game ${hot ? 'hot' : ''}`} aria-label="Game score">
        <div className="sb-head">
          <span>{gameHead}</span>
          {label && !s.finished && (
            <span className={`badge ${hot ? 'hot' : ''}`} data-testid="badge">
              {label}
            </span>
          )}
        </div>
        {order.map((t) => (
          <div className="sb-line" key={t}>
            <i className={`ball ${servingTeam === t && !s.finished ? '' : 'hide'}`} aria-label={servingTeam === t ? 'serving' : undefined} />
            <span className="sb-name">{names[t]}</span>
            <span className="sb-pts" data-testid={`points-${t}`}>
              {s.finished ? (s.winner === t ? 'WIN' : s.winner == null ? 'DRAW' : '') : gp[t]}
            </span>
          </div>
        ))}
      </section>
      <Clocks startedAt={startedAt} endedAt={endedAt} setStart={setStart} setName={setName} winA={winA} names={names} finished={s.finished} limitMin={limitMin ?? null} />
    </div>
  );
}

function Clocks({
  startedAt,
  endedAt,
  setStart,
  setName,
  winA,
  names,
  finished,
  limitMin,
}: {
  limitMin: number | null;
  startedAt: string | null;
  endedAt: string | null;
  setStart: string | null;
  setName: string;
  winA: number | null;
  names: Record<Team, string>;
  finished: boolean;
}) {
  const now = useNow(1000);
  const end = endedAt ? Date.parse(endedAt) : now;
  const a = winA == null ? null : Math.round(winA * 100);
  return (
    <section className="scorebox time" aria-label="Running time">
      <div className="sb-head">
        <span>Time</span>
      </div>
      <div className="sb-clock" data-testid="match-clock" title="Match clock">
        {startedAt ? fmtClock(end - Date.parse(startedAt)) : '0:00'}
      </div>
      <div className="sb-setclock" title={limitMin ? 'Time left' : 'Set clock'} data-testid="set-clock">
        {finished ? 'Final' : limitMin ? timeLeft(limitMin, startedAt, end) : `${setName} · ${setStart ? fmtClock(end - Date.parse(setStart)) : '0:00'}`}
      </div>
      {a != null && (
        <div className="winbar" title={`Live win chance, from serve points won so far: ${names.A} ${a}%, ${names.B} ${100 - a}%`} data-testid="win-chance">
          <div className="wb-track" aria-hidden="true">
            <i style={{ width: `${a}%`, background: TEAM_COLOR.A }} />
            <i style={{ width: `${100 - a}%`, background: TEAM_COLOR.B }} />
          </div>
          <div className="wb-txt">
            <b>{a}%</b>
            <span>Win chance</span>
            <b>{100 - a}%</b>
          </div>
        </div>
      )}
    </section>
  );
}

/** "Timed 60 min · 12:30 left", or "Time's up" once the planned time has passed. */
function timeLeft(limitMin: number, startedAt: string | null, now: number): string {
  const left = limitMin * 60000 - (startedAt ? now - Date.parse(startedAt) : 0);
  return left > 0 ? `${limitMin} min · ${fmtClock(left)} left` : "Time's up";
}

export interface PopMessage {
  key: number;
  tone: 'pressure' | 'alert' | 'over';
  title: string;
  lines: string[];
}

/** Short pop-up over the court; it never blocks a tap and goes away by itself. */
export function PopUp({ pop }: { pop: PopMessage | null }) {
  if (!pop) return null;
  return (
    <div className={`popup ${pop.tone}`} role="status" aria-live="assertive" key={pop.key} data-testid="popup">
      <div className="pu-title">{pop.title}</div>
      {pop.lines.map((l) => (
        <div className="pu-line" key={l}>
          {l}
        </div>
      ))}
    </div>
  );
}
