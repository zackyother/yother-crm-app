-- Public text sign-up form (needed for Twilio's A2P 10DLC review).
-- Anyone may add a sign-up; only Zack (agent) can read them.
-- A sign-up whose phone matches a contact marks that contact as opted in.
-- Nothing is ever texted automatically: Zack still sends every message.
create table public.sms_signups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  phone text not null check (phone ~ '^\+1[0-9]{10}$'),
  consent_text text not null check (char_length(consent_text) between 20 and 1000),
  contact_id uuid references public.contacts(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.sms_signups (contact_id);
alter table public.sms_signups enable row level security;

-- Policy checks run after BEFORE triggers, so the insert policy allows any row
-- and the trigger below clears contact_id and sets it only on a phone match.
create policy signup_insert on public.sms_signups for insert to anon, authenticated with check (true);
create policy agent_all on public.sms_signups for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));

create or replace function public.apply_sms_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  new.contact_id := null;  -- only this trigger may set the match
  new.created_at := now();
  select id into cid from contacts
   where right(regexp_replace(coalesce(phone,''), '\D', '', 'g'), 10) = right(new.phone, 10)
   order by updated_at desc limit 1;
  if cid is not null then
    new.contact_id := cid;
    update contacts set sms_opted_in_at = now(), sms_opt_in_source = 'web form', sms_opted_out_at = null
     where id = cid;
  end if;
  return new;
end $$;
revoke execute on function public.apply_sms_signup() from public, anon, authenticated;

create trigger sms_signup_apply before insert on public.sms_signups
  for each row execute function public.apply_sms_signup();
