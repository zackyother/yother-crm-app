-- Client hub greeting: "Good afternoon, Jordan".
-- Clients can't read the contacts table (agent only), so this returns just the signed-in
-- person's own first name and nothing else. Anyone not linked to a contact gets null.
create or replace function public.my_first_name()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select nullif(initcap(split_part(trim(regexp_replace(c.name, '^\s*Sample:\s*', '', 'i')), ' ', 1)), '')
  from profiles p
  join contacts c on c.id = p.contact_id
  where p.id = (select auth.uid());
$$;

revoke all on function public.my_first_name() from public, anon;
grant execute on function public.my_first_name() to authenticated;

-- Recommended vendors -------------------------------------------------------------------------
-- Zack picks contacts from his CRM (lenders, inspectors, title, movers...) to recommend. Clients
-- see them as cards in their hub with tap to call, text or email. Clients never read contacts
-- directly: client_vendors() hands back only what the card shows, only for recommended contacts,
-- and only to someone who is on a deal. Each tap is logged so Zack sees who clients reach out to.

create table if not exists public.recommended_vendors (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null unique references public.contacts(id) on delete cascade,
  category text not null check (category in ('Lender','Home inspector','Insurance','Title / Attorney','Surveyor',
    'Movers','HVAC','Roofing','Plumbing','Electrical','Handyman','Cleaning','Landscaping','Pest control','Other')),
  blurb text check (char_length(blurb) <= 160),          -- one line on why Zack recommends them
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A vendor working on a specific deal (the lender on this purchase) shows first, as "On your deal".
create table if not exists public.deal_vendors (
  deal_id uuid not null references public.deals(id) on delete cascade,
  vendor_id uuid not null references public.recommended_vendors(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (deal_id, vendor_id)
);
create index if not exists deal_vendors_vendor_idx on public.deal_vendors(vendor_id);

create table if not exists public.vendor_taps (
  id bigint generated always as identity primary key,
  vendor_id uuid not null references public.recommended_vendors(id) on delete cascade,
  deal_id uuid references public.deals(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,   -- the client who tapped
  action text not null check (action in ('call','text','email')),
  at timestamptz not null default now()
);
create index if not exists vendor_taps_vendor_idx on public.vendor_taps(vendor_id, at desc);
create index if not exists vendor_taps_deal_idx on public.vendor_taps(deal_id);
create index if not exists vendor_taps_contact_idx on public.vendor_taps(contact_id);

alter table public.recommended_vendors enable row level security;
alter table public.deal_vendors enable row level security;
alter table public.vendor_taps enable row level security;
drop policy if exists agent_all on public.recommended_vendors;
create policy agent_all on public.recommended_vendors for all to authenticated using ((select is_agent())) with check ((select is_agent()));
drop policy if exists agent_all on public.deal_vendors;
create policy agent_all on public.deal_vendors for all to authenticated using ((select is_agent())) with check ((select is_agent()));
drop policy if exists agent_all on public.vendor_taps;
create policy agent_all on public.vendor_taps for all to authenticated using ((select is_agent())) with check ((select is_agent()));

-- What a client's vendor card shows. p_deal marks the vendors Zack attached to that deal, but only
-- when the caller is actually on that deal (or is Zack). Nothing at all for someone on no deal.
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
  order by 8 desc, v.category, v.sort, c.name;
$$;
revoke all on function public.client_vendors(uuid) from public, anon;
grant execute on function public.client_vendors(uuid) to authenticated;

-- Log a tap on a vendor's call / text / email button. Records who tapped (from their sign-in, never
-- from the request) and drops repeats of the same tap within a minute.
create or replace function public.log_vendor_tap(p_vendor uuid, p_action text, p_deal uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_contact uuid; v_agent boolean; v_deal uuid;
begin
  select p.contact_id, (select is_agent()) into v_contact, v_agent from profiles p where p.id = (select auth.uid());
  if v_agent or v_contact is null then return; end if;        -- Zack testing his own page isn't counted
  if p_action not in ('call','text','email') then return; end if;
  if not exists (select 1 from recommended_vendors where id = p_vendor and active) then return; end if;
  if not exists (select 1 from deal_clients where contact_id = v_contact) then return; end if;
  select dc.deal_id into v_deal from deal_clients dc where dc.contact_id = v_contact and dc.deal_id = p_deal;
  if exists (select 1 from vendor_taps where vendor_id = p_vendor and contact_id = v_contact and action = p_action
             and at > now() - interval '1 minute') then return; end if;
  insert into vendor_taps (vendor_id, deal_id, contact_id, action) values (p_vendor, v_deal, v_contact, p_action);
end;
$$;
revoke all on function public.log_vendor_tap(uuid, text, uuid) from public, anon;
grant execute on function public.log_vendor_tap(uuid, text, uuid) to authenticated;
