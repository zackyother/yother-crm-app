-- Hide one recommended vendor on one deal (Dec 23). Zack's ask: "For Blake talley's live page,
-- please remove Melissa Butler as a recommendation." A client who is a lender shouldn't be
-- pointed to another lender. The vendor stays recommended everywhere else.
create table if not exists public.deal_vendor_hides (
  deal_id uuid not null references public.deals(id) on delete cascade,
  vendor_id uuid not null references public.recommended_vendors(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (deal_id, vendor_id)
);
alter table public.deal_vendor_hides enable row level security;
drop policy if exists agent_all on public.deal_vendor_hides;
create policy agent_all on public.deal_vendor_hides for all to authenticated using ((select is_agent())) with check ((select is_agent()));

create or replace function public.client_vendors(p_deal uuid default null)
returns table (id uuid, category text, name text, company text, phone text, email text, blurb text, on_deal boolean, sort int)
language sql
stable
security definer
set search_path = public
as $$
  with me as (select p.contact_id, (select is_agent()) as agent from profiles p where p.id = (select auth.uid())),
  allowed as (
    select 1 from me where me.agent
       or exists (select 1 from deal_clients dc where dc.contact_id = me.contact_id)
  ),
  mine as (
    select p_deal as deal_id from me
    where p_deal is not null and (me.agent or exists (select 1 from deal_clients dc where dc.contact_id = me.contact_id and dc.deal_id = p_deal))
  )
  select v.id, v.category,
         regexp_replace(c.name, '^\s*Sample:\s*', '', 'i'),
         nullif(c.company, ''), nullif(c.phone, ''), nullif(c.email, ''), v.blurb,
         exists (select 1 from deal_vendors dv join mine on mine.deal_id = dv.deal_id where dv.vendor_id = v.id),
         v.sort
  from recommended_vendors v
  join contacts c on c.id = v.contact_id
  where v.active and exists (select 1 from allowed)
    and not exists (select 1 from deal_vendor_hides h where h.vendor_id = v.id and h.deal_id = p_deal)
  order by 8 desc, v.category, v.sort, c.name;
$$;
revoke all on function public.client_vendors(uuid) from public, anon;
grant execute on function public.client_vendors(uuid) to authenticated;
