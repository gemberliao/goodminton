-- Records new leave submissions without guessing past submission times.
begin;
set local lock_timeout = '5s';

alter table public.attendance
  add column if not exists leave_submitted_at timestamptz;

create or replace function public.goodminton_stamp_attendance_leave()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if new.status <> 'absent' then
    new.leave_submitted_at := null;
  elsif tg_op = 'UPDATE' and old.status = 'absent' then
    -- Keep the original time, including unknown times on historical records.
    new.leave_submitted_at := old.leave_submitted_at;
  else
    new.leave_submitted_at := statement_timestamp();
  end if;
  return new;
end
$function$;

revoke all on function public.goodminton_stamp_attendance_leave() from public, anon, authenticated;

drop trigger if exists goodminton_stamp_attendance_leave on public.attendance;
create trigger goodminton_stamp_attendance_leave
  before insert or update on public.attendance
  for each row execute function public.goodminton_stamp_attendance_leave();

notify pgrst, 'reload schema';
commit;
