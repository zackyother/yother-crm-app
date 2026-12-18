-- Text sign-ups now need a YES reply before anyone is opted in (double opt-in).
-- The web form alone never opts a contact in and never clears an earlier STOP.
-- The Twilio webhook marks the sign-up confirmed when that number replies YES/START.
alter table public.sms_signups add column if not exists confirmed_at timestamptz;
create index if not exists sms_signups_phone_idx on public.sms_signups (phone, created_at desc);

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
   order by updated_at desc limit 1;
  new.contact_id := cid;     -- match only; the contact stays as it was until they reply YES
  return new;
end $$;
revoke execute on function public.apply_sms_signup() from public, anon, authenticated;
