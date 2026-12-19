-- Phase 3: match level on the Playtomic 1-7 scale, court spots from the hitter's view,
-- four different players per match, player goals and team roster limits.

-- 1. Level 1-7 (the 4 players' average Playtomic level, rounded). Old 1-5 levels move to the
--    nearest new level: 1 Beginner -> 1, 2 Club -> 3, 3 Strong club -> 5, 4 National -> 6, 5 Pro -> 7.
alter table public.matches drop constraint if exists matches_level_check;
update public.matches
  set level = case level when 2 then 3 when 3 then 5 when 4 then 6 when 5 then 7 else level end
  where level between 2 and 5;
alter table public.matches add constraint matches_level_check check (level between 1 and 7);

-- 2. Court spots are stored from the hitter's view: "opp:back-2" (opponents' half),
--    "own:net-left" (own half). Old codes named the half by team ("A:back-4"), with left and
--    right as that half's own team saw them: on the opponents' half left and right swap, and
--    back glass panel n becomes 6 - n.
create or replace function private.pov_spot(code text, hitter text) returns text
language sql immutable set search_path = '' as $$
  select case
    when code is null or code !~ '^[AB]:' then code
    when split_part(code, ':', 1) = hitter then 'own:' || split_part(code, ':', 2)
    when split_part(code, ':', 2) ~ '^back-[1-5]$' then 'opp:back-' || (6 - substr(split_part(code, ':', 2), 6, 1)::int)::text
    else 'opp:' || replace(replace(replace(split_part(code, ':', 2), 'left', '#'), 'right', 'left'), '#', 'right')
  end
$$;
update public.points
  set bounce_zone = private.pov_spot(bounce_zone, team), miss_spot = private.pov_spot(miss_spot, team)
  where bounce_zone ~ '^[AB]:' or miss_spot ~ '^[AB]:';
drop function private.pov_spot(text, text);

-- 3. Four different players on court. (The same team may play itself, e.g. in training.)
alter table public.matches add constraint matches_distinct_players check (
  a_left_id <> a_right_id and a_left_id <> b_left_id and a_left_id <> b_right_id
  and a_right_id <> b_left_id and a_right_id <> b_right_id and b_left_id <> b_right_id
) not valid;

-- 4. Player goals, set by a coach: [{ "id", "metric", "target", "note", "created_at" }].
--    The player reads them with their own player row; only staff can change them.
alter table public.players add column if not exists goals jsonb not null default '[]'::jsonb;
alter table public.players add constraint players_goals_array check (jsonb_typeof(goals) = 'array');

-- 5. Optional roster limit per team (the app warns and blocks adding more players).
alter table public.teams add column if not exists roster_limit smallint;
alter table public.teams add constraint teams_roster_limit_range check (roster_limit is null or roster_limit between 2 and 60);
