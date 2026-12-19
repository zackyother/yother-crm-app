-- 0010: "Let's connect" requests from the sign-in page, deal invites, household lookups,
-- and an agent-only link between the two sides of one property (Zack on both sides).

------------------------------------------------------------------------------------------
-- 1. Let's connect: someone without a client page leaves their details.
--    Only Zack reads these. The public can add one only through submit_connect_request,
--    which never says whether a phone or email is already in the CRM.
------------------------------------------------------------------------------------------
create table public.connect_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  phone text check (phone ~ '^\+1[0-9]{10}$'),
  email text check (email is null or (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  interest text not null check (interest in ('buying','selling','other')),
  note text check (note is null or char_length(note) <= 1000),
  wants_texts boolean not null default false,
  contact_id uuid references public.contacts(id) on delete set null,
  matched_existing boolean not null default false,
  source_hash text,                 -- hashed sender address, only for rate limiting
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  check (phone is not null or email is not null)
);
create index connect_requests_created_idx on public.connect_requests (created_at desc);
create index connect_requests_contact_idx on public.connect_requests (contact_id);
create index connect_requests_source_idx on public.connect_requests (source_hash, created_at desc);
alter table public.connect_requests enable row level security;
create policy agent_all on public.connect_requests for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));

-- Saves a request and files it in the CRM: a new Lead contact, or a note on the contact that
-- already has this phone or email (their phone, email and name are never changed by a stranger).
-- Returns nothing either way, so the caller can't learn who is in the CRM.
-- Repeats and floods are dropped quietly: 3 a day per phone or email, 5 an hour per sender,
-- 40 an hour in all.
create or replace function public.submit_connect_request(
  p_name text, p_phone text, p_email text, p_interest text, p_note text,
  p_wants_texts boolean default false, p_source text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text := left(btrim(coalesce(p_name, '')), 120);
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone text;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_interest text := case when p_interest in ('buying','selling','other') then p_interest else 'other' end;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
  v_source text := left(p_source, 128);
  v_today date := (now() at time zone 'America/Chicago')::date;
  v_cid uuid;
  v_label text;
  v_summary text;
begin
  if length(v_digits) = 11 and left(v_digits, 1) = '1' then v_digits := substr(v_digits, 2); end if;
  v_phone := case when length(v_digits) = 10 then '+1' || v_digits end;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then v_email := null; end if;
  if v_name = '' or (v_phone is null and v_email is null) then
    raise exception 'name and a phone or email are needed' using errcode = '22023';
  end if;

  -- Floods and repeats: drop quietly.
  if (select count(*) from connect_requests where created_at > now() - interval '1 hour') >= 40 then return; end if;
  if v_source is not null and (select count(*) from connect_requests
      where source_hash = v_source and created_at > now() - interval '1 hour') >= 5 then return; end if;
  if (select count(*) from connect_requests where created_at > now() - interval '24 hours'
      and ((v_phone is not null and phone = v_phone) or (v_email is not null and email = v_email))) >= 3 then return; end if;

  select id into v_cid from contacts
   where (v_phone is not null and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = right(v_phone, 10))
      or (v_email is not null and (lower(btrim(coalesce(email, ''))) = v_email or lower(btrim(coalesce(email2, ''))) = v_email))
   order by updated_at desc limit 1;

  v_label := case v_interest when 'buying' then 'Buying' when 'selling' then 'Selling' else 'Something else' end;
  v_summary := 'Let''s connect form: ' || v_label || '.'
    || coalesce(' "' || v_note || '"', '')
    || ' Gave: ' || v_name
    || coalesce(', ' || '(' || substr(v_phone, 3, 3) || ') ' || substr(v_phone, 6, 3) || '-' || substr(v_phone, 9), '')
    || coalesce(', ' || v_email, '')
    || case when p_wants_texts and v_phone is not null then '. Asked for texts (opted in only after they reply YES).' else '.' end;

  if v_cid is null then
    insert into contacts (name, phone, email, type, stage, tags, source, next_touch, notes)
    values (v_name,
            case when v_phone is not null then substr(v_phone, 3, 3) || '-' || substr(v_phone, 6, 3) || '-' || substr(v_phone, 9) end,
            v_email, 'Lead', 'New lead', array['Lead','Website'], 'Client page form', v_today, v_summary)
    returning id into v_cid;
    insert into connect_requests (name, phone, email, interest, note, wants_texts, contact_id, matched_existing, source_hash)
    values (v_name, v_phone, v_email, v_interest, v_note, coalesce(p_wants_texts, false), v_cid, false, v_source);
  else
    update contacts set next_touch = case when next_touch is null or next_touch > v_today then v_today else next_touch end
     where id = v_cid;
    insert into connect_requests (name, phone, email, interest, note, wants_texts, contact_id, matched_existing, source_hash)
    values (v_name, v_phone, v_email, v_interest, v_note, coalesce(p_wants_texts, false), v_cid, true, v_source);
  end if;
  insert into touches (contact_id, happened_on, kind, note) values (v_cid, v_today, 'note', left(v_summary, 1000));
end $$;
revoke execute on function public.submit_connect_request(text, text, text, text, text, boolean, text) from public;
grant execute on function public.submit_connect_request(text, text, text, text, text, boolean, text) to anon, authenticated;

------------------------------------------------------------------------------------------
-- 2. Deal invites: one row per client per invite, so Zack sees who got what. Agent only.
------------------------------------------------------------------------------------------
create table public.client_invites (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  channel text not null check (channel in ('text','email','none')),
  status text not null check (status in ('sent','test','ready','skipped')),
  detail text,
  created_at timestamptz not null default now()
);
create index client_invites_deal_idx on public.client_invites (deal_id, created_at desc);
create index client_invites_contact_idx on public.client_invites (contact_id);
alter table public.client_invites enable row level security;
create policy agent_all on public.client_invites for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));

-- Finds the sign-in account (if any) for a phone or email. Only the server's service key may
-- call it (used when an invite makes or reuses a client's login).
create or replace function public.find_auth_user(p_phone text, p_email text)
returns table (id uuid, phone text, email text)
language sql security definer set search_path = public, auth as $$
  select u.id, u.phone::text, u.email::text from auth.users u
   where (p_phone is not null and u.phone = regexp_replace(p_phone, '\D', '', 'g'))
      or (p_email is not null and lower(u.email) = lower(p_email))
$$;
revoke execute on function public.find_auth_user(text, text) from public, anon, authenticated;
grant execute on function public.find_auth_user(text, text) to service_role;

-- Household mates are contacts with the same household name (case and spaces ignored).
create index if not exists contacts_household_idx on public.contacts (lower(btrim(household))) where household is not null;

------------------------------------------------------------------------------------------
-- 3. Two sides of one property. When Zack has the seller and the buyer, each side is its own
--    deal (own clients, steps, offers, documents). This link is for Zack only, so shared dates
--    can be set once. Clients can't read it, and nothing about the other side is shown to them.
------------------------------------------------------------------------------------------
create table public.deal_links (
  sell_deal_id uuid primary key references public.deals(id) on delete cascade,
  buy_deal_id uuid not null unique references public.deals(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (sell_deal_id <> buy_deal_id)
);
alter table public.deal_links enable row level security;
create policy agent_all on public.deal_links for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));

create or replace function public.check_deal_link() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select kind from deals where id = new.sell_deal_id) is distinct from 'sell'
     or (select kind from deals where id = new.buy_deal_id) is distinct from 'buy' then
    raise exception 'link a selling deal to a buying deal' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger deal_link_kinds before insert or update on public.deal_links
  for each row execute function public.check_deal_link();
