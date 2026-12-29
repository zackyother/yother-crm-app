-- Zack's updates as a short history (Dec 29). Until now a deal kept only the newest update, so a client
-- who opened their page after two updates never saw the first. The prototype's Home lists the last few.
--   * Nothing changes in how an update is posted. Whoever writes deals.latest_update (the console, the
--     CRM page, a script), the database keeps the one before it.
--   * Changing an update within 30 minutes is a fix, so the old wording goes away instead of staying on
--     the client's page. Clearing it takes it down for good.
--   * Clients read their own deals' updates and change nothing. The agent can remove any of them.
--   * Nothing here texts or emails anyone (that is still page_alert_on_update, 0028).
create table if not exists public.deal_updates (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  body text not null check (btrim(body) <> ''),
  posted_at timestamptz,                           -- what the client reads. Null when nobody knows the day.
  created_at timestamptz not null default now()    -- keeps them in order
);
create index if not exists deal_updates_deal_idx on public.deal_updates (deal_id, created_at desc);

alter table public.deal_updates enable row level security;
revoke all on public.deal_updates from anon;
drop policy if exists agent_all on public.deal_updates;
create policy agent_all on public.deal_updates for all to authenticated using ((select public.is_agent())) with check ((select public.is_agent()));
drop policy if exists client_read on public.deal_updates;
create policy client_read on public.deal_updates for select to authenticated
  using (exists (select 1 from public.deal_clients dc join public.profiles p on p.contact_id = dc.contact_id
                 where dc.deal_id = deal_updates.deal_id and p.id = (select auth.uid())));

create or replace function public.keep_deal_update() returns trigger language plpgsql security definer set search_path = public as $$
declare
  now_says text := btrim(coalesce(new.latest_update, ''));
  said text := case when tg_op = 'UPDATE' then btrim(coalesce(old.latest_update, '')) else '' end;
  at timestamptz := now(); top record;
begin
  if now_says = said then return null; end if;
  -- The time the writer stamped on it, when they stamped one with this change.
  if new.latest_update_at is not null and new.latest_update_at <= now()
     and (tg_op = 'INSERT' or new.latest_update_at is distinct from old.latest_update_at) then at := new.latest_update_at; end if;
  select id, body, created_at into top from deal_updates where deal_id = new.id order by created_at desc, id desc limit 1;
  if top.id is not null and btrim(top.body) = said and said <> '' then
    if now_says = '' then delete from deal_updates where id = top.id; return null; end if;
    if top.created_at > now() - interval '30 minutes' then
      update deal_updates set body = now_says, posted_at = at where id = top.id; return null;
    end if;
  end if;
  if now_says <> '' then insert into deal_updates (deal_id, body, posted_at, created_at) values (new.id, now_says, at, clock_timestamp()); end if;
  return null;
end $$;
revoke all on function public.keep_deal_update() from public, anon, authenticated;
drop trigger if exists keep_deal_update on public.deals;
create trigger keep_deal_update after insert or update of latest_update on public.deals for each row execute function public.keep_deal_update();

-- The update each deal shows today starts its history. Safe to run again.
insert into public.deal_updates (deal_id, body, posted_at, created_at)
select d.id, btrim(d.latest_update), d.latest_update_at, least(coalesce(d.latest_update_at, d.created_at), now())
from public.deals d
where btrim(coalesce(d.latest_update, '')) <> '' and not exists (select 1 from public.deal_updates u where u.deal_id = d.id);
