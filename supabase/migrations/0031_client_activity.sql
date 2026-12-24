-- Client activity (Dec 24). Zack: "I need a view of people who have activated their accounts.. do i
-- get to see who is interacting with what and when they are?"
--   * client_activity: one row each time a signed-in client opens a screen, a document, a home or an
--     answer on their page, or taps Text Zack / Call. Nothing they type, no device or location.
--   * Who it was comes from their sign-in, never from the request. Zack's own sign-in, "View as
--     client" and anyone signed out are never counted.
--   * Clients can't read any of it, their own included. Only Zack can.
--   * Rows are kept for a year, then cleared.
create table if not exists public.client_activity (
  id bigint generated always as identity primary key,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  deal_id uuid references public.deals(id) on delete set null,
  action text not null check (action in ('home','offers','docs','market','vendors','homes','listing','answers','answer','form','document','text_zack','call_zack')),
  ref text check (char_length(ref) <= 80),     -- which document, home or answer
  at timestamptz not null default now()
);
create index if not exists client_activity_contact_idx on public.client_activity (contact_id, at desc);
create index if not exists client_activity_deal_idx on public.client_activity (deal_id);
create index if not exists client_activity_at_idx on public.client_activity (at);
alter table public.client_activity enable row level security;
revoke all on public.client_activity from anon, authenticated;
grant select on public.client_activity to authenticated;
drop policy if exists agent_read on public.client_activity;
create policy agent_read on public.client_activity for select to authenticated using ((select public.is_agent()));

-- The only way a row gets in. Quietly does nothing for Zack, for anyone with no contact card, and
-- for anything that isn't theirs; the same thing again within 5 minutes counts once.
create or replace function public.log_client_activity(p_action text, p_ref text default null, p_deal uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_contact uuid; v_deal uuid; v_ref text := nullif(left(btrim(coalesce(p_ref, '')), 80), '');
begin
  select p.contact_id into v_contact from profiles p where p.id = (select auth.uid());
  if v_contact is null or (select is_agent()) then return; end if;
  if p_action is null or p_action not in ('home','offers','docs','market','vendors','homes','listing','answers','answer','form','document','text_zack','call_zack') then return; end if;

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

-- Everything the Client activity view shows, in one answer, for the console and for Zack's CRM page.
-- A visit is a run of activity with no gap over 30 minutes. Days are Central time.
create or replace function public.client_activity_report()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  -- Zack's sign-in, or his own database connection (his CRM page); never a client's sign-in.
  if not ((select is_agent()) or (auth.uid() is null and session_user in ('postgres', 'supabase_admin'))) then raise exception 'not allowed'; end if;
  with
  login as (
    select p.contact_id, max(u.last_sign_in_at) as signed_in, min(u.created_at) as made
    from profiles p join auth.users u on u.id = p.id
    where p.contact_id is not null and p.role <> 'agent' group by 1
  ),
  inv as (select contact_id, min(created_at) as at, (array_agg(channel order by created_at desc))[1] as channel
          from client_invites where status <> 'skipped' group by 1),
  sup as (select contact_id, min(created_at) as at, min(confirmed_at) as confirmed from sms_signups where contact_id is not null group by 1),
  on_deal as (
    select dc.contact_id, jsonb_agg(jsonb_build_object('id', d.id, 'address', d.address, 'kind', d.kind, 'status', d.status)
             order by (d.status = 'active') desc, d.closing_on desc nulls last, d.created_at desc) as deals,
           bool_or(d.status = 'active') as active
    from deal_clients dc join deals d on d.id = dc.deal_id where d.status <> 'cancelled' group by 1
  ),
  ev as (
    select a.contact_id, a.at, a.action,
           case a.action when 'document' then doc.label when 'listing' then split_part(l.unparsed_address, ',', 1) when 'answer' then a.ref end as label,
           a.deal_id
      from client_activity a
      left join deal_documents doc on a.action = 'document' and doc.id::text = a.ref
      left join listings l on a.action = 'listing' and l.listing_key = a.ref
      where a.at > now() - interval '90 days'
    union all select contact_id, signed_in, 'signed_in', null, null from login where signed_in > now() - interval '90 days'
    union all select t.contact_id, t.at, 'vendor_' || t.action, c.name || ' (' || v.category || ')', t.deal_id
      from vendor_taps t join recommended_vendors v on v.id = t.vendor_id join contacts c on c.id = v.contact_id
      where t.contact_id is not null and t.at > now() - interval '90 days'
    union all select contact_id, created_at,
             case when body ~ '^(Sent you|Updated) their (property questionnaire|home wish list)' then 'form_sent' when kind = 'tour' then 'tour' else 'asked' end,
             left(body, 140), null
      from home_questions where contact_id is not null and created_at > now() - interval '90 days'
    union all select r.contact_id, r.created_at, case r.reaction when 'like' then 'liked' else 'passed' end, split_part(l.unparsed_address, ',', 1), null
      from listing_reactions r left join listings l on l.listing_key = r.listing_key where r.created_at > now() - interval '90 days'
    union all select contact_id, created_at, 'saved_search', name, null from saved_searches where created_at > now() - interval '90 days'
  ),
  marked as (
    select ev.*, case when at - lag(at) over w <= interval '30 minutes' then 0 else 1 end as starts
    from ev window w as (partition by contact_id order by at, action)
  ),
  v as (
    select marked.*, sum(starts) over (partition by contact_id order by at, action rows unbounded preceding) as visit,
           (at at time zone 'America/Chicago')::date as day,
           row_number() over (partition by contact_id order by at desc) as newest
    from marked
  ),
  who as (
    select contact_id from on_deal union select contact_id from login union select contact_id from inv
    union select contact_id from sup union select id from contacts where signup_token is not null
  ),
  person as (
    select c.id, coalesce(c.legacy_id, c.id::text) as cid, c.name,
      case when login.signed_in is not null or exists (select 1 from v where v.contact_id = c.id) then 'in'
           when login.contact_id is not null or sup.confirmed is not null then 'signed_up'
           when inv.contact_id is not null or sup.contact_id is not null or c.signup_token is not null then 'invited'
           else 'none' end as status,
      case when inv.channel is not null then inv.channel when sup.contact_id is not null then 'form' when c.signup_token is not null then 'link' end as how,
      coalesce(inv.at, sup.at) as invited_at, sup.confirmed as signed_up_at,
      greatest(login.signed_in, (select max(at) from v where v.contact_id = c.id)) as last_at,
      (select count(*) from v where v.contact_id = c.id and starts = 1 and at > now() - interval '7 days') as visits7,
      (select count(*) from v where v.contact_id = c.id and starts = 1 and at > now() - interval '30 days') as visits30,
      (select jsonb_agg((select count(*) from v where v.contact_id = c.id and v.day = g::date) order by g)
         from generate_series((now() at time zone 'America/Chicago')::date - 13, (now() at time zone 'America/Chicago')::date, interval '1 day') g) as days,
      coalesce(on_deal.deals, '[]'::jsonb) as deals, coalesce(on_deal.active, false) as active,
      (select jsonb_agg(jsonb_build_object('at', v.at, 'a', v.action, 'l', v.label, 'v', v.visit,
                'd', (select split_part(d.address, ',', 1) from deals d where d.id = v.deal_id)) order by v.at desc)
         from v where v.contact_id = c.id and v.newest <= 60) as events
    from who join contacts c on c.id = who.contact_id
    left join login on login.contact_id = c.id left join inv on inv.contact_id = c.id
    left join sup on sup.contact_id = c.id left join on_deal on on_deal.contact_id = c.id
    where not exists (select 1 from profiles p where p.contact_id = c.id and p.role = 'agent')
  )
  select jsonb_build_object(
    'totals', jsonb_build_object(
      'invited', (select count(*) from person where status <> 'none'),
      'signed_in', (select count(*) from person where status = 'in'),
      'week', (select count(distinct contact_id) from v where at > now() - interval '7 days'),
      'week_before', (select count(distinct contact_id) from v where at > now() - interval '14 days' and at <= now() - interval '7 days'),
      'visits', (select count(*) from v where starts = 1 and at > now() - interval '7 days'),
      'visits_before', (select count(*) from v where starts = 1 and at > now() - interval '14 days' and at <= now() - interval '7 days')),
    'since', (select min(at) from client_activity),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('a', action, 'n', n, 'people', people) order by n desc, action), '[]'::jsonb)
            from (select action, count(*) as n, count(distinct contact_id) as people from v
                  where at > now() - interval '30 days' and action <> 'signed_in' group by 1 order by 2 desc, 1 limit 8) t),
    'people', (select coalesce(jsonb_agg(to_jsonb(person) order by last_at desc nulls last,
                 array_position(array['in','signed_up','invited','none'], status), active desc, name), '[]'::jsonb) from person)
  ) into r;
  return r;
end $$;
revoke all on function public.client_activity_report() from public, anon;
grant execute on function public.client_activity_report() to authenticated;
