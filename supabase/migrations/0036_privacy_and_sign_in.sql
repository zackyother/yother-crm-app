-- Privacy and sign-in locks (Dec 25).
--   1. What an MLS sends for agents only, and an address a seller keeps off the internet, never sit
--      where a client could read them. The agent keeps the address, in a table only he can read.
--   2. Linking a login to a client clears any password set on it before, and signs out old devices.
--   3. Caps on codes and confirmation texts that a stranger can't use up for everyone else.
--   4. STOP covers the phone number, so everyone on that number. YES opts in only the right person.
--   5. Functions that only triggers use can't be called, and every foreign key has an index.
-- Nothing is dropped. Some tables below may not be on every copy of the database yet, so those parts
-- look first.

-- 1. Listings ------------------------------------------------------------------------------------
-- The withheld address, for the agent only.
create table if not exists public.listing_private (
  listing_key text primary key references public.listings(listing_key) on delete cascade deferrable initially deferred,
  unparsed_address text, street_number text, street_name text, unit_number text,
  latitude double precision, longitude double precision,
  updated_at timestamptz not null default now()
);
alter table public.listing_private enable row level security;
revoke all on public.listing_private from anon;
create policy agent_all on public.listing_private for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));

-- Takes a withheld home's street address out of a piece of text ("Welcome to 44 Oak St!").
create or replace function public.hide_street(p_key text, p_text text) returns text
language plpgsql security definer set search_path = '' as $$
declare p public.listing_private; v_num text; v_name text; v_first text;
begin
  if coalesce(p_text, '') = '' then return p_text; end if;
  select * into p from public.listing_private where listing_key = p_key;
  if not found then return p_text; end if;
  v_first := regexp_replace(split_part(coalesce(p.unparsed_address, ''), ',', 1), '\s*(#|\m(unit|apt|suite|ste|lot)\M).*$', '', 'i');
  v_num := coalesce(nullif(btrim(p.street_number), ''), substring(v_first from '^\s*(\d+)'));
  -- Without the feed's own street name: everything after the number, less the last word (St, Rd ...).
  v_name := coalesce(nullif(btrim(p.street_name), ''), regexp_replace(regexp_replace(btrim(v_first), '^\d+\S*\s+', ''), '\s+\S+$', ''));
  if coalesce(v_num, '') !~ '^\w+$' or coalesce(v_name, '') !~ '\w' then return p_text; end if;
  v_name := regexp_replace(regexp_replace(v_name, '([^\w\s])', '\\\1', 'g'), '\s+', '[\\W_]*', 'g');
  return regexp_replace(p_text, '(?<![0-9a-z])' || v_num || '(?:[\W_]|%20)*(?:(?:north|south|east|west|n|s|e|w|ne|nw|se|sw)(?:[\W_]|%20)+)?' || replace(v_name, '[\W_]*', '(?:[\W_]|%20)*')
    || '(?:\W+(?:street|st|road|rd|drive|dr|lane|ln|court|ct|circle|cir|avenue|ave|boulevard|blvd|way|place|pl|trail|trl|parkway|pkwy|highway|hwy|terrace|ter|cove|cv|loop|run|pass)\M)?', '(address withheld)', 'gi');
end $$;
revoke all on function public.hide_street(text, text) from public, anon, authenticated;

create or replace function public.listing_keep_private() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.raw := null;  -- the feed's full record holds the agents' private remarks and showing instructions
  if not coalesce(new.internet_address_display_yn, true) then
    if coalesce(new.unparsed_address, new.street_number, new.street_name, new.unit_number) is not null or new.latitude is not null or new.longitude is not null then
      insert into public.listing_private as p (listing_key, unparsed_address, street_number, street_name, unit_number, latitude, longitude)
      values (new.listing_key, new.unparsed_address, new.street_number, new.street_name, new.unit_number, new.latitude, new.longitude)
      on conflict (listing_key) do update set
        unparsed_address = coalesce(excluded.unparsed_address, p.unparsed_address), street_number = coalesce(excluded.street_number, p.street_number),
        street_name = coalesce(excluded.street_name, p.street_name), unit_number = coalesce(excluded.unit_number, p.unit_number),
        latitude = coalesce(excluded.latitude, p.latitude), longitude = coalesce(excluded.longitude, p.longitude), updated_at = now();
    end if;
    new.unparsed_address := null; new.street_number := null; new.street_name := null; new.unit_number := null;
    new.latitude := null; new.longitude := null;
    new.public_remarks := public.hide_street(new.listing_key, new.public_remarks);
    if new.primary_photo_url is distinct from public.hide_street(new.listing_key, new.primary_photo_url) then new.primary_photo_url := null; end if;
  elsif tg_op = 'UPDATE' and not old.internet_address_display_yn and new.unparsed_address is null then
    -- The seller changed their mind and the update didn't repeat the address: put back what we kept.
    select p.unparsed_address, p.street_number, p.street_name, p.unit_number, p.latitude, p.longitude
      into new.unparsed_address, new.street_number, new.street_name, new.unit_number, new.latitude, new.longitude
      from public.listing_private p where p.listing_key = new.listing_key;
  end if;
  return new;
end $$;
create or replace trigger listing_keep_private before insert or update on public.listings
  for each row execute function public.listing_keep_private();

-- Photo captions and links, and open house remarks, can spell the address out too. The importer saves
-- the home first, then its photos. A photo whose own link gives the address away isn't kept.
create or replace function public.listing_extra_keep_private() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.listings l where l.listing_key = new.listing_key and not l.internet_address_display_yn) then return new; end if;
  if tg_table_name = 'open_houses' then
    new.remarks := public.hide_street(new.listing_key, new.remarks);
  else
    if new.media_url is distinct from public.hide_street(new.listing_key, new.media_url) then return null; end if;
    new.short_description := public.hide_street(new.listing_key, new.short_description);
  end if;
  return new;
end $$;
create or replace trigger listing_media_keep_private before insert on public.listing_media
  for each row execute function public.listing_extra_keep_private();
create or replace trigger open_houses_keep_private before insert or update on public.open_houses
  for each row execute function public.listing_extra_keep_private();

-- Homes already here.
update public.listings set raw = null where raw is not null or not internet_address_display_yn;

-- A question or a kept picture carries the home's address, and the client can read both. For a
-- withheld home they say so, with the MLS number so the agent can find it.
create or replace function public.listing_label(p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select case when l.internet_address_display_yn then concat_ws(', ', l.unparsed_address, l.city)
              else concat_ws(', ', 'Address withheld' || coalesce(' (MLS ' || l.listing_id || ')', ''), l.city) end
    from public.listings l where l.listing_key = p_key
$$;
revoke all on function public.listing_label(text) from public, anon, authenticated;

create or replace function public.home_questions_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select public.is_agent()) then return new; end if;
  if (select count(*) from home_questions where contact_id = new.contact_id and created_at > now() - interval '24 hours') >= 15 then
    raise exception 'Too many messages today. Please text Zack instead.';
  end if;
  -- The address comes from the listing, never from what the browser sent.
  if new.listing_key is not null then new.address := listing_label(new.listing_key); end if;
  return new;
end $$;
update public.home_questions q set address = public.listing_label(q.listing_key)
  from public.listings l where l.listing_key = q.listing_key and not l.internet_address_display_yn;
do $$ begin
  if to_regclass('public.home_pictures') is not null then
    execute $f$ create or replace function public.home_picture_address() returns trigger
      language plpgsql security definer set search_path = '' as $t$
      begin
        new.address := public.listing_label(new.listing_key);
        return new;
      end $t$ $f$;
    execute 'update public.home_pictures h set address = public.listing_label(h.listing_key)
      from public.listings l where l.listing_key = h.listing_key and not l.internet_address_display_yn';
  end if;
end $$;

-- The agent still sees the street in his Buyers list (0017) and in Client activity (0031).
create or replace function public.listing_agent_address(p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(l.unparsed_address, p.unparsed_address) from public.listings l
    left join public.listing_private p on p.listing_key = l.listing_key where l.listing_key = p_key
$$;
revoke all on function public.listing_agent_address(text) from public, anon, authenticated;
do $$
declare f text; g text; r record;
begin
  for r in select * from (values
      ('public.reaction_to_buyer_home()', 'concat_ws('', '', l.unparsed_address, l.city)', 'concat_ws('', '', public.listing_agent_address(l.listing_key), l.city)'),
      ('public.client_activity_report()', 'split_part(l.unparsed_address, '','', 1)', 'split_part(public.listing_agent_address(l.listing_key), '','', 1)')) x(fn, was, now_is) loop
    if to_regprocedure(r.fn) is null then continue; end if;
    f := pg_get_functiondef(to_regprocedure(r.fn));
    if position('listing_agent_address' in f) > 0 then continue; end if;
    g := replace(f, r.was, r.now_is);
    if g = f then raise exception '% has changed: use listing_agent_address by hand', r.fn; end if;
    execute g;
  end loop;
end $$;

-- 2. A client's login starts clean ---------------------------------------------------------------
-- Clients sign in with a code. Anyone can register an email or phone with a password of their own
-- first, though, so the moment a login is tied to a client (or to a different one) its password goes
-- and every device it was signed in on is signed out. Someone making their own account stays signed
-- in, because they just typed the code. Never touches the agent's login.
do $$ begin
  if not (has_table_privilege('auth.users', 'update') and has_table_privilege('auth.sessions', 'delete')) then
    raise exception 'this database role can''t change logins, so clearing old passwords would block new clients';
  end if;
end $$;
create or replace function public.client_login_clean() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_keep uuid;
begin
  if new.role is distinct from 'client' or new.contact_id is null then return new; end if;
  if tg_op = 'UPDATE' and old.role is not distinct from new.role and old.contact_id is not distinct from new.contact_id then return new; end if;
  update auth.users set encrypted_password = '' where id = new.id and coalesce(encrypted_password, '') <> '';
  if new.id = auth.uid() and jsonb_typeof(auth.jwt()->'amr') = 'array' and not auth.jwt()->'amr' @> '[{"method":"password"}]' then
    v_keep := nullif(auth.jwt()->>'session_id', '')::uuid;
  end if;
  delete from auth.sessions where user_id = new.id and id is distinct from v_keep;
  return new;
end $$;
create or replace trigger client_login_clean after insert or update of role, contact_id on public.profiles
  for each row execute function public.client_login_clean();

-- 3. Caps on codes and texts ---------------------------------------------------------------------
-- The site's server is counted apart from anyone calling these functions straight from a browser, so
-- made-up calls can't use up the caps real people need. (The test site has no server key and is
-- counted with the second group.)
alter table public.signup_attempts add column if not exists by_server boolean not null default false,
  add column if not exists purpose text not null default 'signup';
alter table public.connect_requests add column if not exists by_server boolean not null default false;

-- One more sign-up code or "reply YES" text? Same caps as 0018:
--   texts:  per number 3 an hour and 5 a day; per sender 5 an hour; 20 an hour in all.
--   emails: per address 4 an hour; per sender 8 an hour; 60 an hour in all.
create or replace function public.signup_gate(p_channel text, p_who_hash text, p_source_hash text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare phone boolean := p_channel = 'phone'; v_server boolean := coalesce(auth.role(), '') = 'service_role';
begin
  if p_channel not in ('phone', 'email') or coalesce(p_who_hash, '') = '' or length(p_who_hash) > 128 or length(p_source_hash) > 128 then return false; end if;
  -- One at a time, so a burst can't slip past the count.
  perform pg_advisory_xact_lock(hashtext('code_gate'));
  if (select count(*) from signup_attempts where purpose = 'signup' and by_server = v_server and channel = p_channel and created_at > now() - interval '1 hour')
     >= (case when phone then 20 else 60 end) then return false; end if;
  if (select count(*) from signup_attempts where purpose = 'signup' and by_server = v_server and who_hash = p_who_hash and created_at > now() - interval '1 hour')
     >= (case when phone then 3 else 4 end) then return false; end if;
  if phone and (select count(*) from signup_attempts where purpose = 'signup' and by_server = v_server and who_hash = p_who_hash and created_at > now() - interval '24 hours') >= 5 then return false; end if;
  if p_source_hash is not null and (select count(*) from signup_attempts where purpose = 'signup' and by_server = v_server and source_hash = p_source_hash and created_at > now() - interval '1 hour')
     >= (case when phone then 5 else 8 end) then return false; end if;
  insert into signup_attempts (channel, who_hash, source_hash, by_server) values (p_channel, p_who_hash, p_source_hash, v_server);
  delete from signup_attempts where created_at < now() - interval '7 days';
  return true;
end $$;
revoke execute on function public.signup_gate(text, text, text) from public;
grant execute on function public.signup_gate(text, text, text) to anon, authenticated, service_role;

-- One more sign-in code? Counted the same way for everyone, known or not, so the answer gives nothing
-- away. Per number or address 5 an hour and 12 a day; per sender 30 an hour (a household or an office
-- shares one). No total for the server, because a stranger could then lock every client out; codes
-- only ever go to people who already have a page.
create or replace function public.sign_in_gate(p_channel text, p_who_hash text, p_source_hash text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_server boolean := coalesce(auth.role(), '') = 'service_role';
begin
  if p_channel not in ('phone', 'email') or coalesce(p_who_hash, '') = '' or length(p_who_hash) > 128 or length(p_source_hash) > 128 then return false; end if;
  perform pg_advisory_xact_lock(hashtext('code_gate'));
  if not v_server and (select count(*) from signup_attempts where purpose = 'signin' and not by_server and created_at > now() - interval '1 hour') >= 120 then return false; end if;
  if (select count(*) from signup_attempts where purpose = 'signin' and by_server = v_server and who_hash = p_who_hash and created_at > now() - interval '1 hour') >= 5 then return false; end if;
  if (select count(*) from signup_attempts where purpose = 'signin' and by_server = v_server and who_hash = p_who_hash and created_at > now() - interval '24 hours') >= 12 then return false; end if;
  if p_source_hash is not null and (select count(*) from signup_attempts where purpose = 'signin' and by_server = v_server and source_hash = p_source_hash and created_at > now() - interval '1 hour') >= 30 then return false; end if;
  insert into signup_attempts (channel, who_hash, source_hash, by_server, purpose) values (p_channel, p_who_hash, p_source_hash, v_server, 'signin');
  delete from signup_attempts where created_at < now() - interval '7 days';
  return true;
end $$;
revoke execute on function public.sign_in_gate(text, text, text) from public;
grant execute on function public.sign_in_gate(text, text, text) to anon, authenticated, service_role;

-- "Let's connect" (0010), with its hourly caps counted the same two ways. Otherwise unchanged.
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
  v_server boolean := coalesce(auth.role(), '') = 'service_role';
begin
  if length(v_digits) = 11 and left(v_digits, 1) = '1' then v_digits := substr(v_digits, 2); end if;
  v_phone := case when length(v_digits) = 10 then '+1' || v_digits end;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then v_email := null; end if;
  if v_name = '' or (v_phone is null and v_email is null) then
    raise exception 'name and a phone or email are needed' using errcode = '22023';
  end if;

  -- Floods and repeats: drop quietly.
  if (select count(*) from connect_requests where by_server = v_server and created_at > now() - interval '1 hour')
     >= (case when v_server then 40 else 20 end) then return; end if;
  if v_source is not null and (select count(*) from connect_requests
      where by_server = v_server and source_hash = v_source and created_at > now() - interval '1 hour') >= 5 then return; end if;
  if (select count(*) from connect_requests where by_server = v_server and created_at > now() - interval '24 hours'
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
    insert into connect_requests (name, phone, email, interest, note, wants_texts, contact_id, matched_existing, source_hash, by_server)
    values (v_name, v_phone, v_email, v_interest, v_note, coalesce(p_wants_texts, false), v_cid, false, v_source, v_server);
  else
    update contacts set next_touch = case when next_touch is null or next_touch > v_today then v_today else next_touch end
     where id = v_cid;
    insert into connect_requests (name, phone, email, interest, note, wants_texts, contact_id, matched_existing, source_hash, by_server)
    values (v_name, v_phone, v_email, v_interest, v_note, coalesce(p_wants_texts, false), v_cid, true, v_source, v_server);
  end if;
  insert into touches (contact_id, happened_on, kind, note) values (v_cid, v_today, 'note', left(v_summary, 1000));
end $$;
revoke execute on function public.submit_connect_request(text, text, text, text, text, boolean, text) from public;
grant execute on function public.submit_connect_request(text, text, text, text, text, boolean, text) to anon, authenticated, service_role;

-- 4. STOP and YES --------------------------------------------------------------------------------
-- A US number's last ten digits, or null for anything else.
create or replace function public.us_digits(p_phone text) returns text
language sql immutable set search_path = '' as $$
  select case when regexp_replace(coalesce(p_phone, ''), '\D', '', 'g') ~ '^1?\d{10}$' then right(regexp_replace(p_phone, '\D', '', 'g'), 10) end
$$;

-- Whose conversation a text from this number belongs to, when a household shares one phone: whoever
-- was last in touch by text, then whoever agreed to texts, then the newest card.
create or replace function public.contact_on_phone(p_phone text) returns uuid
language sql stable security definer set search_path = public as $$
  select c.id from contacts c
   where us_digits(p_phone) is not null and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10) = us_digits(p_phone)
   order by (select max(m.created_at) from messages m where m.contact_id = c.id) desc nulls last,
            (c.sms_opted_in_at is not null and c.sms_opted_out_at is null) desc, c.updated_at desc, c.id
   limit 1
$$;

-- STOP is about the number, so it covers every contact on it.
create or replace function public.text_stop(p_phone text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update contacts set sms_opted_out_at = now()
   where us_digits(p_phone) is not null and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = us_digits(p_phone);
  get diagnostics n = row_count;
  return n;
end $$;

-- YES or START from a number. Who it opts in, first match wins:
--   whoever signed up with this number in the last 30 days and is waiting on this YES;
--   whoever on this number had agreed to texts before (START after a STOP);
--   the one person this number's conversation belongs to;
--   someone who signed up on the website and isn't a contact yet (0027 makes the card).
-- Anyone else sharing the number stays as they were. Returns the person to file the text under.
create or replace function public.text_start(p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare d text := us_digits(p_phone); v_ids uuid[]; v_main uuid;
begin
  if d is null then return null; end if;
  v_main := contact_on_phone(p_phone);
  if v_main is null then
    v_main := contact_from_text_signup(p_phone);
    if v_main is not null then v_ids := array[v_main]; end if;
  else
    select array_agg(distinct c.id) into v_ids from sms_signups s join contacts c on c.id = s.contact_id
     where s.phone = '+1' || d and s.confirmed_at is null and s.created_at > now() - interval '30 days'
       and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10) = d;
    if v_ids is null then
      select array_agg(id) into v_ids from contacts where sms_opted_in_at is not null and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = d;
    end if;
    v_ids := coalesce(v_ids, array[v_main]);
    if not v_main = any(v_ids) then v_main := v_ids[1]; end if;
  end if;
  update contacts set sms_opted_in_at = now(), sms_opted_out_at = null, sms_opt_in_source = 'text reply' where id = any(v_ids);
  update sms_signups set confirmed_at = now() where phone = '+1' || d and confirmed_at is null;
  return v_main;
end $$;
revoke all on function public.us_digits(text), public.contact_on_phone(text), public.text_stop(text), public.text_start(text) from public, anon, authenticated;
grant execute on function public.us_digits(text), public.contact_on_phone(text), public.text_stop(text), public.text_start(text) to service_role;

-- A sign-up on a shared number belongs to the person whose name was typed, when that name is on file.
create or replace function public.apply_sms_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  new.contact_id := null;    -- only this trigger may set the match
  new.confirmed_at := null;  -- only a YES reply (webhook) may confirm
  new.created_at := now();
  -- At most 3 sign-ups per number a day, so nobody can use the form to text-bomb a stranger.
  if (select count(*) from sms_signups where phone = new.phone and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'too many sign-ups for this number today' using errcode = 'P0001';
  end if;
  select id into cid from contacts
   where right(regexp_replace(coalesce(phone,''), '\D', '', 'g'), 10) = right(new.phone, 10)
   order by (lower(btrim(name)) = lower(btrim(new.name))) desc,
            (lower(split_part(btrim(name), ' ', 1)) = lower(split_part(btrim(new.name), ' ', 1))) desc, updated_at desc limit 1;
  new.contact_id := cid;     -- match only; the contact stays as it was until they reply YES
  return new;
end $$;

-- 5. Housekeeping --------------------------------------------------------------------------------
-- Functions that only run from a trigger still run, but nobody can call them.
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- Foreign keys without an index: deleting or joining on them reads the whole table.
do $$ declare x text[]; begin
  foreach x slice 1 in array array[['deal_vendor_hides','vendor_id'],['home_questions','listing_key'],['messages','deal_id'],['reply_drafts','contact_id'],
      ['reply_drafts','message_id'],['reply_drafts','sent_message_id'],['vault_mail_items','deal_id'],['vault_mail_items','document_id']] loop
    if to_regclass('public.' || x[1]) is not null then
      execute format('create index if not exists %I on public.%I (%I)', x[1] || '_' || x[2] || '_idx', x[1], x[2]);
    end if;
  end loop;
end $$;
