// Player goals (set by a coach) and personal bests, from the player's own points.
import { matchDate, teamOfPlayer } from './matchData';
import { addTo, emptyTally, type SetPm, type Tally } from './stats';
import type { Goal, GoalMetric, MatchRow, PointRow } from './types';

export const GOAL_METRICS: { id: GoalMetric; label: string; unit: string; higher: boolean; hint: string }[] = [
  { id: 'pm_set', label: 'Plus-minus per set', unit: 'per set', higher: true, hint: 'Average of the last 5 sets: winners minus unforced errors.' },
  { id: 'ue_set', label: 'Unforced errors per set', unit: 'per set', higher: false, hint: 'Average of the last 5 sets. Lower is better.' },
  { id: 'w_set', label: 'Winners per set', unit: 'per set', higher: true, hint: 'Average of the last 5 sets.' },
  { id: 'pressure_pm', label: 'Plus-minus on pressure points', unit: 'per match', higher: true, hint: 'Average of the last 5 matches: deuce, deciding, break and set points.' },
];
export const goalMetric = (id: GoalMetric) => GOAL_METRICS.find((g) => g.id === id)!;

export interface GoalProgress {
  current: number | null;
  /** How many sets or matches the current value is averaged over (up to 5). */
  over: number;
  met: boolean;
  /** Distance to the target in the good direction (0 when met). */
  toGo: number;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function goalProgress(goal: Goal, sets: SetPm[], matches: MatchRow[], pts: PointRow[]): GoalProgress {
  const m = goalMetric(goal.metric);
  let values: number[];
  if (goal.metric === 'pressure_pm') {
    const recent = [...matches].sort((a, b) => matchDate(b).localeCompare(matchDate(a)));
    values = [];
    for (const mt of recent) {
      const mine = pts.filter((p) => p.match_id === mt.id);
      if (!mine.length) continue;
      const t = emptyTally();
      for (const p of mine) if (p.is_pressure) addTo(t, p);
      values.push(t.pm);
      if (values.length === 5) break;
    }
  } else {
    const last = sets.slice(-5);
    values = last.map((s) => (goal.metric === 'pm_set' ? s.pm : goal.metric === 'ue_set' ? s.errors : s.winners));
  }
  const current = avg(values);
  if (current == null) return { current: null, over: 0, met: false, toGo: 0 };
  const met = m.higher ? current >= goal.target : current <= goal.target;
  return { current, over: values.length, met, toGo: met ? 0 : Math.abs(goal.target - current) };
}

export interface Best {
  id: string;
  label: string;
  value: string;
  matchId?: string;
  detail?: string;
}

/** Personal bests: best match and set, most winners, fewest errors, best 5-set run, longest winning streak. */
export function personalBests(playerId: string, matches: MatchRow[], pts: PointRow[], sets: SetPm[], matchName: (m: MatchRow) => string): Best[] {
  const out: Best[] = [];
  const per = new Map<string, Tally>();
  for (const p of pts) {
    const t = per.get(p.match_id) ?? emptyTally();
    addTo(t, p);
    per.set(p.match_id, t);
  }
  const played = matches.filter((m) => per.has(m.id));
  const when = (m: MatchRow) => `${matchDate(m).slice(0, 10)} · ${matchName(m)}`;
  const fmt = (n: number) => (n > 0 ? `+${n}` : String(n));
  const pick = (score: (t: Tally) => number, better: (a: number, b: number) => boolean, from = played) => {
    let best: MatchRow | null = null;
    for (const m of from) if (!best || better(score(per.get(m.id)!), score(per.get(best.id)!))) best = m;
    return best;
  };
  const bm = pick((t) => t.pm, (a, b) => a > b);
  if (bm) out.push({ id: 'best-pm', label: 'Best match plus-minus', value: fmt(per.get(bm.id)!.pm), matchId: bm.id, detail: when(bm) });
  const mw = pick((t) => t.winners, (a, b) => a > b);
  if (mw) out.push({ id: 'most-w', label: 'Most winners in a match', value: String(per.get(mw.id)!.winners), matchId: mw.id, detail: when(mw) });
  const finished = played.filter((m) => m.status === 'finished');
  const fe = pick((t) => t.errors, (a, b) => a < b, finished);
  if (fe) out.push({ id: 'fewest-e', label: 'Fewest unforced errors (full match)', value: String(per.get(fe.id)!.errors), matchId: fe.id, detail: when(fe) });
  if (sets.length) {
    const bs = sets.reduce((a, b) => (b.pm > a.pm ? b : a));
    const m = matches.find((x) => x.id === bs.matchId);
    out.push({ id: 'best-set', label: 'Best set plus-minus', value: fmt(bs.pm), matchId: bs.matchId, detail: m ? `Set ${bs.setNo} · ${when(m)}` : undefined });
  }
  const smas = sets.filter((s) => s.sma5 != null);
  if (smas.length) {
    const b5 = smas.reduce((a, b) => (b.sma5! > a.sma5! ? b : a));
    out.push({ id: 'best-sma', label: 'Best 5-set average', value: (b5.sma5! > 0 ? '+' : '') + b5.sma5!.toFixed(1), detail: `ending ${b5.date}` });
  }
  // Longest run of matches won in a row (finished matches, oldest first).
  let run = 0;
  let bestRun = 0;
  for (const m of [...matches].filter((x) => x.status === 'finished' && x.winner_team).sort((a, b) => matchDate(a).localeCompare(matchDate(b)))) {
    run = m.winner_team === teamOfPlayer(m, playerId) ? run + 1 : 0;
    bestRun = Math.max(bestRun, run);
  }
  if (bestRun) out.push({ id: 'win-run', label: 'Most matches won in a row', value: String(bestRun) });
  return out;
}
