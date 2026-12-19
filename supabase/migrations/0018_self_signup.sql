-- 0018: anyone who finds the client page can make their own account with a texted or emailed code.
-- A new account becomes a Lead in Zack's CRM and lands on home search. It never sees a deal or a
-- document: if their phone or email matches a contact who is on a deal, they get a separate Lead card,
-- and Zack's Invite on that deal moves their login over (see src/lib/client-logins.ts).

-- Attempts to send a sign-up code, for rate limits only. Phone and email are stored hashed.
create table if not exists public.signup_attempts (
  id bigint generated always as identity primary key,
  channel text not null check (channel in ('phone', 'email')),
  who_hash text not null,
  source_hash text,
  created_at timestamptz not null default now()
);
create index if not exists signup_attempts_who_idx on public.signup_attempts (who_hash, created_at desc);
create index if not exists signup_attempts_source_idx on public.signup_attempts (source_hash, created_at desc);
create index if not exists signup_attempts_created_idx on public.signup_attempts (created_at desc);
alter table public.signup_attempts enable row level security;
revoke all on public.signup_attempts from anon, authenticated;

-- Says whether one more sign-up code may go out, and records it if so.
-- Texts cost money and are the usual target of "SMS pumping" fraud, so their caps are tight:
--   per number 3 an hour and 5 a day; per sender 5 an hour; all texted sign-ups 20 an hour.
--   emails: per address 4 an hour; per sender 8 an hour; all emailed sign-ups 60 an hour.
create or replace function public.signup_gate(p_channel text, p_who_hash text, p_source_hash text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare phone boolean := p_channel = 'phone';
begin
  if p_channel not in ('phone', 'email') or coalesce(p_who_hash, '') = '' then return false; end if;
  if (select count(*) from signup_attempts where channel = p_channel and created_at > now() - interval '1 hour')
     >= (case when phone then 20 else 60 end) then return false; end if;
  if (select count(*) from signup_attempts where who_hash = p_who_hash and created_at > now() - interval '1 hour')
     >= (case when phone then 3 else 4 end) then return false; end if;
  if phone and (select count(*) from signup_attempts where who_hash = p_who_hash and created_at > now() - interval '24 hours') >= 5 then return false; end if;
  if p_source_hash is not null and (select count(*) from signup_attempts where source_hash = p_source_hash and created_at > now() - interval '1 hour')
     >= (case when phone then 5 else 8 end) then return false; end if;
  insert into signup_attempts (channel, who_hash, source_hash) values (p_channel, p_who_hash, p_source_hash);
  delete from signup_attempts where created_at < now() - interval '7 days';
  return true;
end $$;
revoke execute on function public.signup_gate(text, text, text) from public;
grant execute on function public.signup_gate(text, text, text) to anon, authenticated;

-- Turns a freshly verified sign-in into a client account: a Lead contact (or the matching contact,
-- when that contact isn't on any deal) and a client profile. Safe to call again; does nothing for
-- someone who already has a profile. Name and interest come from the sign-up form (kept on the login).
create or replace function public.claim_self_signup(p_name text default null, p_interest text default null)
returns text
language plpgsql security definer set search_path = public, auth as $$
declare
  v_uid uuid := auth.uid();
  u auth.users;
  v_email text; v_phone text; v_name text; v_interest text; v_label text; v_summary text;
  v_today date := (now() at time zone 'America/Chicago')::date;
  v_match uuid; v_cid uuid; v_on_deal boolean := false; v_match_name text;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from profiles where id = v_uid) then return 'exists'; end if;
  select * into u from auth.users where id = v_uid;
  v_email := case when u.email_confirmed_at is not null then nullif(lower(btrim(u.email)), '') end;
  v_phone := case when u.phone_confirmed_at is not null and coalesce(u.phone, '') <> '' then '+' || regexp_replace(u.phone, '\D', '', 'g') end;
  if v_email is null and v_phone is null then raise exception 'Not verified' using errcode = '42501'; end if;
  if (select count(*) from profiles where role = 'client' and created_at > now() - interval '1 hour') >= 120 then
    raise exception 'Too many new accounts right now. Please try again later.';
  end if;

  v_name := left(btrim(coalesce(nullif(btrim(p_name), ''), u.raw_user_meta_data->>'name', '')), 120);
  if v_name = '' then v_name := coalesce(split_part(v_email, '@', 1), 'New sign-up'); end if;
  v_interest := coalesce(p_interest, u.raw_user_meta_data->>'interest');
  v_interest := case when v_interest in ('buying', 'selling', 'other') then v_interest else 'other' end;
  v_label := case v_interest when 'buying' then 'Buying' when 'selling' then 'Selling' else 'Just looking' end;

  -- Same phone or email as a contact Zack already has, who has no sign-in of their own yet.
  select c.id, c.name into v_match, v_match_name from contacts c
   where ((v_phone is not null and length(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g')) >= 10
            and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10) = right(v_phone, 10))
       or (v_email is not null and (lower(btrim(coalesce(c.email, ''))) = v_email or lower(btrim(coalesce(c.email2, ''))) = v_email)))
     and not exists (select 1 from profiles p where p.contact_id = c.id)
   order by c.updated_at desc nulls last limit 1;
  if v_match is not null then
    v_on_deal := exists (select 1 from deal_clients dc where dc.contact_id = v_match);
  end if;

  v_summary := 'Made an account on the client page (' || v_label || '). Gave: ' || v_name
    || coalesce(', ' || '(' || substr(v_phone, 3, 3) || ') ' || substr(v_phone, 6, 3) || '-' || substr(v_phone, 9), '')
    || coalesce(', ' || v_email, '') || '.'
    || (case when v_on_deal then ' Same phone or email as ' || v_match_name || ', who is on a deal. They see home search only until you tap Invite on that deal.' else '' end);

  if v_match is not null and not v_on_deal then
    v_cid := v_match;
    update contacts set next_touch = case when next_touch is null or next_touch > v_today then v_today else next_touch end,
                        tags = case when 'Portal account' = any(coalesce(tags, '{}')) then tags else coalesce(tags, '{}') || 'Portal account'::text end
     where id = v_cid;
  else
    insert into contacts (name, phone, email, type, stage, tags, source, next_touch, notes)
    values (v_name,
            case when v_phone is not null and length(v_phone) = 12 then substr(v_phone, 3, 3) || '-' || substr(v_phone, 6, 3) || '-' || substr(v_phone, 9) end,
            v_email, 'Lead', 'New lead', array['Lead', 'Website', 'Portal account'], 'Client page sign-up', v_today, v_summary)
    returning id into v_cid;
  end if;

  insert into profiles (id, role, contact_id) values (v_uid, 'client', v_cid);
  insert into connect_requests (name, phone, email, interest, note, wants_texts, contact_id, matched_existing)
  values (v_name, case when v_phone ~ '^\+1[0-9]{10}$' then v_phone end, v_email, v_interest,
          'Made their own account on the client page.' || (case when v_on_deal then ' Same phone or email as ' || v_match_name || ' (on a deal).' else '' end),
          false, v_cid, v_match is not null);
  insert into touches (contact_id, happened_on, kind, note) values (v_cid, v_today, 'note', left(v_summary, 1000));
  return case when v_match is not null and not v_on_deal then 'linked' else 'created' end;
end $$;
revoke execute on function public.claim_self_signup(text, text) from public, anon;
grant execute on function public.claim_self_signup(text, text) to authenticated;
