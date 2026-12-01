-- Run after the game cosmetics and boss mode migrations.
begin;

set local lock_timeout = '5s';

alter table public.game_results
  add column if not exists boss_opponent text,
  drop constraint if exists game_results_boss_opponent_check,
  add constraint game_results_boss_opponent_check check (
    boss_opponent is null or (difficulty = 'boss' and boss_opponent in ('power', 'control', 'defense'))
  );

alter table public.shop_purchases
  drop constraint if exists shop_purchases_price_check,
  add constraint shop_purchases_price_check check (
    case when item_id in (
      'racket_boss-power', 'shuttle_boss-power', 'racket_boss-control', 'shuttle_boss-control',
      'racket_boss-defense', 'shuttle_boss-defense'
    ) then price = 0 else price > 0 end
  );

alter table public.game_loadouts
  drop constraint if exists game_loadouts_racket_style_check,
  drop constraint if exists game_loadouts_shuttle_style_check,
  add constraint game_loadouts_racket_style_check check (racket_style in (
    'classic', 'emerald', 'sunset', 'gold', 'lightning', 'flame', 'ice', 'sakura', 'galaxy',
    'boss-power', 'boss-control', 'boss-defense'
  )),
  add constraint game_loadouts_shuttle_style_check check (shuttle_style in (
    'classic', 'sky', 'rose', 'neon', 'rainbow', 'meteor', 'frost', 'mechanical',
    'boss-power', 'boss-control', 'boss-defense'
  ));

-- Keep reward IDs aligned with BOSS_REWARD_ITEMS in gameCosmetics.ts.
create or replace function goodminton_private.boss_reward_items()
returns table (opponent text, item_id text, category text, style text)
language sql
immutable
set search_path = ''
as $catalog$
  select reward.opponent, category.id || '_boss-' || reward.opponent, category.id, 'boss-' || reward.opponent
  from (values ('power'), ('control'), ('defense')) as reward(opponent)
  cross join (values ('racket'), ('shuttle')) as category(id)
$catalog$;

create or replace function goodminton_private.award_boss_cosmetics()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.difficulty = 'boss' and new.result = 'win' and new.boss_opponent is not null
     and (auth.uid() is null or new.user_id = public.goodminton_current_profile_id()) then
    insert into public.shop_purchases (user_id, item_id, price)
    select new.user_id, reward.item_id, 0
    from goodminton_private.boss_reward_items() as reward
    where reward.opponent = new.boss_opponent
    on conflict (user_id, item_id) do nothing;
  end if;
  return new;
end
$function$;

revoke all on function goodminton_private.boss_reward_items(), goodminton_private.award_boss_cosmetics()
  from public, anon, authenticated;

drop trigger if exists goodminton_award_boss_cosmetics on public.game_results;
create trigger goodminton_award_boss_cosmetics
  after insert on public.game_results
  for each row execute function goodminton_private.award_boss_cosmetics();

create or replace function public.goodminton_equip_game_item(target_item_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  buyer_id uuid := public.goodminton_current_profile_id();
  item_category text;
  selected_style text;
  requires_ownership boolean;
begin
  if buyer_id is null then
    raise exception 'PROFILE_NOT_FOUND' using errcode = '42501';
  end if;
  select item.category, item.style, item.requires_ownership
  into item_category, selected_style, requires_ownership
  from (
    select shop.category, shop.style, shop.price > 0 as requires_ownership
    from goodminton_private.shop_item(target_item_id) as shop
    union all
    select reward.category, reward.style, true
    from goodminton_private.boss_reward_items() as reward where reward.item_id = target_item_id
  ) as item;
  if item_category is null then
    raise exception 'UNKNOWN_SHOP_ITEM' using errcode = '22023';
  end if;
  if requires_ownership and not exists (
    select 1 from public.shop_purchases where user_id = buyer_id and item_id = target_item_id
  ) then
    raise exception 'ITEM_NOT_OWNED' using errcode = '42501';
  end if;

  insert into public.game_loadouts (user_id)
  values (buyer_id)
  on conflict (user_id) do nothing;

  update public.game_loadouts
  set racket_style = case when item_category = 'racket' then selected_style else racket_style end,
      shuttle_style = case when item_category = 'shuttle' then selected_style else shuttle_style end,
      court_style = case when item_category = 'court' then selected_style else court_style end,
      trail_style = case when item_category = 'trail' then selected_style else trail_style end,
      updated_at = now()
  where user_id = buyer_id;
end
$function$;

revoke all on function public.goodminton_equip_game_item(text) from public, anon;
grant execute on function public.goodminton_equip_game_item(text) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
