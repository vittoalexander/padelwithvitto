import { bounceLabel, missDirLabel, missSpotLabel, shotLabel, sourceLabel, typeLabel } from './catalog';
import { matchDate, sortPoints } from './matchData';
import { servingContext } from './stats';
import type { MatchRow, PlayerRow, PointRow, TeamRow } from './types';

export const CSV_HEADERS = [
  'Match date', 'Match', 'Type', 'Category', 'Level', 'Source', 'Set', 'Game', 'Point', 'Tagged at',
  'Player', 'Team', 'Side', 'Outcome', 'Plus-minus', 'Shot', 'Miss direction', 'First bounce', 'Miss spot',
  'Server', 'Serve or return', 'Score before', 'Score after', 'Pressure point', 'Match ID', 'Point ID',
];

export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Local date-time Google Sheets reads as a date-time: 2026-12-18 14:03:22 */
export function sheetDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
export function sheetDate(iso: string): string {
  return sheetDateTime(iso).slice(0, 10);
}

export interface Lookups {
  players: Map<string, PlayerRow>;
  teams: Map<string, TeamRow>;
}

/** Side names: the team names, or the pairs when both sides come from the same team. */
export function sideNamesOf(m: MatchRow, lk: Lookups): Record<'A' | 'B', string> {
  const pn = (id: string) => lk.players.get(id)?.name ?? '?';
  if (m.team_a_id === m.team_b_id) return { A: `${pn(m.a_left_id)} / ${pn(m.a_right_id)}`, B: `${pn(m.b_left_id)} / ${pn(m.b_right_id)}` };
  return { A: lk.teams.get(m.team_a_id)?.name ?? 'Team A', B: lk.teams.get(m.team_b_id)?.name ?? 'Team B' };
}

export function matchTitle(m: MatchRow, lk: Lookups): string {
  const n = sideNamesOf(m, lk);
  return `${n.A} vs ${n.B}`;
}

/** One row per point, oldest match first. */
export function pointsCsv(matches: MatchRow[], points: PointRow[], lk: Lookups): string {
  const byMatch = new Map(matches.map((m) => [m.id, m]));
  const ordered = [...matches].sort((a, b) => matchDate(a).localeCompare(matchDate(b)));
  const rows: unknown[][] = [CSV_HEADERS];
  for (const m of ordered) {
    const pts = sortPoints(points.filter((p) => p.match_id === m.id));
    for (const p of pts) {
      const ctx = servingContext(byMatch.get(p.match_id)!, p);
      const sides = sideNamesOf(m, lk);
      rows.push([
        sheetDate(matchDate(m)),
        matchTitle(m, lk),
        typeLabel(m.type),
        m.category,
        m.level,
        sourceLabel(m.source),
        p.set_no,
        p.game_no,
        p.seq,
        sheetDateTime(p.created_at),
        lk.players.get(p.player_id)?.name ?? p.player_id,
        sides[p.team],
        p.team,
        p.outcome === 'winner' ? 'Winner' : 'Unforced error',
        p.outcome === 'winner' ? 1 : -1,
        shotLabel(p.shot),
        missDirLabel(p.miss_dir),
        bounceLabel(p.bounce_zone, p.team),
        missSpotLabel(p.miss_spot, p.team),
        p.server_id ? lk.players.get(p.server_id)?.name ?? '' : '',
        ctx === 'serve' ? 'Serve' : ctx === 'return' ? 'Return' : '',
        p.score_before,
        p.score_after,
        p.is_pressure,
        m.id,
        p.client_uuid,
      ]);
    }
  }
  return toCsv(rows);
}

/** Minimal RFC 4180 parser, used by tests to read an export back. */
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      out.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    out.push(row);
  }
  return out;
}

export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function safeFileName(s: string): string {
  return s.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'export';
}
