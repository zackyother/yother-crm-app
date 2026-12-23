-- Anyone who signs up by text gets a page (Zack, Dec 23: "If someone texts the page, they should
-- absolutely get a page"). When a number replies YES to the sign-up text and isn't on any contact
-- yet, the sign-up becomes a Lead contact, so the automatic sign-in link can go to them.
-- Only the Twilio webhook (service key) calls this, and only after a real YES from that number.
-- It never makes a second contact for a number that's already on one, and it only uses a
-- sign-up from the last 30 days (name and consent on file), never a bare YES from a stranger.
create or replace function public.contact_from_text_signup(p_phone text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_digits text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_cid uuid;
  v_name text;
  v_today date := (now() at time zone 'America/Chicago')::date;
begin
  if length(v_digits) <> 10 then return null; end if;

  select id into v_cid from contacts
   where right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = v_digits
   order by updated_at desc limit 1;

  if v_cid is null then
    select left(btrim(name), 120) into v_name from sms_signups
     where phone = '+1' || v_digits and created_at > now() - interval '30 days'
     order by created_at desc limit 1;
    if v_name is null or v_name = '' then return null; end if;

    insert into contacts (name, phone, type, stage, tags, source, next_touch, notes,
                          sms_opted_in_at, sms_opt_in_source)
    values (v_name,
            substr(v_digits, 1, 3) || '-' || substr(v_digits, 4, 3) || '-' || substr(v_digits, 7),
            'Lead', 'New lead', array['Lead', 'Text sign-up'], 'Text sign-up',
            -- Zack doesn't do outreach on Sundays: a Sunday sign-up is due Monday.
            case when extract(isodow from v_today) = 7 then v_today + 1 else v_today end,
            'Signed up for texts on the website and replied YES.',
            now(), 'text reply')
    returning id into v_cid;
  end if;

  update sms_signups set contact_id = v_cid
   where phone = '+1' || v_digits and contact_id is null;
  return v_cid;
end $$;

revoke all on function public.contact_from_text_signup(text) from public, anon, authenticated;
grant execute on function public.contact_from_text_signup(text) to service_role;
