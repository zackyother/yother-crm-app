-- Two dates "Everything that's happened" needs (Dec 30): when an offer was put in, and when a checklist
-- step was ticked. Only adds: nothing that's here changes, and code without it keeps working.
-- Offers and steps from before this have no date, and stay out of the history rather than get a made-up one.
alter table public.offers add column if not exists added_at timestamptz;
alter table public.offers alter column added_at set default now();
comment on column public.offers.added_at is 'When the agent put it in. Null for offers from before Dec 30, 2026.';

alter table public.deal_steps add column if not exists checked_at timestamptz;
comment on column public.deal_steps.checked_at is 'When it was ticked, by whoever ticked it. done_at is the day it really happened, where that is known.';

create or replace function public.mark_step_checked() returns trigger language plpgsql set search_path = public as $$
begin
  if not new.done then new.checked_at := null;
  elsif not old.done then new.checked_at := now(); end if;
  return new;
end $$;
revoke all on function public.mark_step_checked() from public, anon, authenticated;
create or replace trigger mark_step_checked before update of done on public.deal_steps for each row execute function public.mark_step_checked();
