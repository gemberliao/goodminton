-- Apply after supabase_game_pets_migration.sql and the game-result migrations.
begin;
set local lock_timeout = '5s';

create table if not exists goodminton_private.pet_bonds (
  user_id uuid not null,
  pet_id text not null,
  points integer not null default 0 check (points between 0 and 180),
  primary key (user_id, pet_id),
  foreign key (user_id, pet_id) references goodminton_private.pet_inventory(user_id,pet_id) on delete cascade
);
create table if not exists goodminton_private.pet_bond_claims (
  user_id uuid not null,
  pet_id text not null,
  local_day date not null,
  kind text not null check (kind in ('walk','pet','grab','match')),
  points integer not null check (points between 1 and 12),
  game_result_id uuid unique,
  check ((kind = 'match') = (game_result_id is not null)),
  primary key (user_id,local_day,kind),
  foreign key (user_id,pet_id) references goodminton_private.pet_inventory(user_id,pet_id) on delete cascade
);
alter table goodminton_private.pet_bonds enable row level security;
alter table goodminton_private.pet_bond_claims enable row level security;
revoke all on table goodminton_private.pet_bonds, goodminton_private.pet_bond_claims from public,anon,authenticated;

create or replace function goodminton_private.get_pet_bonds()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  player uuid := public.goodminton_current_profile_id();
  today date := (pg_catalog.statement_timestamp() at time zone 'Asia/Taipei')::date;
begin
  if player is null then raise exception 'PROFILE_NOT_FOUND' using errcode = '42501'; end if;
  return jsonb_build_object(
    'date', today,
    'earned', coalesce((select sum(points) from goodminton_private.pet_bond_claims where user_id=player and local_day=today), 0),
    'claimed', coalesce((select jsonb_agg(kind order by kind) from goodminton_private.pet_bond_claims where user_id=player and local_day=today), '[]'::jsonb),
    'points', coalesce((select jsonb_object_agg(pet_id,points) from goodminton_private.pet_bonds where user_id=player), '{}'::jsonb)
  );
end
$$;

create or replace function goodminton_private.claim_pet_bond(activity_kind text, target_pet_id text, completed_game_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  player uuid := public.goodminton_current_profile_id();
  today date := (pg_catalog.statement_timestamp() at time zone 'Asia/Taipei')::date;
  offered integer := case activity_kind when 'walk' then 4 when 'pet' then 6 when 'grab' then 8 when 'match' then 12 end;
  already integer;
  previous integer;
  earned integer;
begin
  if player is null then raise exception 'PROFILE_NOT_FOUND' using errcode = '42501'; end if;
  if offered is null or target_pet_id is null or ((activity_kind='match') <> (completed_game_id is not null))
    then raise exception 'INVALID_PET_BOND_EVENT' using errcode = '22023'; end if;
  -- Multiple tabs and retries must not race past the daily or per-pet ceilings.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(player::text, 818439));
  if not exists (select 1 from goodminton_private.pet_inventory i where i.user_id=player and i.pet_id=target_pet_id)
    then return jsonb_build_object('awarded',0,'state',goodminton_private.get_pet_bonds()); end if;
  -- A claimant may only credit their visible companion. If the companion
  -- changed during the match, the client must not redirect the points.
  if not exists (select 1 from goodminton_private.pet_preferences p where p.user_id=player and p.equipped_pet_id=target_pet_id and p.visible)
    then return jsonb_build_object('awarded',0,'state',goodminton_private.get_pet_bonds()); end if;
  if activity_kind='match' then
    if not exists (select 1 from public.game_results g where g.id=completed_game_id and g.user_id=player
      and (g.played_at at time zone 'Asia/Taipei')::date=today)
      or exists (select 1 from goodminton_private.pet_bond_claims where game_result_id=completed_game_id)
      then return jsonb_build_object('awarded',0,'state',goodminton_private.get_pet_bonds()); end if;
  end if;

  if exists (select 1 from goodminton_private.pet_bond_claims where user_id=player and local_day=today and kind=activity_kind)
    then return jsonb_build_object('awarded',0,'state',goodminton_private.get_pet_bonds()); end if;
  select coalesce(sum(points),0) into already from goodminton_private.pet_bond_claims where user_id=player and local_day=today;
  select coalesce((select points from goodminton_private.pet_bonds where user_id=player and pet_id=target_pet_id),0) into previous;
  earned := least(offered,30-already,180-previous);
  if earned<=0 then return jsonb_build_object('awarded',0,'state',goodminton_private.get_pet_bonds()); end if;
  insert into goodminton_private.pet_bond_claims (user_id,pet_id,local_day,kind,points,game_result_id)
    values (player,target_pet_id,today,activity_kind,earned,completed_game_id);
  insert into goodminton_private.pet_bonds as b (user_id,pet_id,points)
    values (player,target_pet_id,earned)
    on conflict (user_id,pet_id) do update set points=b.points+excluded.points;
  return jsonb_build_object('awarded',earned,'state',goodminton_private.get_pet_bonds());
end
$$;

create or replace function public.goodminton_get_pet_bonds()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select goodminton_private.get_pet_bonds(); $$;
create or replace function public.goodminton_claim_pet_bond(activity_kind text,target_pet_id text,completed_game_id uuid default null)
returns jsonb language sql security invoker set search_path = ''
as $$ select goodminton_private.claim_pet_bond(activity_kind,target_pet_id,completed_game_id); $$;

revoke all on function goodminton_private.get_pet_bonds(),goodminton_private.claim_pet_bond(text,text,uuid),
  public.goodminton_get_pet_bonds(),public.goodminton_claim_pet_bond(text,text,uuid) from public,anon;
grant usage on schema goodminton_private to authenticated;
grant execute on function goodminton_private.get_pet_bonds(),goodminton_private.claim_pet_bond(text,text,uuid),
  public.goodminton_get_pet_bonds(),public.goodminton_claim_pet_bond(text,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
