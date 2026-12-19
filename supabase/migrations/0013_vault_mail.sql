-- Vault inbox: Zack shares documents from Dotloop to his vault Gmail address, and the site files
-- them into the matching deal's private folder by itself (every 15 minutes, /api/cron/vault-mail).
-- Every file goes in as "only you" (visible_to_client = false). Zack shares each one himself.

-- One row: which Gmail address may be connected, its Google sign-in, and how the last check went.
-- No access rules for signed-in users at all: only the site's server (service key) reads it.
create table if not exists public.vault_mail_settings (
  id int primary key default 1 check (id = 1),
  gmail_address text not null default 'yotherrealtyvault@gmail.com',
  allowed_sender text not null default 'hit-reply@dotloop.com',
  refresh_token text,
  connected_at timestamptz,
  last_check_at timestamptz,
  last_result text,
  needs_reconnect boolean not null default false,
  setup_token_hash text,          -- sha256 of a one-time link code for connecting (expires)
  setup_token_expires_at timestamptz
);
insert into public.vault_mail_settings (id) values (1) on conflict (id) do nothing;
alter table public.vault_mail_settings enable row level security;
revoke all on public.vault_mail_settings from anon, authenticated;

-- One row per attachment the site has looked at, so nothing is filed twice.
--   filed   = saved into that deal's folder (document_id)
--   no_deal = no deal matches the loop's address yet; tried again on every check
--   skipped = not a file type the folders take, too big, or the sender couldn't be verified
--   failed  = something went wrong; tried again on the next check
create table if not exists public.vault_mail_items (
  id uuid primary key default gen_random_uuid(),
  item_key text not null unique,  -- <gmail message id>|<attachment name>|<deal id or none>
  message_id text not null,
  attachment_name text not null,
  subject text,
  loop_address text,
  deal_id uuid references public.deals(id) on delete set null,
  document_id uuid references public.deal_documents(id) on delete set null,
  status text not null check (status in ('filed','no_deal','skipped','failed')),
  note text,
  received_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists vault_mail_items_message_idx on public.vault_mail_items(message_id);
create index if not exists vault_mail_items_status_idx on public.vault_mail_items(status, updated_at desc);
alter table public.vault_mail_items enable row level security;
create policy agent_read on public.vault_mail_items for select to authenticated
  using ((select public.is_agent()));
