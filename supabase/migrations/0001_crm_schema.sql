-- Yother Realty CRM + client portal: database layout (Supabase / Postgres)
-- Mirrors the collections in the current Claude CRM: contacts, properties, meta.
-- Agent tables are readable only by Zack (role 'agent'). Clients see only their own deal.

create extension if not exists "pgcrypto";

-- People who can sign in. Zack is the only 'agent'; clients get 'client'.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('agent','client')),
  contact_id uuid,               -- for clients: their contact card
  created_at timestamptz not null default now()
);

create or replace function public.is_agent() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'agent');
$$;

-- Contacts (was db "contacts")
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,          -- id from the Claude CRM, for the import
  name text not null,
  company text,
  type text,                      -- Buyer, Seller, Past client, Sphere, Vendor ...
  stage text,
  tier text check (tier in ('A','B','C','P','L') or tier is null),
  email text, email2 text,
  phone text,
  household text,
  tags text[] not null default '{}',
  source text,
  cadence text,
  last_touch date, next_touch date,
  birthday date, home_anniv date,
  address text,
  criteria jsonb not null default '{}',   -- {areas,min,max,beds,notes}
  attrs jsonb not null default '[]',      -- [{k,v}]
  ford jsonb not null default '{}',       -- {f,o,r,d}
  e8 jsonb not null default '{}',         -- 8x8 {start,done,stopped,finished}
  notes text,
  draft text, report_draft text,
  not_dup boolean not null default false,
  -- texting consent (TCPA): nothing is texted unless opted_in_at is set and opted_out_at is null
  sms_opted_in_at timestamptz,
  sms_opt_in_source text,
  sms_opted_out_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.contacts (tier);
create index on public.contacts (next_touch);
create index on public.contacts (phone);

-- Touch log (was contacts.log[{d,t,n}])
create table public.touches (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts(id) on delete cascade,
  happened_on date not null,
  kind text not null,             -- call, text, email, note, f2f ...
  note text,
  created_at timestamptz not null default now()
);
create index on public.touches (contact_id, happened_on desc);

-- Homes sent to buyers (was contacts.homes[])
create table public.buyer_homes (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts(id) on delete cascade,
  address text not null,
  price numeric,
  status text check (status in ('Sent','Liked','Toured','Offer','Passed')),
  sent_on date,
  link text,
  note text
);

-- Listings (was db "properties")
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  address text not null,
  city text, zip text,
  status text check (status in ('Coming soon','Active','Pending','Sold','Withdrawn','Expired')),
  list_price numeric,
  list_date date,
  mls text, link text,
  beds numeric, baths numeric, sqft numeric,
  notes text,
  report_draft text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.property_sellers (
  property_id uuid references public.properties(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete cascade,
  primary key (property_id, contact_id)
);
create table public.property_activity (       -- was properties.activity[{d,t,v,n}]
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  happened_on date not null,
  kind text not null,             -- showing, feedback, views, price change ...
  value numeric,
  note text
);
create table public.reports (                  -- weekly seller reports / buyer reports
  id uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete cascade,
  sent_on date,
  body text not null
);

-- Deals: what a client sees on their deal page (from Matt's blueprint)
create table public.deals (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('buy','sell')),
  property_id uuid references public.properties(id),
  address text,
  price numeric,
  stage int not null default 1,   -- 1..6
  stage_names text[] not null default array['Prep','Listed','Under contract','Inspection','Appraisal','Closing'],
  next_deadline_at timestamptz,
  next_deadline_label text,
  latest_update text,
  latest_update_at timestamptz,
  closing_on date,
  status text not null default 'active' check (status in ('active','closed','cancelled')),
  created_at timestamptz not null default now()
);
create table public.deal_clients (            -- who may see a deal
  deal_id uuid references public.deals(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete cascade,
  primary key (deal_id, contact_id)
);
create table public.deal_steps (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  label text not null,
  due_at timestamptz,
  done boolean not null default false,
  sort int not null default 0
);
create table public.offers (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  label text, price numeric, financing text,
  concessions numeric default 0,
  est_costs numeric,
  net_to_seller numeric,
  status text not null default 'open' check (status in ('open','approved','countered','declined'))
);

-- Texts in and out (Twilio)
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.contacts(id) on delete set null,
  direction text not null check (direction in ('out','in')),
  channel text not null default 'sms' check (channel in ('sms','rcs','mms')),
  body text,
  media_url text,
  twilio_sid text unique,
  status text,                    -- queued, sent, delivered, read, failed, received
  scheduled_for timestamptz,
  approved_by_agent boolean not null default false,  -- nothing goes out until Zack approves
  created_at timestamptz not null default now()
);
create index on public.messages (contact_id, created_at desc);

-- Settings, KPI targets, Ninja daily habits (was db "meta")
create table public.meta (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Row level security
do $$ declare t text; begin
  foreach t in array array['contacts','touches','buyer_homes','properties','property_sellers',
    'property_activity','reports','deals','deal_clients','deal_steps','offers','messages','meta','profiles']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy agent_all on public.%I for all using (public.is_agent()) with check (public.is_agent())', t);
  end loop;
end $$;

-- Clients: read only their own profile, deals, steps and offers
create policy self_profile on public.profiles for select using (id = auth.uid());
create policy client_deal_link on public.deal_clients for select
  using (contact_id = (select contact_id from public.profiles where id = auth.uid()));
create policy client_deals on public.deals for select
  using (exists (select 1 from public.deal_clients dc join public.profiles p on p.contact_id = dc.contact_id
                 where dc.deal_id = deals.id and p.id = auth.uid()));
create policy client_steps on public.deal_steps for select
  using (exists (select 1 from public.deal_clients dc join public.profiles p on p.contact_id = dc.contact_id
                 where dc.deal_id = deal_steps.deal_id and p.id = auth.uid()));
create policy client_offers on public.offers for select
  using (exists (select 1 from public.deal_clients dc join public.profiles p on p.contact_id = dc.contact_id
                 where dc.deal_id = offers.deal_id and p.id = auth.uid()));
