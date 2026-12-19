// Generates the demo roster and 4 tagged matches with the real scoring engine, so every
// score, server and set number in the seed is consistent. Deterministic (fixed random seed).
// Writes supabase/seed.sql and src/demo/demoData.json.
// Run: node scripts/gen-seed.ts
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyPoint,
  finalScoreText,
  initialState,
  other,
  pointContext,
  scoreText,
  type DeuceRule,
  type EngineConfig,
  type FormatId,
  type MatchState,
  type Order4,
  type Team,
} from '../src/lib/engine.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20261218);
const pickW = <T>(items: [T, number][]): T => {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [v, w] of items) {
    r -= w;
    if (r <= 0) return v;
  }
  return items[items.length - 1][0];
};
function rid(): string {
  const h = Array.from({ length: 32 }, () => Math.floor(rng() * 16).toString(16));
  h[12] = '4';
  h[16] = '89ab'[Math.floor(rng() * 4)];
  const s = h.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const created = '2026-12-01T08:00:00.000Z';
const teams = [
  { id: rid(), name: 'South Navy', roster_limit: null, created_at: created },
  { id: rid(), name: 'South Gold', roster_limit: null, created_at: created },
];
const players = [
  { id: rid(), name: 'Andi', side: 'left', win: 1.35, err: 0.8 },
  { id: rid(), name: 'Bima', side: 'right', win: 1.0, err: 1.05 },
  { id: rid(), name: 'Raka', side: 'left', win: 1.15, err: 0.9 },
  { id: rid(), name: 'Dimas', side: 'right', win: 0.85, err: 1.3 },
];
const playerRows = players.map((p) => ({
  id: p.id,
  name: p.name,
  profile_id: null,
  hand: 'R',
  preferred_side: p.side,
  goals: [],
  created_at: created,
}));
const teamPlayers = [
  { team_id: teams[0].id, player_id: players[0].id, created_at: created },
  { team_id: teams[0].id, player_id: players[1].id, created_at: created },
  { team_id: teams[1].id, player_id: players[2].id, created_at: created },
  { team_id: teams[1].id, player_id: players[3].id, created_at: created },
];

const WIN_SHOTS: [string, number][] = [
  ['smash', 3], ['vibora', 3], ['bandeja', 1.5], ['fh_volley', 3], ['bh_volley', 2], ['drop_shot', 1], ['fh', 1.5],
  ['bh', 1], ['lob', 1], ['chiquita', 0.5], ['counter_smash', 0.5], ['rulo', 0.8], ['gancho', 0.5], ['bajada', 1],
  ['serve', 0.5], ['fh_return', 0.5], ['bh_return', 0.5],
];
const ERR_SHOTS: [string, number][] = [
  ['fh', 3], ['bh', 3], ['bandeja', 2], ['vibora', 2], ['fh_volley', 2], ['bh_volley', 2], ['lob', 1.5], ['chiquita', 1],
  ['fh_return', 2], ['bh_return', 2.5], ['smash', 1.5], ['drop_shot', 1], ['serve', 0.8], ['bajada', 0.8], ['rulo', 0.3],
  ['gancho', 0.3], ['counter_smash', 0.3],
];

interface Plan {
  date: string;
  type: string;
  category: string;
  level: number;
  format: FormatId;
  deuce: DeuceRule;
  source: string;
  venue: string | null;
  tournament: string | null;
  round: string | null;
  video_url: string | null;
  /** Set scores from Team A's side: "6-4", "7-6", "3-6", "8-6", or "STB-A" / "STB-B". */
  sets: string[];
}

const plans: Plan[] = [
  { date: '2026-12-10T02:00:00.000Z', type: 'training', category: 'Training', level: 3, format: 'bo3', deuce: 'golden', source: 'live', venue: 'South Padel Academy', tournament: null, round: null, video_url: null, sets: ['6-4', '6-3'] },
  { date: '2026-12-12T12:00:00.000Z', type: 'league', category: 'Gold', level: 5, format: 'bo3_stb', deuce: 'golden', source: 'own_video', venue: 'South Padel Academy', tournament: 'Demo League', round: 'Week 1', video_url: null, sets: ['4-6', '6-3', 'STB-A'] },
  { date: '2026-12-15T09:00:00.000Z', type: 'tournament', category: 'Silver', level: 5, format: 'race8', deuce: 'star', source: 'youtube', venue: null, tournament: 'Demo Open', round: 'QF', video_url: 'https://www.youtube.com/watch?v=demo', sets: ['8-6'] },
  { date: '2026-12-17T13:00:00.000Z', type: 'social', category: 'Bronze', level: 3, format: 'bo3', deuce: 'advantage', source: 'live', venue: 'South Padel Academy', tournament: null, round: null, video_url: null, sets: ['7-6', '3-6', '6-2'] },
];

/** Game winners for one set, so that the set ends exactly on its last game. */
function gameWinners(spec: string, race?: number): Team[] {
  if (spec.startsWith('STB-')) return [spec.slice(4) as Team];
  const [a, b] = spec.split('-').map(Number);
  const w: Team = a > b ? 'A' : 'B';
  const l = other(w);
  const wg = Math.max(a, b);
  const lg = Math.min(a, b);
  const rep = (t: Team, n: number) => Array.from({ length: n }, () => t);
  if (race) return [...shuffle([...rep(w, wg - 1), ...rep(l, lg)]), w];
  if (wg === 6) return [...shuffle([...rep(w, 5), ...rep(l, lg)]), w];
  if (wg === 7 && lg === 5) return [...shuffle([...rep(w, 5), ...rep(l, 5)]), w, w];
  if (wg === 7 && lg === 6) return [...shuffle([...rep(w, 5), ...rep(l, 5)]), ...shuffle([w, l]), w];
  throw new Error(`Unsupported set ${spec}`);
}

const allMatches: Record<string, unknown>[] = [];
const allPoints: Record<string, unknown>[] = [];

for (const plan of plans) {
  const slots = { A: [players[0].id, players[1].id] as [string, string], B: [players[2].id, players[3].id] as [string, string] };
  const first = [players[0], players[1], players[2], players[3]][Math.floor(rng() * 4)];
  const firstTeam: Team = slots.A.includes(first.id) ? 'A' : 'B';
  const second = slots[other(firstTeam)][Math.floor(rng() * 2)];
  const partner = (id: string) => {
    const t: Team = slots.A.includes(id) ? 'A' : 'B';
    return slots[t][0] === id ? slots[t][1] : slots[t][0];
  };
  const order: Order4 = [first.id, second, partner(first.id), partner(second)];
  const cfg: EngineConfig = { format: plan.format, deuceRule: plan.deuce, slots, serverOrder: order, serverChanges: [] };
  const race = plan.format.startsWith('race') ? Number(plan.format.slice(4)) : undefined;
  const matchId = rid();
  let t = Date.parse(plan.date);
  let s: MatchState = initialState();
  let seq = 0;

  for (const spec of plan.sets) {
    for (const gw of gameWinners(spec, race)) {
      // Replay the game until the planned team wins it (deterministic retries).
      for (let attempt = 0; ; attempt++) {
        const startGame = s.gameIndex;
        let g = s;
        const pts: Record<string, unknown>[] = [];
        let gt = t;
        while (g.gameIndex === startGame && !g.finished) {
          const ctx = pointContext(g, cfg);
          const pw: Team = rng() < 0.62 ? gw : other(gw);
          const winnerTag = rng() < 0.42;
          const tagTeam: Team = winnerTag ? pw : other(pw);
          const [p1, p2] = slots[tagTeam].map((id) => players.find((p) => p.id === id)!);
          const wt = winnerTag ? [p1.win, p2.win] : [p1.err, p2.err];
          const pl = pickW<typeof p1>([[p1, wt[0]], [p2, wt[1]]]);
          const outcome = winnerTag ? 'winner' : 'error';
          // Every point is fully described, as the tagging screen now requires. Court spots are
          // stored from the hitter's view: "opp:" = the opponents' half, "own:" = the hitter's half.
          const shot = pickW(winnerTag ? WIN_SHOTS : ERR_SHOTS);
          const opp: Team = other(tagTeam);
          let bounce: string | null = null;
          let missDir: string | null = null;
          let missSpot: string | null = null;
          if (winnerTag) bounce = `opp:${pickW([['net-left', 1], ['net-right', 1], ['back-left', 1.4], ['back-right', 1.4]])}`;
          else {
            missDir = pickW([['net', 4], ['long', 3], ['left', 1.5], ['right', 1.5]]);
            if (missDir === 'net') missSpot = `own:${rng() < 0.5 ? 'net-left' : 'net-right'}`;
            else if (missDir === 'long') missSpot = rng() < 0.3 ? 'opp:out' : `opp:back-${1 + Math.floor(rng() * 5)}`;
            else missSpot = rng() < 0.15 ? 'opp:out' : rng() < 0.6 ? `opp:side-${missDir}-${1 + Math.floor(rng() * 2)}` : `opp:fence-${missDir}`;
          }
          gt += Math.round((22 + rng() * 38) * 1000);
          const next = applyPoint(g, cfg, outcome === 'winner' ? tagTeam : opp);
          pts.push({
            client_uuid: rid(),
            match_id: matchId,
            seq: 0,
            set_no: ctx.setNo,
            game_no: ctx.gameNo,
            player_id: pl.id,
            team: tagTeam,
            outcome,
            shot,
            miss_dir: missDir,
            bounce_zone: bounce,
            miss_spot: missSpot,
            server_id: ctx.serverId,
            score_before: ctx.scoreBefore,
            score_after: scoreText(next),
            is_pressure: ctx.isPressure,
            created_at: new Date(gt).toISOString(),
          });
          g = next;
        }
        const last = pts[pts.length - 1];
        const lastWinner: Team = last.outcome === 'winner' ? (last.team as Team) : other(last.team as Team);
        if (lastWinner === gw || attempt > 200) {
          for (const p of pts) p.seq = ++seq;
          allPoints.push(...pts);
          s = g;
          t = gt + 60000;
          break;
        }
      }
    }
    t += 90000;
  }
  if (!s.finished) throw new Error('Plan did not finish the match');
  allMatches.push({
    id: matchId,
    type: plan.type,
    category: plan.category,
    level: plan.level,
    format: plan.format,
    deuce_rule: plan.deuce,
    source: plan.source,
    video_url: plan.video_url,
    tagger_id: null,
    tagger_name: 'Demo coach',
    team_a_id: teams[0].id,
    team_b_id: teams[1].id,
    a_left_id: slots.A[0],
    a_right_id: slots.A[1],
    b_left_id: slots.B[0],
    b_right_id: slots.B[1],
    server_order: order,
    server_changes: [],
    status: 'finished',
    winner_team: s.winner,
    score_summary: finalScoreText(s),
    tournament: plan.tournament,
    round: plan.round,
    venue: plan.venue,
    court: plan.venue ? 'Court 1' : null,
    indoor: plan.venue ? true : null,
    outside_play: plan.venue ? 'none' : null,
    ball_brand: null,
    new_balls: null,
    court_speed: null,
    time_of_day: null,
    notes: 'Demo match generated for testing',
    started_at: plan.date,
    ended_at: new Date(t).toISOString(),
    created_at: plan.date,
  });
}

const data = { teams, players: playerRows, team_players: teamPlayers, matches: allMatches, points: allPoints };
mkdirSync(join(root, 'src/demo'), { recursive: true });
writeFileSync(join(root, 'src/demo/demoData.json'), JSON.stringify(data));

const lit = (v: unknown): string => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'object') return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
};
function inserts(table: string, rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const chunks: string[] = [];
  for (let i = 0; i < rows.length; i += 200) {
    const vals = rows.slice(i, i + 200).map((r) => `  (${cols.map((c) => lit(r[c])).join(', ')})`).join(',\n');
    chunks.push(`insert into public.${table} (${cols.join(', ')}) values\n${vals}\non conflict do nothing;`);
  }
  return chunks.join('\n\n');
}

const sql = [
  '-- Demo data for Padel Stats: 2 teams, 4 players, 4 tagged matches (generated by scripts/gen-seed.ts).',
  '-- No user accounts here: add people in the Supabase dashboard (README, Add players and users). Passwords never go in git.',
  inserts('teams', teams),
  inserts('players', playerRows),
  inserts('team_players', teamPlayers),
  inserts('matches', allMatches),
  inserts('points', allPoints),
  '',
].join('\n\n');
writeFileSync(join(root, 'supabase/seed.sql'), sql);
console.log(`Seed: ${teams.length} teams, ${playerRows.length} players, ${allMatches.length} matches, ${allPoints.length} points`);
for (const m of allMatches) console.log(` - ${m.type} ${m.format} ${m.deuce_rule}: ${m.score_summary}`);
