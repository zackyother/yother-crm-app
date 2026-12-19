-- Listing reach: daily views, saves and shares for each listing by source (Zillow, Realtor.com,
-- Homes.com, Instagram ...), shown to the seller on their deal page and to Zack in the console.
-- Plus a log of Dotloop signature emails that can tick a matching deal step.
-- Filled by a nightly Claude routine that reads the report emails in Zack's Gmail (see HANDOFF.md).

-- "112 Fawn Forest Drive, New Market, AL" -> "112 fawn forest dr". Used to match an email's
-- address to a deal or listing without caring about city, commas or Drive vs Dr.
create or replace function public.street_key(p text) returns text
language plpgsql immutable set search_path = public as $$
declare
  w text[]; out text[] := '{}'; t text; i int;
  suffix constant jsonb := '{"drive":"dr","dr":"dr","court":"ct","ct":"ct","lane":"ln","ln":"ln","road":"rd","rd":"rd",
    "street":"st","st":"st","avenue":"ave","ave":"ave","boulevard":"blvd","blvd":"blvd","circle":"cir","cir":"cir",
    "place":"pl","pl":"pl","way":"way","trail":"trl","trl":"trl","parkway":"pkwy","pkwy":"pkwy","highway":"hwy","hwy":"hwy",
    "loop":"loop","cove":"cv","cv":"cv","terrace":"ter","ter":"ter","point":"pt","pt":"pt","pike":"pike","run":"run",
    "ridge":"ridge","row":"row","square":"sq","sq":"sq","path":"path","pass":"pass","crossing":"xing","xing":"xing"}';
begin
  if p is null then return null; end if;
  w := regexp_split_to_array(btrim(regexp_replace(lower(split_part(p, ',', 1)), '[^a-z0-9 ]+', ' ', 'g')), '\s+');
  if array_length(w, 1) is null or w[1] !~ '^[0-9]' then
    return nullif(array_to_string(w[1:4], ' '), '');
  end if;
  out := array[w[1]];
  for i in 2 .. array_length(w, 1) loop
    t := w[i];
    -- "Maple Ridge Dr": a suffix word ends the street unless another suffix follows it
    if suffix ? t and (i = array_length(w, 1) or not suffix ? w[i + 1]) and i > 2 then
      out := out || (suffix ->> t);
      return array_to_string(out, ' ');
    end if;
    out := out || t;
    exit when i >= 6;
  end loop;
  return array_to_string(out[1:4], ' ');
end $$;

-- One row per listing, source and day.
create table if not exists public.listing_stats (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid references public.deals(id) on delete cascade,        -- the seller's deal (what the seller sees)
  property_id uuid references public.properties(id) on delete set null,
  address text not null,                                               -- as the report wrote it
  address_key text generated always as (public.street_key(address)) stored,
  stat_date date not null,                                             -- the day the numbers are for
  source text not null check (source in ('Zillow','Realtor.com','Homes.com','Instagram','Facebook','Other')),
  views int not null default 0 check (views >= 0),
  saves int check (saves >= 0),
  shares int check (shares >= 0),
  origin text not null default 'manual' check (origin in ('manual','email','connector','sample')),
  source_ref text,                                                     -- e.g. Gmail message id, so a report is never counted twice
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists listing_stats_day_idx on public.listing_stats (address_key, source, stat_date);
create index if not exists listing_stats_deal_idx on public.listing_stats (deal_id, stat_date);
create index if not exists listing_stats_property_idx on public.listing_stats (property_id);

-- Zack can hide the reach card on a deal (e.g. a quiet listing he'd rather talk through by phone).
alter table public.deals add column if not exists show_reach boolean not null default true;

alter table public.listing_stats enable row level security;
drop policy if exists agent_all on public.listing_stats;
create policy agent_all on public.listing_stats for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));
drop policy if exists client_listing_stats on public.listing_stats;
create policy client_listing_stats on public.listing_stats for select to authenticated
  using (exists (select 1 from public.deal_clients dc
                 join public.profiles p on p.contact_id = dc.contact_id
                 join public.deals d on d.id = dc.deal_id
                 where dc.deal_id = listing_stats.deal_id and p.id = (select auth.uid())
                   and d.kind = 'sell' and d.show_reach));

-- The sell deal / listing for an address: the newest active one, else the newest closed one.
create or replace function public.deal_for_address(p_address text) returns uuid
language sql stable set search_path = public as $$
  select id from deals
   where kind = 'sell' and status in ('active','closed') and street_key(address) = street_key(p_address)
   order by (status = 'active') desc, created_at desc limit 1
$$;

-- Write (or correct) one day's numbers. Safe to run twice for the same report.
-- Returns {id, deal_id, property_id, matched}. Unmatched rows are kept and link up later
-- when Zack adds the deal (trigger below).
create or replace function public.record_listing_stat(
  p_address text, p_source text, p_date date, p_views int,
  p_saves int default null, p_shares int default null,
  p_origin text default 'email', p_ref text default null) returns jsonb
language plpgsql set search_path = public as $$
declare v_deal uuid; v_prop uuid; v_id uuid;
begin
  if not (select public.is_agent()) and current_user not in ('postgres','service_role') then
    raise exception 'only the agent can record listing stats' using errcode = '42501';
  end if;
  v_deal := deal_for_address(p_address);
  select id into v_prop from properties where street_key(address) = street_key(p_address) order by updated_at desc limit 1;
  if v_prop is null and v_deal is not null then select property_id into v_prop from deals where id = v_deal; end if;
  insert into listing_stats (deal_id, property_id, address, stat_date, source, views, saves, shares, origin, source_ref)
  values (v_deal, v_prop, p_address, p_date, p_source, greatest(coalesce(p_views, 0), 0), p_saves, p_shares, p_origin, p_ref)
  on conflict (address_key, source, stat_date) do update set
    views = excluded.views, saves = coalesce(excluded.saves, listing_stats.saves),
    shares = coalesce(excluded.shares, listing_stats.shares),
    deal_id = coalesce(listing_stats.deal_id, excluded.deal_id),
    property_id = coalesce(listing_stats.property_id, excluded.property_id),
    origin = excluded.origin, source_ref = coalesce(excluded.source_ref, listing_stats.source_ref), updated_at = now()
  returning id, deal_id, property_id into v_id, v_deal, v_prop;
  return jsonb_build_object('id', v_id, 'deal_id', v_deal, 'property_id', v_prop, 'matched', v_deal is not null);
end $$;
revoke execute on function public.record_listing_stat(text,text,date,int,int,int,text,text) from public, anon;
grant execute on function public.record_listing_stat(text,text,date,int,int,int,text,text) to authenticated;

-- When a sell deal is added (or its address fixed), pick up stats that arrived before it.
create or replace function public.link_listing_stats() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'sell' and new.address is not null then
    update listing_stats set deal_id = new.id
     where deal_id is null and address_key = street_key(new.address);
  end if;
  return new;
end $$;
drop trigger if exists deals_link_listing_stats on public.deals;
create trigger deals_link_listing_stats after insert or update of address on public.deals
  for each row execute function public.link_listing_stats();
revoke execute on function public.link_listing_stats() from public, anon, authenticated;

-- ---------- Dotloop signature emails -> deal steps ----------
-- Dotloop sends one email per signer per document ("Logan Talley has signed Exclusive Right to
-- Sell Listing Agreement in 109 Cotton Seed Court ..."). There is no "everyone signed" email,
-- so a step ticks only when every client on the deal has signed the matching document.

alter table public.deal_steps
  add column if not exists done_at timestamptz,
  add column if not exists done_note text;            -- e.g. "Signed in Dotloop by Blake and Logan Talley"

create table if not exists public.deal_signatures (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  document text not null,                              -- Dotloop document name
  signer text not null,                                -- name Dotloop shows
  signed_at timestamptz not null,
  source_ref text,                                     -- Gmail message id
  created_at timestamptz not null default now(),
  unique (deal_id, source_ref)
);
create index if not exists deal_signatures_deal_idx on public.deal_signatures (deal_id, signed_at);
alter table public.deal_signatures enable row level security;
drop policy if exists agent_all on public.deal_signatures;
create policy agent_all on public.deal_signatures for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));

-- Which Dotloop documents tick which step. Kept short on purpose: only documents whose signing by
-- the clients alone finishes the step. A sales contract is NOT here: the other side signs in
-- their own agent's Dotloop, so Zack's email can't show the contract is fully signed.
create table if not exists public.dotloop_step_rules (
  id uuid primary key default gen_random_uuid(),
  deal_kind text check (deal_kind in ('buy','sell')),  -- null = both
  doc_pattern text not null,                           -- case-insensitive regex on the document name
  step_pattern text not null,                          -- case-insensitive regex on the step label
  note text
);
alter table public.dotloop_step_rules enable row level security;
drop policy if exists agent_all on public.dotloop_step_rules;
create policy agent_all on public.dotloop_step_rules for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));
insert into public.dotloop_step_rules (deal_kind, doc_pattern, step_pattern, note)
select * from (values
  ('sell', '^exclusive right to sell', 'listing agreement', 'Listing agreement signed'),
  ('buy',  '^exclusive buyer agency', 'buyer.*(agreement|agency)|agency agreement', 'Buyer agreement signed'),
  (null,   '^final inspection before closing', 'final walk', 'Final walk-through form signed')
) v(k, d, s, n)
where not exists (select 1 from public.dotloop_step_rules);

-- Log one Dotloop "has signed" email and tick any step it completes.
-- Returns {deals: [...], ticked: [{deal_id, step}], waiting: [{deal_id, step, missing: [...]}]}.
create or replace function public.record_dotloop_signature(
  p_loop_address text, p_document text, p_signer text, p_signed_at timestamptz, p_ref text) returns jsonb
language plpgsql set search_path = public as $$
declare
  d record; r record; s record;
  v_deals jsonb := '[]'; v_ticked jsonb := '[]'; v_waiting jsonb := '[]';
  v_missing text[]; v_signers text[];
  norm constant text := '^\s*sample:\s*';
begin
  if not (select public.is_agent()) and current_user not in ('postgres','service_role') then
    raise exception 'only the agent can record signatures' using errcode = '42501';
  end if;
  -- both sides of a dual-agency deal share one loop address, so log it on every active deal there
  for d in select id, kind from deals
            where status = 'active' and street_key(address) = street_key(p_loop_address) loop
    v_deals := v_deals || to_jsonb(d.id);
    insert into deal_signatures (deal_id, document, signer, signed_at, source_ref)
    values (d.id, p_document, p_signer, p_signed_at, p_ref) on conflict (deal_id, source_ref) do nothing;

    for r in select * from dotloop_step_rules
              where (deal_kind is null or deal_kind = d.kind) and p_document ~* doc_pattern loop
      for s in select id, label from deal_steps where deal_id = d.id and not done and label ~* r.step_pattern loop
        select array_agg(distinct lower(signer)) into v_signers from deal_signatures
         where deal_id = d.id and document ~* r.doc_pattern;
        -- every client on the deal must have signed (first + last name match)
        select array_agg(c.name) into v_missing from deal_clients dc join contacts c on c.id = dc.contact_id
         where dc.deal_id = d.id and not exists (
           select 1 from unnest(v_signers) sg
            where sg like '%' || split_part(lower(regexp_replace(c.name, norm, '', 'i')), ' ', 1) || '%'
              and sg like '%' || reverse(split_part(reverse(lower(btrim(regexp_replace(c.name, norm, '', 'i')))), ' ', 1)) || '%');
        if not exists (select 1 from deal_clients where deal_id = d.id) then
          v_missing := array['(no client linked to this deal)'];
        end if;
        if v_missing is null then
          update deal_steps set done = true, done_at = p_signed_at,
                 done_note = 'Signed in Dotloop: ' || p_document
           where id = s.id;
          v_ticked := v_ticked || jsonb_build_object('deal_id', d.id, 'step', s.label);
        else
          v_waiting := v_waiting || jsonb_build_object('deal_id', d.id, 'step', s.label, 'missing', to_jsonb(v_missing));
        end if;
      end loop;
    end loop;
  end loop;
  return jsonb_build_object('deals', v_deals, 'ticked', v_ticked, 'waiting', v_waiting);
end $$;
revoke execute on function public.record_dotloop_signature(text,text,text,timestamptz,text) from public, anon;
grant execute on function public.record_dotloop_signature(text,text,text,timestamptz,text) to authenticated;
revoke execute on function public.deal_for_address(text) from public, anon;
grant execute on function public.deal_for_address(text) to authenticated;
