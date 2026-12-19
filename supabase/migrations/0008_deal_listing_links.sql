-- Tie a client's deal to the MLS: the home being sold or bought, and the homes they plan to tour.
-- Works before the feed: fill address and an optional photo by hand; once the feed is on, add the
-- MLS number and the client page pulls photos, details and status from the listings table.

alter table public.deals
  add column if not exists mls_number text,          -- ListingId Zack types, e.g. 21012345
  add column if not exists listing_key text references public.listings(listing_key) on delete set null,
  add column if not exists photo_url text;           -- manual photo until the feed supplies one

alter table public.buyer_homes
  add column if not exists mls_number text,
  add column if not exists listing_key text references public.listings(listing_key) on delete set null;

-- Homes a client plans to see, shown on their page in order.
create table if not exists public.deal_homes (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  mls_number text,
  listing_key text references public.listings(listing_key) on delete set null,
  address text,
  tour_at timestamptz,
  note text,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists deal_homes_deal_idx on public.deal_homes (deal_id, sort);
create index if not exists deals_listing_key_idx on public.deals (listing_key);
create index if not exists deal_homes_listing_key_idx on public.deal_homes (listing_key);
create index if not exists buyer_homes_listing_key_idx on public.buyer_homes (listing_key);

alter table public.deal_homes enable row level security;
drop policy if exists agent_all on public.deal_homes;
create policy agent_all on public.deal_homes for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));
drop policy if exists client_deal_homes on public.deal_homes;
create policy client_deal_homes on public.deal_homes for select to authenticated
  using (exists (select 1 from public.deal_clients dc join public.profiles p on p.contact_id = dc.contact_id
                 where dc.deal_id = deal_homes.deal_id and p.id = (select auth.uid())));

-- A client may always see the listing tied to their own deal or tour list, even once it is
-- pending or sold (it is their own transaction), as long as the MLS allows it online.
drop policy if exists client_own_deal_listing on public.listings;
create policy client_own_deal_listing on public.listings for select to authenticated
  using (internet_entire_listing_display_yn and exists (
    select 1 from public.deal_clients dc join public.profiles p on p.contact_id = dc.contact_id
    where p.id = (select auth.uid()) and (
      exists (select 1 from public.deals d where d.id = dc.deal_id and d.listing_key = listings.listing_key)
      or exists (select 1 from public.deal_homes h where h.deal_id = dc.deal_id and h.listing_key = listings.listing_key))));

-- When a listing arrives from the feed, link any deal or tour home waiting on that MLS number.
create or replace function public.link_mls_numbers() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.listing_id is not null then
    update deals set listing_key = new.listing_key where mls_number = new.listing_id and listing_key is distinct from new.listing_key;
    update deal_homes set listing_key = new.listing_key where mls_number = new.listing_id and listing_key is distinct from new.listing_key;
    update buyer_homes set listing_key = new.listing_key where mls_number = new.listing_id and listing_key is distinct from new.listing_key;
  end if;
  return new;
end $$;
drop trigger if exists listings_link_mls on public.listings;
create trigger listings_link_mls after insert or update of listing_id on public.listings
  for each row execute function public.link_mls_numbers();
revoke execute on function public.link_mls_numbers() from public, anon, authenticated;
