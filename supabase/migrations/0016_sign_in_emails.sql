-- Sign-in emails sent by the site itself (through Resend), so each address gets at most a few
-- codes an hour. Only the site's server key reads or writes this table. The address is stored
-- as a sha256 hash, never in plain text.
create table if not exists public.sign_in_emails (
  id bigint generated always as identity primary key,
  email_hash text not null,
  sent_at timestamptz not null default now()
);
create index if not exists sign_in_emails_hash_idx on public.sign_in_emails (email_hash, sent_at desc);
alter table public.sign_in_emails enable row level security;
revoke all on public.sign_in_emails from anon, authenticated;
