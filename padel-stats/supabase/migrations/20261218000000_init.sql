-- Padel Stats by Coach Putra: schema, row level security, roles.
-- Roles: admin = everything; coach = create matches and tag; player = read only their own stats.

-- gen_random_uuid() is built into Postgres 13+, no extension needed.

-- ---------- Tables ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role text not null default 'player' check (role in ('admin', 'coach', 'player')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  profile_id uuid unique references public.profiles (id) on delete set null,
  hand text check (hand in ('R', 'L')),
  preferred_side text check (preferred_side in ('left', 'right')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.team_players (
  team_id uuid not null references public.teams (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (team_id, player_id)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('training', 'tournament', 'league', 'social')),
  category text not null check (category in ('Pro', 'Open', 'Gold', 'Silver', 'Bronze', 'Training')),
  level smallint not null check (level between 1 and 5),
  format text not null check (format in ('bo3', 'bo3_stb', 'race4', 'race6', 'race8', 'race9')),
  deuce_rule text not null check (deuce_rule in ('advantage', 'star', 'silver', 'golden')),
  source text not null check (source in ('live', 'own_video', 'youtube')),
  video_url text,
  tagger_id uuid references public.profiles (id) on delete set null default auth.uid(),
  tagger_name text,
  team_a_id uuid not null references public.teams (id),
  team_b_id uuid not null references public.teams (id),
  a_left_id uuid not null references public.players (id),
  a_right_id uuid not null references public.players (id),
  b_left_id uuid not null references public.players (id),
  b_right_id uuid not null references public.players (id),
  server_order jsonb,
  server_changes jsonb not null default '[]'::jsonb,
  status text not null default 'live' check (status in ('setup', 'live', 'finished')),
  winner_team text check (winner_team in ('A', 'B')),
  score_summary text,
  -- Optional details
  tournament text,
  round text,
  venue text,
  court text,
  indoor boolean,
  outside_play text check (outside_play in ('none', 'por3', 'por4', 'both')),
  ball_brand text,
  new_balls boolean,
  court_speed text check (court_speed in ('slow', 'medium', 'fast')),
  time_of_day text check (time_of_day in ('morning', 'afternoon', 'evening', 'night')),
  notes text,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row per point. client_uuid is made on the iPad, so a retried sync can never duplicate a point.
create table public.points (
  client_uuid uuid primary key,
  match_id uuid not null references public.matches (id) on delete cascade,
  seq integer not null check (seq > 0),
  set_no smallint not null,
  game_no smallint not null,
  player_id uuid not null references public.players (id),
  team text not null check (team in ('A', 'B')),
  outcome text not null check (outcome in ('winner', 'error')),
  shot text,
  miss_dir text check (miss_dir in ('long', 'left', 'right', 'net')),
  bounce_zone text,
  miss_spot text,
  server_id uuid references public.players (id),
  score_before text,
  score_after text,
  is_pressure boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index points_match_seq_idx on public.points (match_id, seq);
create index points_player_idx on public.points (player_id);
create index points_updated_idx on public.points (updated_at);
create index matches_created_idx on public.matches (created_at);

-- ---------- updated_at is always the server's clock (used for incremental sync) ----------

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

create trigger profiles_touch before insert or update on public.profiles for each row execute function public.touch_updated_at();
create trigger teams_touch before insert or update on public.teams for each row execute function public.touch_updated_at();
create trigger players_touch before insert or update on public.players for each row execute function public.touch_updated_at();
create trigger team_players_touch before insert or update on public.team_players for each row execute function public.touch_updated_at();
create trigger matches_touch before insert or update on public.matches for each row execute function public.touch_updated_at();
create trigger points_touch before insert or update on public.points for each row execute function public.touch_updated_at();

-- ---------- Role helpers (security definer: they read profiles without tripping its RLS) ----------

create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('admin', 'coach') from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.my_player_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.players where profile_id = auth.uid() limit 1
$$;

-- New sign-ups get a profile. The role comes from app_metadata (only an admin or the
-- service role can set it), never from user_metadata, so nobody can sign up as admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r text := coalesce(new.raw_app_meta_data ->> 'role', 'player');
begin
  if r not in ('admin', 'coach', 'player') then r := 'player'; end if;
  insert into public.profiles (id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)), r)
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Only an admin may change a role. SQL run by the project owner (no signed-in user) is allowed.
create or replace function public.guard_profile_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only an admin can change roles' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger profiles_guard_role before update on public.profiles
for each row execute function public.guard_profile_role();

-- ---------- Row level security ----------

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.team_players enable row level security;
alter table public.matches enable row level security;
alter table public.points enable row level security;

-- profiles: you see yourself; staff see everyone (for tagger names); only admin edits others.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
create policy profiles_delete on public.profiles for delete to authenticated
  using (public.is_admin());

-- teams: staff see and edit all; a player sees only teams from their own matches.
create policy teams_select on public.teams for select to authenticated
  using (
    public.is_staff()
    or exists (select 1 from public.matches m where m.team_a_id = teams.id or m.team_b_id = teams.id)
  );
create policy teams_insert on public.teams for insert to authenticated with check (public.is_staff());
create policy teams_update on public.teams for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy teams_delete on public.teams for delete to authenticated using (public.is_admin());

-- players: staff see all; a player sees only their own player row.
create policy players_select on public.players for select to authenticated
  using (public.is_staff() or profile_id = auth.uid());
create policy players_insert on public.players for insert to authenticated with check (public.is_staff());
create policy players_update on public.players for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy players_delete on public.players for delete to authenticated using (public.is_admin());

create policy team_players_select on public.team_players for select to authenticated
  using (public.is_staff() or player_id = public.my_player_id());
create policy team_players_insert on public.team_players for insert to authenticated with check (public.is_staff());
create policy team_players_update on public.team_players for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy team_players_delete on public.team_players for delete to authenticated using (public.is_staff());

-- matches: staff read all; a player reads matches they played in.
-- A coach writes only matches they tag; admin writes all.
create policy matches_select on public.matches for select to authenticated
  using (
    public.is_staff()
    or public.my_player_id() in (a_left_id, a_right_id, b_left_id, b_right_id)
  );
create policy matches_insert on public.matches for insert to authenticated
  with check (public.is_admin() or (public.is_staff() and tagger_id = auth.uid()));
create policy matches_update on public.matches for update to authenticated
  using (public.is_admin() or (public.is_staff() and tagger_id = auth.uid()))
  with check (public.is_admin() or (public.is_staff() and tagger_id = auth.uid()));
create policy matches_delete on public.matches for delete to authenticated
  using (public.is_admin() or (public.is_staff() and tagger_id = auth.uid()));

-- points: staff read all; a player reads only their own points (their own stats).
create policy points_select on public.points for select to authenticated
  using (public.is_staff() or player_id = public.my_player_id());
create policy points_insert on public.points for insert to authenticated
  with check (
    public.is_admin()
    or (public.is_staff() and exists (select 1 from public.matches m where m.id = match_id and m.tagger_id = auth.uid()))
  );
create policy points_update on public.points for update to authenticated
  using (
    public.is_admin()
    or (public.is_staff() and exists (select 1 from public.matches m where m.id = match_id and m.tagger_id = auth.uid()))
  )
  with check (
    public.is_admin()
    or (public.is_staff() and exists (select 1 from public.matches m where m.id = match_id and m.tagger_id = auth.uid()))
  );
create policy points_delete on public.points for delete to authenticated
  using (
    public.is_admin()
    or (public.is_staff() and exists (select 1 from public.matches m where m.id = match_id and m.tagger_id = auth.uid()))
  );

-- ---------- Grants: signed-in users only; anonymous visitors get nothing ----------

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on public.teams, public.players, public.team_players, public.matches, public.points to authenticated;
grant select, update on public.profiles to authenticated;
grant execute on function public.app_role(), public.is_admin(), public.is_staff(), public.my_player_id() to authenticated;
