-- MLS listings layer, ready for Zack's own ValleyMLS IDX feed (SourceRE / RESO Web API).
-- Column names follow the RESO Data Dictionary (snake_case), so the feed maps one to one.
-- Nothing here needs feed credentials: the importer stays off until settings say otherwise.

create table if not exists public.listings (
  listing_key text primary key,                 -- RESO ListingKey (stable id from the MLS)
  listing_id text,                              -- RESO ListingId (the MLS number people see)
  source text not null default 'mls' check (source in ('mls','sample','manual')),
  standard_status text,                         -- Active, Coming Soon, Pending, Active Under Contract, Closed ...
  property_type text,
  property_sub_type text,
  list_price numeric,
  original_list_price numeric,
  close_price numeric,
  unparsed_address text,
  street_number text,
  street_name text,
  unit_number text,
  city text,
  state_or_province text,
  postal_code text,
  county_or_parish text,
  subdivision_name text,
  latitude double precision,
  longitude double precision,
  bedrooms_total int,
  bathrooms_total_integer int,
  bathrooms_full int,
  bathrooms_half int,
  living_area numeric,
  lot_size_acres numeric,
  year_built int,
  public_remarks text,
  list_agent_full_name text,
  list_agent_mls_id text,
  list_office_name text,
  list_office_mls_id text,
  list_office_phone text,
  on_market_date date,
  close_date date,
  days_on_market int,
  internet_entire_listing_display_yn boolean not null default true,
  internet_address_display_yn boolean not null default true,
  internet_automated_valuation_display_yn boolean not null default true,
  primary_photo_url text,
  photos_count int,
  modification_timestamp timestamptz,
  raw jsonb,                                    -- the full record as the feed sent it
  imported_at timestamptz not null default now()
);
create index if not exists listings_status_idx on public.listings (standard_status);
create index if not exists listings_city_idx on public.listings (lower(city));
create index if not exists listings_zip_idx on public.listings (postal_code);
create index if not exists listings_subdivision_idx on public.listings (lower(subdivision_name));
create index if not exists listings_price_idx on public.listings (list_price);
create index if not exists listings_modified_idx on public.listings (modification_timestamp desc);

create table if not exists public.listing_media (
  media_key text primary key,
  listing_key text not null references public.listings(listing_key) on delete cascade,
  sort int not null default 0,
  media_url text not null,
  short_description text,
  modification_timestamp timestamptz
);
create index if not exists listing_media_listing_idx on public.listing_media (listing_key, sort);

create table if not exists public.open_houses (
  open_house_key text primary key,
  listing_key text not null references public.listings(listing_key) on delete cascade,
  start_at timestamptz,
  end_at timestamptz,
  remarks text
);
create index if not exists open_houses_listing_idx on public.open_houses (listing_key, start_at);

-- One row of feed settings. Secrets (token / client secret) live only in Vercel env vars,
-- never here. Brokerage attribution is a setting, so moving to his own brokerage is a settings change.
create table if not exists public.mls_settings (
  id int primary key default 1 check (id = 1),
  feed_enabled boolean not null default false,
  provider_name text not null default 'ValleyMLS via SourceRE',
  api_base_url text,                            -- RESO Web API root, e.g. https://.../reso/odata
  property_resource text not null default 'Property',
  media_resource text not null default 'Media',
  open_house_resource text not null default 'OpenHouse',
  mls_name text not null default 'ValleyMLS',
  agent_name text not null default 'Zack Yother',
  agent_phone text not null default '256-783-5077',
  brokerage_name text not null default 'Capstone Realty',
  brokerage_phone text,
  idx_disclaimer text not null default
    'Listing information is provided by ValleyMLS for consumers'' personal, non-commercial use and may not be used for any purpose other than to identify prospective properties consumers may be interested in purchasing. Information is deemed reliable but is not guaranteed.',
  show_sold boolean not null default false,     -- clients see Closed listings only when this is on
  refresh_hours int not null default 12,
  last_sync_at timestamptz,
  last_sync_status text,
  last_sync_count int,
  updated_at timestamptz not null default now()
);
insert into public.mls_settings (id) values (1) on conflict (id) do nothing;

-- Client reactions (like / pass) and saved searches. Tied to the client's contact card.
create table if not exists public.listing_reactions (
  contact_id uuid not null references public.contacts(id) on delete cascade,
  listing_key text not null references public.listings(listing_key) on delete cascade,
  reaction text not null check (reaction in ('like','pass')),
  note text,
  created_at timestamptz not null default now(),
  primary key (contact_id, listing_key)
);
create index if not exists listing_reactions_listing_idx on public.listing_reactions (listing_key);

create table if not exists public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts(id) on delete cascade,
  name text not null,
  criteria jsonb not null default '{}'::jsonb,
  alerts boolean not null default true,
  last_alerted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists saved_searches_contact_idx on public.saved_searches (contact_id);

-- Row level security
alter table public.listings enable row level security;
alter table public.listing_media enable row level security;
alter table public.open_houses enable row level security;
alter table public.mls_settings enable row level security;
alter table public.listing_reactions enable row level security;
alter table public.saved_searches enable row level security;

do $$
declare t text;
begin
  foreach t in array array['listings','listing_media','open_houses','mls_settings','listing_reactions','saved_searches'] loop
    execute format('drop policy if exists agent_all on public.%I', t);
    execute format('create policy agent_all on public.%I for all to authenticated using ((select public.is_agent())) with check ((select public.is_agent()))', t);
  end loop;
end $$;

-- Signed-in clients (registered, as IDX/VOW rules expect) may browse displayable listings.
-- Sold listings show only when Zack turns show_sold on.
create or replace function public.mls_show_sold() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select show_sold from mls_settings where id = 1), false);
$$;

drop policy if exists client_read on public.listings;
create policy client_read on public.listings for select to authenticated
  using (internet_entire_listing_display_yn and (standard_status is distinct from 'Closed' or (select public.mls_show_sold())));
drop policy if exists client_read on public.listing_media;
create policy client_read on public.listing_media for select to authenticated
  using (exists (select 1 from public.listings l where l.listing_key = listing_media.listing_key));
drop policy if exists client_read on public.open_houses;
create policy client_read on public.open_houses for select to authenticated
  using (exists (select 1 from public.listings l where l.listing_key = open_houses.listing_key));
drop policy if exists client_read on public.mls_settings;
create policy client_read on public.mls_settings for select to authenticated using (true);

drop policy if exists client_own on public.listing_reactions;
create policy client_own on public.listing_reactions for all to authenticated
  using (contact_id = (select contact_id from public.profiles where id = (select auth.uid())))
  with check (contact_id = (select contact_id from public.profiles where id = (select auth.uid())));
drop policy if exists client_own on public.saved_searches;
create policy client_own on public.saved_searches for all to authenticated
  using (contact_id = (select contact_id from public.profiles where id = (select auth.uid())))
  with check (contact_id = (select contact_id from public.profiles where id = (select auth.uid())));
