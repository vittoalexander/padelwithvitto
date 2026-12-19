-- Hardening from Supabase's security and performance advisors. Same rules as before, checked faster and with less exposed.
-- 1. The role helpers move to a private schema: the security rules still use them, the web API can no longer call them.
-- 2. Every rule wraps auth.uid() and the helpers in (select ...), so Postgres checks them once per query, not once per row.
-- 3. Trigger functions cannot be called through the API, and every function has a fixed search_path.
-- 4. Indexes on the foreign keys the advisor listed.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

alter function public.app_role() set schema private;
alter function public.is_admin() set schema private;
alter function public.is_staff() set schema private;
alter function public.my_player_id() set schema private;
alter function private.app_role() set search_path = '';
alter function private.is_admin() set search_path = '';
alter function private.is_staff() set search_path = '';
alter function private.my_player_id() set search_path = '';
revoke execute on function private.app_role(), private.is_admin(), private.is_staff(), private.my_player_id() from public, anon;
grant execute on function private.app_role(), private.is_admin(), private.is_staff(), private.my_player_id() to authenticated;

-- The role guard called public.is_admin(), which has moved.
create or replace function public.guard_profile_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not private.is_admin() then
    raise exception 'Only an admin can change roles' using errcode = '42501';
  end if;
  return new;
end $$;

alter function public.touch_updated_at() set search_path = '';
alter function public.handle_new_user() set search_path = '';

-- Triggers fire without EXECUTE rights, so nobody needs to call these directly.
revoke execute on function public.handle_new_user(), public.guard_profile_role(), public.touch_updated_at() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.handle_new_user() to supabase_auth_admin;
  end if;
end $$;

-- ---------- Rules, rewritten with (select ...) ----------

drop policy profiles_select on public.profiles;
drop policy profiles_update on public.profiles;
drop policy profiles_delete on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_staff()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));
create policy profiles_delete on public.profiles for delete to authenticated
  using ((select private.is_admin()));

drop policy teams_select on public.teams;
drop policy teams_insert on public.teams;
drop policy teams_update on public.teams;
drop policy teams_delete on public.teams;
create policy teams_select on public.teams for select to authenticated
  using (
    (select private.is_staff())
    or exists (select 1 from public.matches m where m.team_a_id = teams.id or m.team_b_id = teams.id)
  );
create policy teams_insert on public.teams for insert to authenticated with check ((select private.is_staff()));
create policy teams_update on public.teams for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy teams_delete on public.teams for delete to authenticated using ((select private.is_admin()));

drop policy players_select on public.players;
drop policy players_insert on public.players;
drop policy players_update on public.players;
drop policy players_delete on public.players;
create policy players_select on public.players for select to authenticated
  using ((select private.is_staff()) or profile_id = (select auth.uid()));
create policy players_insert on public.players for insert to authenticated with check ((select private.is_staff()));
create policy players_update on public.players for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy players_delete on public.players for delete to authenticated using ((select private.is_admin()));

drop policy team_players_select on public.team_players;
drop policy team_players_insert on public.team_players;
drop policy team_players_update on public.team_players;
drop policy team_players_delete on public.team_players;
create policy team_players_select on public.team_players for select to authenticated
  using ((select private.is_staff()) or player_id = (select private.my_player_id()));
create policy team_players_insert on public.team_players for insert to authenticated with check ((select private.is_staff()));
create policy team_players_update on public.team_players for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy team_players_delete on public.team_players for delete to authenticated using ((select private.is_staff()));

drop policy matches_select on public.matches;
drop policy matches_insert on public.matches;
drop policy matches_update on public.matches;
drop policy matches_delete on public.matches;
create policy matches_select on public.matches for select to authenticated
  using (
    (select private.is_staff())
    or (select private.my_player_id()) in (a_left_id, a_right_id, b_left_id, b_right_id)
  );
create policy matches_insert on public.matches for insert to authenticated
  with check ((select private.is_admin()) or ((select private.is_staff()) and tagger_id = (select auth.uid())));
create policy matches_update on public.matches for update to authenticated
  using ((select private.is_admin()) or ((select private.is_staff()) and tagger_id = (select auth.uid())))
  with check ((select private.is_admin()) or ((select private.is_staff()) and tagger_id = (select auth.uid())));
create policy matches_delete on public.matches for delete to authenticated
  using ((select private.is_admin()) or ((select private.is_staff()) and tagger_id = (select auth.uid())));

drop policy points_select on public.points;
drop policy points_insert on public.points;
drop policy points_update on public.points;
drop policy points_delete on public.points;
create policy points_select on public.points for select to authenticated
  using ((select private.is_staff()) or player_id = (select private.my_player_id()));
create policy points_insert on public.points for insert to authenticated
  with check (
    (select private.is_admin())
    or ((select private.is_staff()) and exists (select 1 from public.matches m where m.id = match_id and m.tagger_id = (select auth.uid())))
  );
create policy points_update on public.points for update to authenticated
  using (
    (select private.is_admin())
    or ((select private.is_staff()) and exists (select 1 from public.matches m where m.id = match_id and m.tagger_id = (select auth.uid())))
  )
  with check (
    (select private.is_admin())
    or ((select private.is_staff()) and exists (select 1 from public.matches m where m.id = match_id and m.tagger_id = (select auth.uid())))
  );
create policy points_delete on public.points for delete to authenticated
  using (
    (select private.is_admin())
    or ((select private.is_staff()) and exists (select 1 from public.matches m where m.id = match_id and m.tagger_id = (select auth.uid())))
  );

-- ---------- Indexes on foreign keys ----------

create index if not exists matches_tagger_idx on public.matches (tagger_id);
create index if not exists matches_team_a_idx on public.matches (team_a_id);
create index if not exists matches_team_b_idx on public.matches (team_b_id);
create index if not exists matches_a_left_idx on public.matches (a_left_id);
create index if not exists matches_a_right_idx on public.matches (a_right_id);
create index if not exists matches_b_left_idx on public.matches (b_left_id);
create index if not exists matches_b_right_idx on public.matches (b_right_id);
create index if not exists points_server_idx on public.points (server_id);
create index if not exists team_players_player_idx on public.team_players (player_id);
