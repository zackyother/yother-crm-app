-- Home search for every client (Zillow-style map + list).
-- 1. Faster search: home type, price cut and indexes on listings.
-- 2. A client's last search, kept on their account so they come back to it months later on any device.
-- 3. Saved searches remember when they were last opened ("3 new" badges).
-- 4. Hearts and passes also land in Zack's Buyers list (buyer_homes), so he sees them in the CRM.
-- 5. "Ask Zack about this home": questions and tour requests land on Zack's Today list.
-- 6. Invites for home search only (leads and past clients with no deal).
-- Nothing here deletes or expires anything a client saved.

-- 1. Search helpers ------------------------------------------------------------------------
alter table public.listings
  add column if not exists home_type text generated always as (
    case
      when coalesce(property_type, '') ilike '%land%' or coalesce(property_sub_type, '') ilike '%lot%' or coalesce(property_sub_type, '') ilike '%land%' then 'land'
      when coalesce(property_sub_type, '') ilike '%town%' then 'townhouse'
      when coalesce(property_sub_type, '') ilike '%condo%' then 'condo'
      when coalesce(property_sub_type, '') ilike '%manufactured%' or coalesce(property_sub_type, '') ilike '%mobile%' then 'manufactured'
      else 'house'
    end) stored,
  add column if not exists price_cut boolean generated always as (
    coalesce(list_price < original_list_price, false)) stored;

create index if not exists listings_status_price_idx on public.listings (standard_status, list_price);
create index if not exists listings_geo_idx on public.listings (latitude, longitude);
create index if not exists listings_on_market_idx on public.listings (on_market_date desc nulls last);
create index if not exists listings_city_idx on public.listings (lower(city));
create index if not exists open_houses_listing_idx on public.open_houses (listing_key, end_at);

-- 2. Last search -----------------------------------------------------------------------------
create table if not exists public.home_search_state (
  contact_id uuid primary key references public.contacts(id) on delete cascade,
  criteria jsonb not null default '{}'::jsonb,
  view text not null default 'list' check (view in ('list', 'map')),
  updated_at timestamptz not null default now()
);
alter table public.home_search_state enable row level security;
drop policy if exists agent_all on public.home_search_state;
create policy agent_all on public.home_search_state for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));
drop policy if exists client_own on public.home_search_state;
create policy client_own on public.home_search_state for all to authenticated
  using (contact_id = (select contact_id from public.profiles where id = (select auth.uid())))
  with check (contact_id = (select contact_id from public.profiles where id = (select auth.uid())));

-- 3. Saved searches: when the client last opened it ------------------------------------------
alter table public.saved_searches add column if not exists last_seen_at timestamptz not null default now();

-- 4. Hearts and passes -> Zack's Buyers list -------------------------------------------------
alter table public.buyer_homes add column if not exists from_search boolean not null default false;

create or replace function public.reaction_to_buyer_home() returns trigger
language plpgsql security definer set search_path = public as $$
declare l listings; v_status text; v_row buyer_homes;
begin
  if tg_op = 'DELETE' then
    -- Un-hearting removes only the row the search made, and only while it is still just a like/pass.
    delete from buyer_homes
     where contact_id = old.contact_id and listing_key = old.listing_key
       and from_search and status in ('Liked', 'Passed');
    return old;
  end if;
  select * into l from listings where listing_key = new.listing_key;
  if not found then return new; end if;
  v_status := case new.reaction when 'like' then 'Liked' else 'Passed' end;
  select * into v_row from buyer_homes
   where contact_id = new.contact_id and listing_key = new.listing_key
   order by (status in ('Toured', 'Offer', 'Under contract', 'Bought')) desc limit 1;
  if found then
    -- Never move a home backwards: a toured or offered home stays where Zack put it.
    if v_row.status is null or v_row.status in ('Sent', 'Liked', 'Passed') then
      update buyer_homes set status = v_status where id = v_row.id and status is distinct from v_status;
    end if;
  else
    insert into buyer_homes (contact_id, address, price, status, sent_on, listing_key, mls_number, note, from_search)
    values (new.contact_id,
            coalesce(nullif(concat_ws(', ', l.unparsed_address, l.city), ''), 'Home ' || l.listing_key),
            l.list_price, v_status, current_date, l.listing_key, l.listing_id,
            'From home search', true);
  end if;
  return new;
end $$;
revoke execute on function public.reaction_to_buyer_home() from public, anon, authenticated;

drop trigger if exists listing_reaction_buyer_home on public.listing_reactions;
create trigger listing_reaction_buyer_home after insert or update of reaction or delete on public.listing_reactions
  for each row execute function public.reaction_to_buyer_home();

-- 5. Questions and tour requests ---------------------------------------------------------------
create table if not exists public.home_questions (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts(id) on delete cascade,
  listing_key text references public.listings(listing_key) on delete set null,
  address text,
  kind text not null default 'question' check (kind in ('question', 'tour')),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create index if not exists home_questions_open_idx on public.home_questions (created_at desc) where handled_at is null;
create index if not exists home_questions_contact_idx on public.home_questions (contact_id, created_at desc);
alter table public.home_questions enable row level security;
drop policy if exists agent_all on public.home_questions;
create policy agent_all on public.home_questions for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));
drop policy if exists client_read on public.home_questions;
create policy client_read on public.home_questions for select to authenticated
  using (contact_id = (select contact_id from public.profiles where id = (select auth.uid())));
drop policy if exists client_ask on public.home_questions;
create policy client_ask on public.home_questions for insert to authenticated
  with check (contact_id = (select contact_id from public.profiles where id = (select auth.uid())) and handled_at is null);

-- At most 15 a day per client, so a stuck button can't flood Zack's Today list.
create or replace function public.home_questions_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select public.is_agent()) then return new; end if;
  if (select count(*) from home_questions where contact_id = new.contact_id and created_at > now() - interval '24 hours') >= 15 then
    raise exception 'Too many messages today. Please text Zack instead.';
  end if;
  -- The address comes from the listing, never from what the browser sent.
  if new.listing_key is not null then
    select concat_ws(', ', unparsed_address, city) into new.address from listings where listing_key = new.listing_key;
  end if;
  return new;
end $$;
revoke execute on function public.home_questions_cap() from public, anon, authenticated;
drop trigger if exists home_questions_cap on public.home_questions;
create trigger home_questions_cap before insert on public.home_questions
  for each row execute function public.home_questions_cap();

-- 6. Home-search invites (no deal) -------------------------------------------------------------
alter table public.client_invites alter column deal_id drop not null;
alter table public.client_invites add column if not exists purpose text not null default 'deal' check (purpose in ('deal', 'homes'));
