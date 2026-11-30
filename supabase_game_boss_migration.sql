-- 承接 supabase_game_results_migration.sql 與 supabase_game_difficulty_migration.sql。
-- 保留既有戰績與錢包，只調整後續對戰的驗證和勝場獎勵。
begin;

set local lock_timeout = '5s';

alter table public.game_results
  drop constraint if exists game_results_difficulty_check,
  drop constraint if exists game_results_player_score_check,
  drop constraint if exists game_results_cpu_score_check,
  drop constraint if exists game_result_has_winner,
  add constraint game_results_difficulty_check check (difficulty in ('easy', 'hard', 'boss')),
  add constraint game_result_has_winner check (
    least(player_score, cpu_score) >= 0
    and (case when result = 'win' then player_score else cpu_score end)
        = (case when difficulty = 'boss' then 5 else 3 end)
    and (case when result = 'win' then cpu_score else player_score end)
        < (case when difficulty = 'boss' then 5 else 3 end)
  );

create or replace function public.goodminton_award_game_win_coin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.result = 'win' then
    insert into public.coin_wallets (user_id, balance, updated_at)
    values (new.user_id, case new.difficulty when 'boss' then 5 when 'hard' then 3 else 1 end, now())
    on conflict (user_id) do update
      set balance = public.coin_wallets.balance + excluded.balance,
          updated_at = excluded.updated_at;
  end if;
  return new;
end
$function$;

revoke all on function public.goodminton_award_game_win_coin() from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
