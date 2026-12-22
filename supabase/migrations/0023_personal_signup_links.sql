-- Personal text sign-up links for clients Zack already has (Dec 22). Each contact can get one
-- random link token; the link opens the sign-up page with their first name and the last 4 digits
-- of their cell shown, so they only tick the consent box. The plain /text-signup stays for new people.
-- The sign-up itself goes into sms_signups exactly as the public form's does (same consent text,
-- same 3-a-day limit, opted in only after they reply YES).
alter table public.contacts add column if not exists signup_token text unique;

-- What the personal page may show: first name and the last 4 digits of the cell. Nothing else.
create or replace function public.signup_link_info(p_token text)
returns table (first_name text, phone_last4 text)
language sql stable security definer set search_path = public as $$
  select split_part(regexp_replace(trim(c.name), '^Sample:\s*', ''), ' ', 1),
         right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 4)
  from contacts c
  where p_token is not null and length(p_token) >= 24 and c.signup_token = p_token
    and length(right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10)) = 10;
$$;

-- Records the sign-up for the link's contact and returns the number to text "reply YES" to.
create or replace function public.text_signup_with_link(p_token text, p_consent text)
returns text
language plpgsql security definer set search_path = public as $$
declare c record; e164 text;
begin
  select id, name, phone into c from contacts
   where p_token is not null and length(p_token) >= 24 and signup_token = p_token;
  if c.id is null then raise exception 'link not found' using errcode = 'P0002'; end if;
  e164 := '+1' || right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10);
  if e164 !~ '^\+1[0-9]{10}$' then raise exception 'no cell on file' using errcode = 'P0002'; end if;
  insert into sms_signups (name, phone, consent_text) values (left(trim(c.name), 120), e164, p_consent);
  return e164;
end $$;

revoke all on function public.signup_link_info(text) from public;
revoke all on function public.text_signup_with_link(text, text) from public;
grant execute on function public.signup_link_info(text) to anon, authenticated;
grant execute on function public.text_signup_with_link(text, text) to anon, authenticated;
