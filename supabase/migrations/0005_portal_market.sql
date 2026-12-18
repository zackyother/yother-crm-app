-- Client portal look-alike of the prototype, plus local market content.

-- Offer details clients compare side by side
alter table public.offers
  add column if not exists earnest_money numeric,
  add column if not exists inspection_days int,
  add column if not exists close_on date;

-- Which area's recent sales a client sees (e.g. "Madison", "South Huntsville")
alter table public.deals add column if not exists market_area text;

-- Zack's own market notes, shown on clients' Market tab when published
create table if not exists public.market_notes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 140),
  body text not null check (char_length(body) between 1 and 4000),
  area text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

-- Recent sales Zack adds by area (typed in or pasted from his MLS export)
create table if not exists public.area_sales (
  id uuid primary key default gen_random_uuid(),
  area text not null,
  street text,                       -- shown to clients as typed, e.g. "Hughes Rd"
  beds numeric, baths numeric, sqft int,
  sold_price numeric not null,
  sold_on date not null,
  created_at timestamptz not null default now()
);
create index if not exists area_sales_area_idx on public.area_sales(area, sold_on desc);

alter table public.market_notes enable row level security;
alter table public.area_sales enable row level security;

create policy agent_all on public.market_notes for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));
create policy agent_all on public.area_sales for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));

-- Signed-in clients may read published notes and the sales list. Nothing is public.
create policy client_read on public.market_notes for select to authenticated using (published);
create policy client_read on public.area_sales for select to authenticated using (true);
