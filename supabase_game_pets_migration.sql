-- Apply after the game results and cosmetics migrations.
begin;
set local lock_timeout = '5s';

create schema if not exists goodminton_private;
revoke all on schema goodminton_private from public, anon, authenticated;

create table if not exists goodminton_private.pet_catalog (
  id text primary key,
  name text not null,
  rarity text not null check (rarity in ('N', 'R', 'SR', 'SSR'))
);

insert into goodminton_private.pet_catalog (id, name, rarity) values
  ('orange-cat', '橘橘', 'N'), ('shiba', '柴柴', 'N'), ('little-chick', '小羽', 'N'), ('bunny', '蹦蹦', 'N'),
  ('red-fox', '赤狐', 'R'), ('frost-penguin', '冰企鵝', 'R'), ('kung-fu-panda', '功夫熊貓', 'R'), ('ghost-orb', '幽靈球', 'R'),
  ('inferno-dragon', '炎獄幼龍', 'SR'), ('thunder-spirit', '雷霆精靈', 'SR'), ('aegis-turtle', '不滅玄龜', 'SR'), ('moonshadow-fox', '月影靈狐', 'SR'),
  ('celestial-griffin', '聖羽獅鷲', 'SSR'), ('azure-dragon', '蒼龍神獸', 'SSR'), ('netherflame-wolf', '冥焰狼王', 'SSR'), ('forest-spirit-deer', '森靈鹿', 'SSR')
on conflict (id) do update set name = excluded.name, rarity = excluded.rarity;

create table if not exists goodminton_private.pet_gacha_config (
  id boolean primary key default true check (id),
  single_price integer not null check (single_price > 0),
  ten_price integer not null check (ten_price > 0),
  n_weight integer not null check (n_weight > 0),
  r_weight integer not null check (r_weight > 0),
  sr_weight integer not null check (sr_weight > 0),
  ssr_weight integer not null check (ssr_weight > 0),
  check (n_weight + r_weight + sr_weight + ssr_weight = 100)
);
insert into goodminton_private.pet_gacha_config values (true, 30, 270, 60, 27, 10, 3)
on conflict (id) do nothing;

create table if not exists goodminton_private.pet_inventory (
  user_id uuid not null references public.profiles(id) on delete cascade,
  pet_id text not null references goodminton_private.pet_catalog(id),
  quantity integer not null check (quantity > 0),
  first_acquired_at timestamptz not null default now(),
  primary key (user_id, pet_id)
);

create table if not exists goodminton_private.pet_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  equipped_pet_id text,
  visible boolean not null default true,
  foreign key (user_id, equipped_pet_id) references goodminton_private.pet_inventory(user_id, pet_id)
);

create table if not exists goodminton_private.pet_gacha_draws (
  user_id uuid not null references public.profiles(id) on delete cascade,
  request_id uuid not null,
  draw_count integer not null check (draw_count in (1, 10)),
  cost integer not null check (cost > 0),
  results jsonb not null,
  drawn_at timestamptz not null default now(),
  primary key (user_id, request_id)
);

create or replace function goodminton_private.get_pet_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  player_id uuid := public.goodminton_current_profile_id();
begin
  if player_id is null then raise exception 'PROFILE_NOT_FOUND' using errcode = '42501'; end if;
  return jsonb_build_object(
    'config', (select jsonb_build_object('single', single_price, 'ten', ten_price,
      'rates', jsonb_build_object('N', n_weight, 'R', r_weight, 'SR', sr_weight, 'SSR', ssr_weight))
      from goodminton_private.pet_gacha_config),
    'inventory', coalesce((select jsonb_agg(jsonb_build_object('pet_id', pet_id, 'quantity', quantity, 'first_acquired_at', first_acquired_at))
      from goodminton_private.pet_inventory where user_id = player_id), '[]'::jsonb),
    'preferences', coalesce((select jsonb_build_object('equipped_pet_id', equipped_pet_id, 'visible', visible)
      from goodminton_private.pet_preferences where user_id = player_id),
      jsonb_build_object('equipped_pet_id', null, 'visible', true))
  );
end
$function$;

create or replace function goodminton_private.set_pet_preferences(target_pet_id text, show_pet boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  player_id uuid := public.goodminton_current_profile_id();
begin
  if player_id is null then raise exception 'PROFILE_NOT_FOUND' using errcode = '42501'; end if;
  if show_pet is null then raise exception 'INVALID_PET_VISIBILITY' using errcode = '22023'; end if;
  if target_pet_id is not null and not exists (
    select 1 from goodminton_private.pet_inventory where user_id = player_id and pet_id = target_pet_id
  ) then raise exception 'PET_NOT_OWNED' using errcode = '42501'; end if;
  insert into goodminton_private.pet_preferences (user_id, equipped_pet_id, visible)
  values (player_id, target_pet_id, show_pet)
  on conflict (user_id) do update set equipped_pet_id = excluded.equipped_pet_id, visible = excluded.visible;
  return jsonb_build_object('equipped_pet_id', target_pet_id, 'visible', show_pet);
end
$function$;

create or replace function goodminton_private.draw_pets(draw_request_id uuid, requested_count integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  player_id uuid := public.goodminton_current_profile_id();
  config goodminton_private.pet_gacha_config%rowtype;
  receipt goodminton_private.pet_gacha_draws%rowtype;
  wallet public.coin_wallets%rowtype;
  prize goodminton_private.pet_inventory%rowtype;
  rolled_pet text;
  rolled_rarity text;
  rarity_roll double precision;
  slot integer;
begin
  if player_id is null then raise exception 'PROFILE_NOT_FOUND' using errcode = '42501'; end if;
  if draw_request_id is null or requested_count is null or requested_count not in (1, 10) then
    raise exception 'INVALID_DRAW_REQUEST' using errcode = '22023';
  end if;

  -- Use the same wallet lock as the normal equipment shop.
  insert into public.coin_wallets (user_id, balance) values (player_id, 0) on conflict (user_id) do nothing;
  select * into strict wallet from public.coin_wallets where user_id = player_id for update;
  select * into receipt from goodminton_private.pet_gacha_draws
    where user_id = player_id and request_id = draw_request_id;
  if found then
    if receipt.draw_count <> requested_count then raise exception 'PET_DRAW_REQUEST_MISMATCH' using errcode = '22023'; end if;
  else
    select * into strict config from goodminton_private.pet_gacha_config;
    receipt.cost := case requested_count when 1 then config.single_price else config.ten_price end;
    if wallet.balance < receipt.cost then raise exception 'INSUFFICIENT_COINS' using errcode = 'P0001'; end if;
    receipt.results := '[]'::jsonb;

    for slot in 1..requested_count loop
      rarity_roll := random() * 100;
      rolled_rarity := case when rarity_roll < config.n_weight then 'N'
        when rarity_roll < config.n_weight + config.r_weight then 'R'
        when rarity_roll < config.n_weight + config.r_weight + config.sr_weight then 'SR' else 'SSR' end;
      select id into strict rolled_pet from goodminton_private.pet_catalog
        where rarity = rolled_rarity order by random() limit 1;
      insert into goodminton_private.pet_inventory as owned (user_id, pet_id, quantity)
      values (player_id, rolled_pet, 1)
      on conflict (user_id, pet_id) do update set quantity = owned.quantity + 1
      returning * into prize;
      receipt.results := receipt.results || jsonb_build_array(jsonb_build_object(
        'pet_id', rolled_pet, 'is_new', prize.quantity = 1,
        'quantity', prize.quantity, 'first_acquired_at', prize.first_acquired_at
      ));
    end loop;

    update public.coin_wallets set balance = balance - receipt.cost, updated_at = clock_timestamp()
    where user_id = player_id returning * into wallet;
    insert into goodminton_private.pet_gacha_draws (user_id, request_id, draw_count, cost, results)
    values (player_id, draw_request_id, requested_count, receipt.cost, receipt.results);
  end if;
  return jsonb_build_object('wallet', to_jsonb(wallet), 'results', receipt.results, 'cost', receipt.cost);
end
$function$;

create or replace function public.goodminton_get_pet_state()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$ select goodminton_private.get_pet_state(); $$;

create or replace function public.goodminton_set_pet_preferences(target_pet_id text, show_pet boolean)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select goodminton_private.set_pet_preferences(target_pet_id, show_pet); $$;

create or replace function public.goodminton_draw_pets(draw_request_id uuid, requested_count integer)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select goodminton_private.draw_pets(draw_request_id, requested_count); $$;

alter table goodminton_private.pet_catalog enable row level security;
alter table goodminton_private.pet_gacha_config enable row level security;
alter table goodminton_private.pet_inventory enable row level security;
alter table goodminton_private.pet_preferences enable row level security;
alter table goodminton_private.pet_gacha_draws enable row level security;

revoke all on table goodminton_private.pet_catalog, goodminton_private.pet_gacha_config,
  goodminton_private.pet_inventory, goodminton_private.pet_preferences, goodminton_private.pet_gacha_draws
  from public, anon, authenticated;
revoke all on function goodminton_private.get_pet_state(), goodminton_private.set_pet_preferences(text, boolean),
  goodminton_private.draw_pets(uuid, integer) from public, anon;
grant usage on schema goodminton_private to authenticated, service_role;
grant execute on function goodminton_private.get_pet_state(), goodminton_private.set_pet_preferences(text, boolean),
  goodminton_private.draw_pets(uuid, integer) to authenticated, service_role;
revoke all on function public.goodminton_get_pet_state(), public.goodminton_set_pet_preferences(text, boolean),
  public.goodminton_draw_pets(uuid, integer) from public, anon;
grant execute on function public.goodminton_get_pet_state(), public.goodminton_set_pet_preferences(text, boolean),
  public.goodminton_draw_pets(uuid, integer) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
