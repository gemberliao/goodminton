-- Apply after supabase_game_pets_migration.sql. No edits to wallets or draw odds.
begin;
set local lock_timeout = '5s';

create table if not exists goodminton_private.pet_bonds (
  user_id uuid not null, pet_id text not null,
  points integer not null default 0 check (points between 0 and 180),
  awakened boolean not null default false,
  show_awakened boolean not null default false,
  primary key(user_id,pet_id),
  foreign key(user_id,pet_id) references goodminton_private.pet_inventory(user_id,pet_id) on delete cascade,
  check (not awakened or points=180),
  check (not show_awakened or awakened)
);
create table if not exists goodminton_private.pet_bond_events (
  user_id uuid not null, pet_id text not null,
  day date not null, kind text not null check (kind in ('match','feed','catch')),
  primary key(user_id,day,kind),
  foreign key(user_id,pet_id) references goodminton_private.pet_inventory(user_id,pet_id) on delete cascade
);
create table if not exists goodminton_private.pet_room (
  user_id uuid not null, pet_id text not null,
  slot smallint not null check (slot between 1 and 3),
  primary key(user_id,slot), unique(user_id,pet_id),
  foreign key(user_id,pet_id) references goodminton_private.pet_inventory(user_id,pet_id) on delete cascade
);

create table if not exists goodminton_private.pet_room_decor (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  decor text not null default 'none' check (decor in ('none','shuttle','banner','trophy'))
);
alter table goodminton_private.pet_room_decor enable row level security;
revoke all on table goodminton_private.pet_room_decor from public, anon, authenticated;

alter table goodminton_private.pet_bonds enable row level security;
alter table goodminton_private.pet_bond_events enable row level security;
alter table goodminton_private.pet_room enable row level security;
revoke all on table goodminton_private.pet_bonds, goodminton_private.pet_bond_events, goodminton_private.pet_room
from public, anon, authenticated;

create or replace function goodminton_private.award_pet_bond(target_player uuid, target_pet text, event_kind text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  previous_points integer;
  increment integer := case event_kind when 'match' then 12 when 'feed' then 10 when 'catch' then 8 end;
begin
  if increment is null then raise exception 'INVALID_BOND_EVENT' using errcode='22023'; end if;
  -- Hold the preference row until the award commits, so a concurrent switch
  -- cannot give points to a pet that is no longer the active companion.
  perform 1 from goodminton_private.pet_preferences
    where user_id=target_player and equipped_pet_id=target_pet for share;
  if not found then raise exception 'PET_NOT_COMPANION' using errcode='42501'; end if;
  insert into goodminton_private.pet_bond_events(user_id,pet_id,day,kind)
    values(target_player,target_pet,(statement_timestamp() at time zone 'Asia/Taipei')::date,event_kind)
    on conflict (user_id,day,kind) do nothing;
  if not found then return 0; end if;
  insert into goodminton_private.pet_bonds(user_id,pet_id)
    values(target_player,target_pet) on conflict(user_id,pet_id) do nothing;
  select b.points into strict previous_points from goodminton_private.pet_bonds b
    where b.user_id=target_player and b.pet_id=target_pet for update;
  update goodminton_private.pet_bonds set points=least(180,previous_points+increment)
    where user_id=target_player and pet_id=target_pet;
  return least(180-previous_points,increment);
end $$;

create or replace function goodminton_private.pet_bond_on_result()
returns trigger language plpgsql security definer set search_path = '' as $$
declare companion text;
begin
  -- Only a saved win/loss can award this event; there is no browser RPC for it.
  if new.result not in ('win','loss') then return new; end if;
  select equipped_pet_id into companion from goodminton_private.pet_preferences
    where user_id=new.user_id for share;
  if companion is not null then
    perform goodminton_private.award_pet_bond(new.user_id,companion,'match');
  end if;
  return new;
end $$;
drop trigger if exists goodminton_pet_bond_game_result on public.game_results;
create trigger goodminton_pet_bond_game_result after insert on public.game_results
  for each row execute function goodminton_private.pet_bond_on_result();

create or replace function goodminton_private.get_pet_bond()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare player uuid := public.goodminton_current_profile_id();
begin
  if player is null then raise exception 'PROFILE_NOT_FOUND' using errcode='42501'; end if;
  return jsonb_build_object(
    'pets', coalesce((select jsonb_object_agg(b.pet_id, jsonb_build_object('points',b.points,'awakened',b.awakened,'showAwakened',b.show_awakened))
      from goodminton_private.pet_bonds b where b.user_id=player),'{}'::jsonb),
    'today', coalesce((select jsonb_object_agg(e.kind,e.pet_id) from goodminton_private.pet_bond_events e
      where e.user_id=player and e.day=(statement_timestamp() at time zone 'Asia/Taipei')::date),'{}'::jsonb),
    'room', coalesce((select jsonb_object_agg(r.slot,r.pet_id) from goodminton_private.pet_room r where r.user_id=player),'{}'::jsonb),
    'decor', coalesce((select d.decor from goodminton_private.pet_room_decor d where d.user_id=player),'none'),
    'wins', (select count(*) from public.game_results g where g.user_id=player and g.result='win')
  );
end $$;

create or replace function goodminton_private.change_pet_bond(target_pet text, command text, room_slot integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := public.goodminton_current_profile_id();
  earned integer := 0;
begin
  if player is null then raise exception 'PROFILE_NOT_FOUND' using errcode='42501'; end if;
  if command is null or command not in ('feed','catch','awaken','original','awakened','room_put','room_remove','room_decor') then
    raise exception 'INVALID_BOND_COMMAND' using errcode='22023';
  end if;
  if command not in ('room_remove','room_decor') and not exists(select 1 from goodminton_private.pet_inventory i where i.user_id=player and i.pet_id=target_pet) then
    raise exception 'PET_NOT_OWNED' using errcode='42501';
  end if;
  if command in ('feed','catch') then
    earned := goodminton_private.award_pet_bond(player,target_pet,command);
  elsif command in ('awaken','original','awakened') then
    update goodminton_private.pet_bonds b set
      awakened = b.awakened or command='awaken',
      show_awakened = command <> 'original'
    where b.user_id=player and b.pet_id=target_pet
      and ((command='awaken' and b.points=180) or (command<>'awaken' and b.awakened));
    if not found then raise exception 'BOND_NOT_READY' using errcode='22023'; end if;
  elsif command='room_decor' then
    if target_pet is null or target_pet not in ('none','banner','shuttle','trophy') then
      raise exception 'INVALID_DECOR' using errcode='22023';
    end if;
    if target_pet='trophy' and not exists(select 1 from public.game_results where user_id=player and result='win') then
      raise exception 'TROPHY_LOCKED' using errcode='22023';
    end if;
    insert into goodminton_private.pet_room_decor(user_id,decor) values(player,target_pet)
      on conflict(user_id) do update set decor=excluded.decor;
  else
    if room_slot is null or room_slot not between 1 and 3 then
      raise exception 'INVALID_ROOM_SLOT' using errcode='22023';
    end if;
    -- Serialize only room changes for this account, without touching its wallet.
    perform pg_advisory_xact_lock(hashtextextended('goodminton-pet-room:'||player,0));
    if command='room_remove' then
      delete from goodminton_private.pet_room r where r.user_id=player and r.slot=room_slot;
    else
      delete from goodminton_private.pet_room r where r.user_id=player and r.pet_id=target_pet and r.slot<>room_slot;
      insert into goodminton_private.pet_room(user_id,pet_id,slot)
        values(player,target_pet,room_slot)
        on conflict(user_id,slot) do update set pet_id=excluded.pet_id;
    end if;
  end if;
  return jsonb_build_object('state',goodminton_private.get_pet_bond(),'earned',earned);
end $$;

create or replace function public.goodminton_get_pet_bond()
returns jsonb language sql stable security invoker set search_path='' as $$
  select goodminton_private.get_pet_bond();
$$;
create or replace function public.goodminton_change_pet_bond(target_pet text, command text, room_slot integer default null)
returns jsonb language sql security invoker set search_path='' as $$
  select goodminton_private.change_pet_bond(target_pet, command, room_slot);
$$;
revoke all on function goodminton_private.award_pet_bond(uuid,text,text), goodminton_private.pet_bond_on_result()
  from public, anon, authenticated, service_role;
revoke all on function goodminton_private.get_pet_bond(), goodminton_private.change_pet_bond(text,text,integer),
  public.goodminton_get_pet_bond(), public.goodminton_change_pet_bond(text,text,integer) from public, anon;
grant usage on schema goodminton_private to authenticated;
grant execute on function goodminton_private.get_pet_bond(), goodminton_private.change_pet_bond(text,text,integer),
  public.goodminton_get_pet_bond(), public.goodminton_change_pet_bond(text,text,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
