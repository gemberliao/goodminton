-- Run as the database owner after supabase_game_pets_migration.sql.
-- Synthetic users, wallet balances, and draws are rolled back together.
begin;
set local lock_timeout = '5s';

do $$
declare
  player uuid := gen_random_uuid();
  bystander uuid := gen_random_uuid();
begin
  perform set_config('test.goodminton_player', player::text, true);
  perform set_config('test.goodminton_bystander', bystander::text, true);
  insert into auth.users (id, email, raw_user_meta_data) values
    (player, 'pet-test-' || player || '@example.invalid', '{"name":"Pet test"}'),
    (bystander, 'pet-test-' || bystander || '@example.invalid', '{"name":"Pet test"}');
  update public.profiles set status = 'approved' where auth_user_id in (player, bystander);
  insert into public.coin_wallets (user_id, balance)
    select id, 100 from public.profiles where auth_user_id = player;
end;
$$;

set local role authenticated;

do $$
declare
  single_id uuid := gen_random_uuid();
  ten_id uuid := gen_random_uuid();
  pet_state jsonb;
  single_draw jsonb;
  ten_draw jsonb;
  receipt jsonb;
  selected_pet text;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.goodminton_player'), true);
  pet_state := public.goodminton_get_pet_state();
  if pet_state->'config' is distinct from '{"single":10,"ten":90,"rates":{"N":60,"R":27,"SR":10,"SSR":3},"fragmentRewards":{"N":1,"R":2,"SR":4,"SSR":8},"redeemCosts":{"N":8,"R":16,"SR":32,"SSR":64}}'::jsonb
    or pet_state->'fragments' is distinct from '0'::jsonb
    or pet_state->'inventory' is distinct from '[]'::jsonb then
    raise exception 'Gacha prices, odds, or starting inventory differ: %', pet_state;
  end if;

  single_draw := public.goodminton_draw_pets(single_id, 1);
  if single_draw->'cost' is distinct from '10'::jsonb
    or single_draw->'wallet'->'balance' is distinct from '90'::jsonb
    or jsonb_array_length(single_draw->'results') is distinct from 1 then
    raise exception 'Single draw did not award one pet for 10 coins';
  end if;

  selected_pet := single_draw->'results'->0->>'pet_id';
  receipt := public.goodminton_set_pet_preferences(selected_pet, true);
  pet_state := public.goodminton_get_pet_state();
  if receipt->>'equipped_pet_id' is distinct from selected_pet
    or pet_state->'preferences'->>'equipped_pet_id' is distinct from selected_pet then
    raise exception 'Owned pet failed to save as companion';
  end if;

  ten_draw := public.goodminton_draw_pets(ten_id, 10);
  if ten_draw->'cost' is distinct from '90'::jsonb
    or ten_draw->'wallet'->'balance' is distinct from '0'::jsonb
    or jsonb_array_length(ten_draw->'results') is distinct from 10 then
    raise exception 'Ten draws did not award ten pets for 90 coins';
  end if;

  receipt := public.goodminton_draw_pets(single_id, 1);
  if receipt->'wallet'->'balance' is distinct from '0'::jsonb
    or receipt->'results' is distinct from single_draw->'results' then
    raise exception 'Retried draw changed the awarded pet or wallet';
  end if;

  begin
    perform public.goodminton_draw_pets(gen_random_uuid(), 1);
    raise exception 'Insufficient balance allowed another draw';
  exception when raise_exception then
    if sqlerrm <> 'INSUFFICIENT_COINS' then raise; end if;
  end;

  pet_state := public.goodminton_get_pet_state();
  if (select count(*) from jsonb_array_elements(pet_state->'inventory') entry where (entry->>'quantity')::int <> 1) <> 0
    or jsonb_array_length(pet_state->'inventory') is distinct from (
      select count(distinct e->>'pet_id')::int from jsonb_array_elements((single_draw->'results') || (ten_draw->'results')) e)
    or (pet_state->>'fragments')::int is distinct from (
      select sum((e->>'fragments_earned')::int) from jsonb_array_elements(ten_draw->'results') e)
    or receipt->'fragments' is distinct from ten_draw->'fragments' then
    raise exception 'Duplicate awards, collection or fragment replay differ from paid results';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('test.goodminton_bystander'), true);
  if public.goodminton_get_pet_state()->'inventory' is distinct from '[]'::jsonb then
    raise exception 'A second player could read someone else''s collection';
  end if;
  begin
    perform public.goodminton_set_pet_preferences(selected_pet, true);
    raise exception 'A second player equipped an unowned pet';
  exception when insufficient_privilege then
    if sqlerrm <> 'PET_NOT_OWNED' then raise; end if;
  end;
end;
$$;

reset role;

-- Deterministic redemption cases on the second synthetic player.
insert into goodminton_private.pet_fragment_wallets(user_id, balance)
  select id, 8 from public.profiles where auth_user_id = current_setting('test.goodminton_bystander')::uuid;

set local role authenticated;
do $$
declare
  receipt jsonb;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.goodminton_bystander'), true);
  begin
    perform public.goodminton_redeem_pet('azure-dragon');
    raise exception 'Insufficient fragments allowed redemption';
  exception when raise_exception then
    if sqlerrm <> 'INSUFFICIENT_FRAGMENTS' then raise; end if;
  end;
  receipt := public.goodminton_redeem_pet('bunny');
  if receipt->'fragments' is distinct from '0'::jsonb
    or receipt->'pet'->>'pet_id' is distinct from 'bunny'
    or public.goodminton_redeem_pet('bunny')->'fragments' is distinct from '0'::jsonb
    or jsonb_array_length(public.goodminton_get_pet_state()->'inventory') is distinct from 1 then
    raise exception 'Redemption failed or a retry charged again';
  end if;
end;
$$;
reset role;
select 'single, ten, retry, insufficient balance, duplicate fragments, redemption, saved companion, and account isolation passed' as result;
rollback;
