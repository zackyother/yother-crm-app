-- Reply to client texts from the CRM (Zack, Dec 22: "I thought I'd be able to respond from the CRM").
-- One rule decides who a reply may go to, used by the console, the pinned CRM page and the sender:
--   * never anyone who texted STOP (sms_opted_out_at set), never a contact with no mobile number;
--   * anyone who opted in (web sign-up confirmed with YES, or a YES/START text);
--   * and, only when the setting meta 'texting' {"replyToTexters": true} is on, anyone who has
--     texted Zack's number first (their own text starts the conversation).
create or replace function public.reply_block_reason(p_contact uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare c record; texters boolean;
begin
  select id, phone, sms_opted_in_at, sms_opted_out_at into c from contacts where id = p_contact;
  if not found then return 'That contact is gone.'; end if;
  if c.sms_opted_out_at is not null then return 'They texted STOP, so texts to them are off until they text START.'; end if;
  if coalesce(regexp_replace(c.phone, '\D', '', 'g'), '') !~ '^1?\d{10}$' then return 'There''s no mobile number on their contact card.'; end if;
  if c.sms_opted_in_at is not null then return null; end if;
  select coalesce((value->>'replyToTexters')::boolean, false) into texters from meta where key = 'texting';
  if coalesce(texters, false) and exists (select 1 from messages where contact_id = p_contact and direction = 'in') then return null; end if;
  return 'They haven''t signed up for texts yet.';
end $$;

-- Queues one reply to go out right away (the sender runs every minute). Used by the pinned CRM
-- page, which reaches the database directly. Agent or server only. On a Sunday (Central time) it
-- asks first, per Zack's no-Sunday-outreach rule. Optional p_draft marks a suggested reply as sent.
create or replace function public.queue_reply(p_contact uuid, p_body text, p_draft uuid default null, p_sunday_ok boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare why text; b text; mid uuid;
begin
  if not (public.is_agent() or session_user in ('postgres', 'supabase_admin') or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Not allowed';
  end if;
  why := public.reply_block_reason(p_contact);
  if why is not null then return jsonb_build_object('error', why); end if;
  if extract(dow from (now() at time zone 'America/Chicago')) = 0 and not p_sunday_ok then
    return jsonb_build_object('sunday', true);
  end if;
  -- Plain characters only: curly quotes and long dashes would split one text into three parts.
  b := btrim(translate(coalesce(p_body, ''), E'\u2018\u2019\u201B\u2032\u201C\u201D\u201F\u2033\u2013\u2014\u2212\u00A0\u2009\u202F', E'''''''''""""---   '));
  b := replace(b, E'\u2026', '...');
  if b = '' then return jsonb_build_object('error', 'The reply is empty.'); end if;
  if length(b) > 640 then return jsonb_build_object('error', 'Keep it under 640 characters.'); end if;
  -- The first text to anyone carries the opt-out line, as carriers expect.
  if not exists (select 1 from messages where contact_id = p_contact and direction = 'out' and status not in ('scheduled', 'canceled', 'skipped'))
     and b !~ '\mSTOP\M' then
    b := b || E'\nReply STOP to opt out.';
  end if;
  -- The test database sets meta 'texting' {"testOnly": true}: replies there are saved as test texts, never sent.
  insert into messages (contact_id, direction, channel, body, status, scheduled_for, approved_by_agent)
  values (p_contact, 'out', 'sms', b,
    case when coalesce((select (value->>'testOnly')::boolean from meta where key = 'texting'), false) then 'test' else 'scheduled' end,
    now(), true) returning id into mid;
  if p_draft is not null and to_regclass('public.reply_drafts') is not null then
    execute 'update public.reply_drafts set status = ''sent'', body = $1, sent_message_id = $2, decided_at = now() where id = $3 and status = ''pending'''
      using b, mid, p_draft;
  end if;
  return jsonb_build_object('ok', true, 'id', mid, 'body', b);
end $$;

revoke all on function public.reply_block_reason(uuid) from public, anon;
revoke all on function public.queue_reply(uuid, text, uuid, boolean) from public, anon;
grant execute on function public.reply_block_reason(uuid) to authenticated, service_role;
grant execute on function public.queue_reply(uuid, text, uuid, boolean) to authenticated, service_role;

-- Zack's pick, Dec 22: "Reply to anyone" (who texts him first). STOP still blocks.
insert into public.meta (key, value) values ('texting', '{"replyToTexters": true}') on conflict (key) do update set value = public.meta.value || '{"replyToTexters": true}', updated_at = now();
-- On the TEST database only (never the real one), also run:
--   update public.meta set value = value || '{"testOnly": true}' where key = 'texting';
