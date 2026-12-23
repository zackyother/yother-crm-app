-- Page-update texts (Dec 23). Blake Talley's first feedback, passed on by Zack: "does it send
-- notifications when there are updates?" It didn't. Now, when Zack posts a new update on an active
-- deal or shares a new document there, each client on that deal who has signed in before and agreed
-- to texts gets one short text with a link to their page.
--   * Off until meta 'texting' has "pageAlerts": true (Zack turns it on).
--   * One text per person per deal per day; changes made close together share one text.
--   * Waits 10 minutes so a burst of edits becomes one text; never 8 PM to 8:30 AM Central, never
--     on Sunday (held to Monday 8:30 AM), per Zack's no-Sunday-outreach rule.
--   * Closed and cancelled deals never text, so filing past clients' papers sends nothing.
alter table public.messages add column if not exists purpose text;
alter table public.messages add column if not exists deal_id uuid references public.deals(id) on delete set null;
create index if not exists messages_page_alert_idx on public.messages(contact_id, deal_id) where purpose = 'page-alert';

create or replace function public.page_alert_time(p_from timestamptz)
returns timestamptz language plpgsql stable set search_path = public as $$
declare t timestamp := (p_from + interval '10 minutes') at time zone 'America/Chicago';
begin
  if t::time >= '20:00' then t := date_trunc('day', t) + interval '1 day 8 hours 30 minutes';
  elsif t::time < '08:30' then t := date_trunc('day', t) + interval '8 hours 30 minutes'; end if;
  if extract(isodow from t) = 7 then t := date_trunc('day', t) + interval '1 day 8 hours 30 minutes'; end if;
  return t at time zone 'America/Chicago';
end $$;

create or replace function public.queue_page_alert(p_deal uuid, p_what text)
returns int language plpgsql security definer set search_path = public as $$
declare
  d record; c record; n int := 0; link text; addr text; pend record; what text; at timestamptz; day_start timestamptz;
begin
  if coalesce((select (value->>'pageAlerts')::boolean from meta where key = 'texting'), false) is not true then return 0; end if;
  select id, address, status into d from deals where id = p_deal;
  if d.id is null or d.status <> 'active' then return 0; end if;
  link := coalesce((select value->>'portalLink' from meta where key = 'texting'), 'https://yother-crm-app.vercel.app');
  addr := case when d.address ~ '\d' then regexp_replace(split_part(d.address, ',', 1), '\s+(Court|Lane|Drive|Road|Street|Circle|Avenue)$', '', 'i') else null end;
  for c in
    select ct.id, ct.name from deal_clients dc join contacts ct on ct.id = dc.contact_id
    where dc.deal_id = p_deal and ct.sms_opted_in_at is not null and ct.sms_opted_out_at is null
      and exists (select 1 from profiles p where p.contact_id = ct.id)
  loop
    select id, body into pend from messages
      where contact_id = c.id and deal_id = p_deal and purpose = 'page-alert' and status = 'scheduled' limit 1;
    what := p_what;
    if pend.id is not null then
      if (pend.body ilike '%update%' and p_what <> 'update') or (pend.body ilike '%document%' and p_what <> 'document') then what := 'both'; end if;
    end if;
    what := case what when 'update' then 'a new update from Zack' when 'document' then 'a new document' else 'a new update and documents from Zack' end;
    if pend.id is not null then
      update messages set body = format('New on your page%s: %s. See it here: %s/deal', coalesce(' for ' || addr, ''), what, link) where id = pend.id;
    else
      at := page_alert_time(now());
      day_start := date_trunc('day', at at time zone 'America/Chicago') at time zone 'America/Chicago';
      -- Already texted about this deal that day: hold it to the next morning.
      if exists (select 1 from messages where contact_id = c.id and deal_id = p_deal and purpose = 'page-alert'
                 and status not in ('scheduled', 'skipped', 'failed') and coalesce(scheduled_for, created_at) >= day_start) then
        at := page_alert_time((day_start + interval '1 day 8 hours 20 minutes'));
      end if;
      insert into messages (contact_id, deal_id, direction, channel, body, status, scheduled_for, approved_by_agent, purpose)
      values (c.id, p_deal, 'out', 'sms', format('New on your page%s: %s. See it here: %s/deal', coalesce(' for ' || addr, ''), what, link),
              'scheduled', at, true, 'page-alert');
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.queue_page_alert(uuid, text) from public, anon, authenticated;

create or replace function public.page_alert_on_update() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.latest_update is not null and btrim(new.latest_update) <> '' and new.latest_update is distinct from old.latest_update then
    perform queue_page_alert(new.id, 'update');
  end if;
  return new;
end $$;
drop trigger if exists page_alert_on_update on public.deals;
create trigger page_alert_on_update after update of latest_update on public.deals for each row execute function page_alert_on_update();

create or replace function public.page_alert_on_document() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.visible_to_client and new.status = 'ready' and new.label not ilike '%(earlier version)%'
     and (tg_op = 'INSERT' or not old.visible_to_client or old.status <> 'ready') then
    perform queue_page_alert(new.deal_id, 'document');
  end if;
  return new;
end $$;
drop trigger if exists page_alert_on_document on public.deal_documents;
create trigger page_alert_on_document after insert or update of visible_to_client, status on public.deal_documents for each row execute function page_alert_on_document();
