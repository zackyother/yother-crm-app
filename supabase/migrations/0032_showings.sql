-- Showings and feedback (Dec 24). Zack: "Our seller pages need some tab or something showing
-- feedback they've received on their showings... we should be able to see how many times it's been
-- shown and the feedback that was submitted if you were linked to ShowingTime"
--   * ShowingTime has no link an agent can turn on, but it emails every booking and every piece of
--     feedback. The vault inbox check reads those emails (src/lib/showing-mail.ts) and calls
--     record_showing_event().
--   * A seller gets dates and a count. Feedback waits until Zack has read it and shared it, because
--     agents write private things about their buyers. The seller never gets the agent's name, the
--     original comment or anything still waiting: seller_showings() is their only way in.
--   * Nothing here texts or emails anyone.

create table if not exists public.listing_showings (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  appt_no text not null unique,                    -- ShowingTime's appointment number, the same on every email about it
  starts_at timestamptz not null,
  ends_at timestamptz,
  status text not null default 'requested' check (status in ('requested','confirmed','cancelled','declined')),
  not_shown boolean not null default false,        -- Zack: it was booked but didn't happen
  agent_name text, agent_office text,              -- only Zack sees these
  origin text not null default 'email' check (origin in ('email','sample')),
  last_event_at timestamptz not null,              -- when the newest email about it was sent
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists listing_showings_deal_idx on public.listing_showings (deal_id, starts_at);

create table if not exists public.showing_feedback (
  showing_id uuid primary key references public.listing_showings(id) on delete cascade,
  interest text, experience text, price_opinion text,
  rating int check (rating between 1 and 5),
  comment text,                                    -- what the agent wrote; only Zack sees this
  received_at timestamptz not null,
  review text not null default 'new' check (review in ('new','shared','hidden')),
  seller_comment text,                             -- Zack's version, what the seller reads
  reviewed_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists showing_feedback_new_idx on public.showing_feedback (received_at) where review = 'new';

-- Which ShowingTime emails have been read. No agent details or comments here.
create table if not exists public.showing_mail (
  message_id text primary key,
  status text not null check (status in ('saved','no_deal','skipped','failed')),
  mls_number text, address text, note text,
  received_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.listing_showings enable row level security;
alter table public.showing_feedback enable row level security;
alter table public.showing_mail enable row level security;
do $$ declare t text; begin
  foreach t in array array['listing_showings','showing_feedback','showing_mail'] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('drop policy if exists agent_all on public.%I', t);
    execute format('create policy agent_all on public.%I for all to authenticated using ((select public.is_agent())) with check ((select public.is_agent()))', t);
  end loop;
end $$;

-- Zack can switch the whole thing off for one seller.
alter table public.deals add column if not exists show_showings boolean not null default true;
-- The sender the vault check trusts for this. Null = off.
alter table public.vault_mail_settings add column if not exists showing_sender text;

-- The sale a ShowingTime email is about: the MLS number first, then the street address.
create or replace function public.showing_deal(p_mls text, p_address text) returns uuid
language sql stable set search_path = public as $$
  select id from deals
   where kind = 'sell' and status in ('active','closed')
     and (mls_number = nullif(btrim(p_mls), '') or street_key(address) = street_key(p_address))
   order by (mls_number = nullif(btrim(p_mls), '')) desc nulls last, (status = 'active') desc, created_at desc
   limit 1
$$;
revoke execute on function public.showing_deal(text, text) from public, anon;
grant execute on function public.showing_deal(text, text) to authenticated, service_role;

-- One ShowingTime email in. Safe to run twice and in any order: an older email never undoes a newer
-- one. A home with no sale in the CRM is left alone (returns no_deal), so nothing is ever made up.
create or replace function public.record_showing_event(
  p_event text, p_appt text, p_mls text, p_address text, p_starts timestamptz, p_ends timestamptz, p_at timestamptz,
  p_agent text default null, p_office text default null, p_feedback jsonb default null, p_origin text default 'email') returns jsonb
language plpgsql set search_path = public as $$
declare v_deal uuid; v_id uuid; v_status text; f record; v_new record;
begin
  if not (select public.is_agent()) and current_user not in ('postgres','service_role') then
    raise exception 'only the agent can record showings' using errcode = '42501';
  end if;
  v_status := case p_event when 'requested' then 'requested' when 'rescheduled' then 'requested' when 'confirmed' then 'confirmed'
                           when 'cancelled' then 'cancelled' when 'declined' then 'declined' when 'feedback' then 'confirmed' end;
  if v_status is null then raise exception 'unknown showing event %', p_event; end if;
  if p_event = 'feedback' and p_feedback is null then raise exception 'feedback event without feedback'; end if;

  v_deal := showing_deal(p_mls, p_address);
  if v_deal is null then return jsonb_build_object('status', 'no_deal'); end if;

  insert into listing_showings as s (deal_id, appt_no, starts_at, ends_at, status, agent_name, agent_office, origin, last_event_at)
  values (v_deal, p_appt, p_starts, p_ends, v_status, nullif(btrim(p_agent), ''), nullif(btrim(p_office), ''), p_origin, p_at)
  on conflict (appt_no) do update set
    status = case when excluded.last_event_at >= s.last_event_at then excluded.status else s.status end,
    starts_at = case when excluded.last_event_at >= s.last_event_at then excluded.starts_at else s.starts_at end,
    ends_at = case when excluded.last_event_at >= s.last_event_at then excluded.ends_at else s.ends_at end,
    agent_name = coalesce(excluded.agent_name, s.agent_name),
    agent_office = coalesce(excluded.agent_office, s.agent_office),
    last_event_at = greatest(excluded.last_event_at, s.last_event_at),
    updated_at = now()
  returning id into v_id;

  if p_event = 'feedback' then
    select nullif(btrim(p_feedback->>'interest'), '') as interest, nullif(btrim(p_feedback->>'experience'), '') as experience,
           nullif(btrim(p_feedback->>'price'), '') as price, (p_feedback->>'rating')::int as rating,
           nullif(btrim(p_feedback->>'comment'), '') as comment into v_new;
    select * into f from showing_feedback where showing_id = v_id;
    if not found then
      insert into showing_feedback (showing_id, interest, experience, price_opinion, rating, comment, received_at)
      values (v_id, v_new.interest, v_new.experience, v_new.price, v_new.rating, v_new.comment, p_at);
    elsif p_at > f.received_at and (f.interest, f.experience, f.price_opinion, f.rating, f.comment)
          is distinct from (v_new.interest, v_new.experience, v_new.price, v_new.rating, v_new.comment) then
      -- The agent changed what they said: Zack reads it again before the seller sees anything.
      update showing_feedback set interest = v_new.interest, experience = v_new.experience, price_opinion = v_new.price,
             rating = v_new.rating, comment = v_new.comment, received_at = p_at, review = 'new', seller_comment = null, reviewed_at = null, updated_at = now()
       where showing_id = v_id;
    end if;
  end if;
  return jsonb_build_object('status', 'saved', 'deal_id', v_deal, 'showing_id', v_id);
end $$;
revoke execute on function public.record_showing_event(text,text,text,text,timestamptz,timestamptz,timestamptz,text,text,jsonb,text) from public, anon;
grant execute on function public.record_showing_event(text,text,text,text,timestamptz,timestamptz,timestamptz,text,text,jsonb,text) to authenticated, service_role;

-- Zack's decision on one piece of feedback. 'shared' shows the seller the answers plus p_comment
-- (leave it empty to share the answers alone); 'hidden' keeps all of it from them; 'new' puts it back.
create or replace function public.review_showing_feedback(p_showing uuid, p_review text, p_comment text default null) returns void
language plpgsql set search_path = public as $$
begin
  if not (select public.is_agent()) and current_user not in ('postgres','service_role') then
    raise exception 'only the agent can review feedback' using errcode = '42501';
  end if;
  update showing_feedback set review = p_review,
    seller_comment = case when p_review = 'shared' then nullif(left(btrim(coalesce(p_comment, '')), 1500), '') else seller_comment end,
    reviewed_at = case when p_review = 'new' then null else now() end, updated_at = now()
  where showing_id = p_showing;
  if not found then raise exception 'That feedback is no longer here.'; end if;
end $$;
revoke execute on function public.review_showing_feedback(uuid, text, text) from public, anon;
grant execute on function public.review_showing_feedback(uuid, text, text) to authenticated, service_role;

-- What a seller sees, and all they can see: when each showing was, and feedback Zack has shared.
-- Null when it isn't their sale or Zack has switched it off. Zack gets the same answer, so
-- "View as client" matches the seller's own page.
create or replace function public.seller_showings(p_deal uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('items', coalesce((
      select jsonb_agg(jsonb_build_object('at', s.starts_at, 'ends', s.ends_at, 'feedback',
          case when f.review = 'shared' then jsonb_build_object('interest', f.interest, 'experience', f.experience,
            'price', f.price_opinion, 'rating', f.rating, 'comment', f.seller_comment) end) order by s.starts_at desc)
        from listing_showings s left join showing_feedback f on f.showing_id = s.id
       where s.deal_id = d.id and s.status = 'confirmed' and not s.not_shown), '[]'::jsonb),
      'sample', exists (select 1 from listing_showings s where s.deal_id = d.id and s.origin = 'sample'))
    from deals d
   where d.id = p_deal and d.kind = 'sell' and d.status in ('active','closed') and d.show_showings
     and ((select is_agent()) or exists (select 1 from deal_clients dc join profiles p on p.contact_id = dc.contact_id
                                          where dc.deal_id = d.id and p.id = (select auth.uid())))
$$;
revoke execute on function public.seller_showings(uuid) from public, anon;
grant execute on function public.seller_showings(uuid) to authenticated;

-- Client activity: count the Showings screen too (same function as 0031 plus 'showings').
alter table public.client_activity drop constraint if exists client_activity_action_check;
alter table public.client_activity add constraint client_activity_action_check
  check (action in ('home','offers','showings','docs','market','vendors','homes','listing','answers','answer','form','document','text_zack','call_zack'));
create or replace function public.log_client_activity(p_action text, p_ref text default null, p_deal uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_contact uuid; v_deal uuid; v_ref text := nullif(left(btrim(coalesce(p_ref, '')), 80), '');
begin
  select p.contact_id into v_contact from profiles p where p.id = (select auth.uid());
  if v_contact is null or (select is_agent()) then return; end if;
  if p_action is null or p_action not in ('home','offers','showings','docs','market','vendors','homes','listing','answers','answer','form','document','text_zack','call_zack') then return; end if;

  if p_action = 'document' then
    if v_ref !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return; end if;
    select d.deal_id into v_deal from deal_documents d join deal_clients dc on dc.deal_id = d.deal_id and dc.contact_id = v_contact
      where d.id = v_ref::uuid and d.visible_to_client;
    if v_deal is null then return; end if;
  else
    if p_action = 'listing' then
      if not exists (select 1 from listings l where l.listing_key = v_ref) then return; end if;
    elsif p_action = 'answer' then
      if v_ref is null or v_ref !~ '^[a-z0-9-]{1,60}$' then return; end if;
    else v_ref := null; end if;
    select dc.deal_id into v_deal from deal_clients dc where dc.contact_id = v_contact and dc.deal_id = p_deal;
  end if;

  if exists (select 1 from client_activity a where a.contact_id = v_contact and a.action = p_action
             and a.ref is not distinct from v_ref and a.deal_id is not distinct from v_deal and a.at > now() - interval '5 minutes') then return; end if;
  if (select count(*) from client_activity a where a.contact_id = v_contact and a.at > now() - interval '1 day') >= 400 then return; end if;
  insert into client_activity (contact_id, deal_id, action, ref) values (v_contact, v_deal, p_action, v_ref);
  if random() < 0.02 then delete from client_activity where at < now() - interval '1 year'; end if;
end $$;
revoke all on function public.log_client_activity(text, text, uuid) from public, anon;
grant execute on function public.log_client_activity(text, text, uuid) to authenticated;
