-- Run in a disposable Goodminton database after the pet bond migration.
begin;
do $$
declare player_auth uuid := gen_random_uuid(); other_auth uuid := gen_random_uuid();
declare player uuid; other_user uuid;
begin
  perform set_config('test.pet_bond_player', player_auth::text, true);
  perform set_config('test.pet_bond_other', other_auth::text, true);
  insert into auth.users(id,email,raw_user_meta_data)
    values(player_auth,'bond-player-'||player_auth||'@example.invalid','{"name":"Test player"}'),
      (other_auth,'bond-other-'||other_auth||'@example.invalid','{"name":"Test other"}');
  update public.profiles set status='approved' where auth_user_id in (player_auth,other_auth);
  select id into strict player from public.profiles where auth_user_id=player_auth;
  select id into strict other_user from public.profiles where auth_user_id=other_auth;
  insert into goodminton_private.pet_inventory(user_id,pet_id,quantity)
    values(player,'orange-cat',1),(player,'shiba',1),(other_user,'bunny',1);
  insert into goodminton_private.pet_preferences(user_id,equipped_pet_id,visible)
    values(player,'orange-cat',false);
  insert into public.game_results(user_id,result,player_score,cpu_score)
    values(player,'loss',0,3),(player,'loss',1,3);
end $$;
set local role authenticated;
do $$
declare receipt jsonb; status jsonb;
begin
  perform set_config('request.jwt.claim.sub',current_setting('test.pet_bond_player'),true);
  status:=public.goodminton_get_pet_bond();
  if status#>>'{pets,orange-cat,points}' is distinct from '12' or status#>>'{today,match}' is distinct from 'orange-cat' then
    raise exception 'A saved loss must credit exactly 12 points on the first match';
  end if;
  if (public.goodminton_change_pet_bond('orange-cat','feed')->>'earned')::int is distinct from 10 then raise exception 'Snack missing'; end if;
  begin
    perform public.goodminton_change_pet_bond('shiba','feed');
    raise exception 'An owned pet not equipped as companion received a snack';
  exception when insufficient_privilege then
    if sqlerrm<>'PET_NOT_COMPANION' then raise; end if;
  end;
  begin
    perform public.goodminton_change_pet_bond('shiba','catch');
    raise exception 'An owned pet not equipped as companion earned catch points';
  exception when insufficient_privilege then
    if sqlerrm<>'PET_NOT_COMPANION' then raise; end if;
  end;
  perform public.goodminton_set_pet_preferences('shiba',true);
  if (public.goodminton_change_pet_bond('shiba','feed')->>'earned')::int is distinct from 0 then raise exception 'Switching pets gave a second snack'; end if;
  perform public.goodminton_set_pet_preferences('orange-cat',true);
  receipt:=public.goodminton_change_pet_bond('orange-cat','catch');
  if (receipt->>'earned')::int is distinct from 8 or receipt#>>'{state,pets,orange-cat,points}' is distinct from '30' then raise exception 'Incorrect daily tally'; end if;
  begin
    perform public.goodminton_change_pet_bond('orange-cat','awaken');
    raise exception 'Awakening must require 180';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.goodminton_change_pet_bond('bunny','room_put',1);
    raise exception 'Cannot use another account’s pet';
  exception when insufficient_privilege then null;
  end;
  receipt:=public.goodminton_change_pet_bond('shiba','room_put',1);
  receipt:=public.goodminton_change_pet_bond('shiba','room_put',2);
  if receipt#>>'{state,room,2}' is distinct from 'shiba' or receipt#>'{state,room,1}' is not null then raise exception 'Room retained a clone'; end if;
  receipt:=public.goodminton_change_pet_bond('banner','room_decor');
  if receipt#>>'{state,decor}' is distinct from 'banner' then raise exception 'Room decor did not save'; end if;
  begin
    perform public.goodminton_change_pet_bond('trophy','room_decor');
    raise exception 'Trophy requires a win';
  exception when invalid_parameter_value then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('test.pet_bond_other'),true);
  if public.goodminton_get_pet_bond()->'pets' is distinct from '{}'::jsonb then raise exception 'Another account’s points were exposed'; end if;
end $$;
reset role;
update goodminton_private.pet_bonds set points=179 where pet_id='orange-cat' and user_id=(
  select id from public.profiles where auth_user_id=current_setting('test.pet_bond_player')::uuid
);
delete from goodminton_private.pet_bond_events where kind='catch' and user_id=(
  select id from public.profiles where auth_user_id=current_setting('test.pet_bond_player')::uuid
);
set local role authenticated;
do $$
declare receipt jsonb;
begin
  perform set_config('request.jwt.claim.sub',current_setting('test.pet_bond_player'),true);
  receipt:=public.goodminton_change_pet_bond('orange-cat','catch');
  if receipt->>'earned' is distinct from '1' or receipt#>>'{state,pets,orange-cat,points}' is distinct from '180' then raise exception 'Point cap failed'; end if;
  receipt:=public.goodminton_change_pet_bond('orange-cat','awaken');
  if receipt#>>'{state,pets,orange-cat,showAwakened}' is distinct from 'true' then raise exception 'New form did not equip'; end if;
  receipt:=public.goodminton_change_pet_bond('orange-cat','original');
  if receipt#>>'{state,pets,orange-cat,awakened}' is distinct from 'true' or receipt#>>'{state,pets,orange-cat,showAwakened}' is distinct from 'false' then
    raise exception 'Switching the form lost progress or did not persist';
  end if;
end $$;
reset role;
set local role anon;
do $$ begin
  begin
    perform public.goodminton_get_pet_bond();
    raise exception 'Anonymous caller must not read state';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
