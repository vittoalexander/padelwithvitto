import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import type { MatchRow, PlayerRow, Profile, TeamPlayerRow, TeamRow } from './types';
import type { Team } from './engine';

type SideFields = Pick<MatchRow, 'team_a_id' | 'team_b_id' | 'a_left_id' | 'a_right_id' | 'b_left_id' | 'b_right_id'>;

export interface LookupData {
  ready: boolean;
  teams: TeamRow[];
  players: PlayerRow[];
  teamPlayers: TeamPlayerRow[];
  profiles: Profile[];
  teamById: Map<string, TeamRow>;
  playerById: Map<string, PlayerRow>;
  playersOfTeam(teamId: string): PlayerRow[];
  playerName(id: string | null | undefined): string;
  teamName(id: string | null | undefined): string;
  /**
   * Names of the two sides of a match: the team names, or the pairs ("Andi / Bima") when both
   * sides come from the same team (a training match inside one squad).
   */
  sideNames(m: SideFields): Record<Team, string>;
}

export function useLookups(): LookupData {
  const teams = useLiveQuery(() => db.teams.orderBy('name').toArray(), []);
  const players = useLiveQuery(() => db.players.orderBy('name').toArray(), []);
  const teamPlayers = useLiveQuery(() => db.team_players.toArray(), []);
  const profiles = useLiveQuery(() => db.profiles.toArray(), []);
  return useMemo(() => {
    const t = teams ?? [];
    const p = players ?? [];
    const tp = teamPlayers ?? [];
    const teamById = new Map(t.map((x) => [x.id, x]));
    const playerById = new Map(p.map((x) => [x.id, x]));
    const playerName = (id: string | null | undefined) => (id ? playerById.get(id)?.name ?? 'Unknown player' : '');
    const teamName = (id: string | null | undefined) => (id ? teamById.get(id)?.name ?? 'Unknown team' : '');
    return {
      ready: !!(teams && players && teamPlayers),
      teams: t,
      players: p,
      teamPlayers: tp,
      profiles: profiles ?? [],
      teamById,
      playerById,
      playersOfTeam: (teamId: string) =>
        tp
          .filter((x) => x.team_id === teamId)
          .map((x) => playerById.get(x.player_id))
          .filter((x): x is PlayerRow => !!x)
          .sort((a, b) => sideRank(a) - sideRank(b) || a.name.localeCompare(b.name)),
      playerName,
      teamName,
      sideNames: (m: SideFields) =>
        m.team_a_id && m.team_a_id === m.team_b_id
          ? { A: `${playerName(m.a_left_id)} / ${playerName(m.a_right_id)}`, B: `${playerName(m.b_left_id)} / ${playerName(m.b_right_id)}` }
          : { A: teamName(m.team_a_id), B: teamName(m.team_b_id) },
    };
  }, [teams, players, teamPlayers, profiles]);
}

const sideRank = (p: PlayerRow) => (p.preferred_side === 'left' ? 0 : p.preferred_side === 'right' ? 1 : 2);

/** True while the media query matches, e.g. useMediaQuery('(max-width: 640px)') for phones. */
export function useMediaQuery(query: string): boolean {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function fmtClock(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const mm = String(m).padStart(2, '0');
  return h ? `${h}:${mm}:${String(ss).padStart(2, '0')}` : `${m}:${String(ss).padStart(2, '0')}`;
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function useStoredState<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  return [
    v,
    (next: T) => {
      setV(next);
      localStorage.setItem(key, JSON.stringify(next));
    },
  ];
}
