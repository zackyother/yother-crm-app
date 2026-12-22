-- Suggested replies to client texts (Zack, Dec 22: "read and form replies in my tone and ask
-- for my approval on the response"). A scheduled check reads new incoming texts and saves a
-- draft here. Nothing is sent until Zack taps Approve and send in the console.
create table if not exists public.reply_drafts (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,   -- the client's text
  contact_id uuid references public.contacts(id) on delete cascade,
  body text not null,
  status text not null default 'pending' check (status in ('pending','sent','dismissed')),
  source text not null default 'assistant',
  sent_message_id uuid references public.messages(id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
-- One open draft per incoming text.
create unique index if not exists reply_drafts_one_pending on public.reply_drafts (message_id) where status = 'pending';
create index if not exists reply_drafts_status on public.reply_drafts (status, created_at desc);

alter table public.reply_drafts enable row level security;
drop policy if exists agent_all on public.reply_drafts;
create policy agent_all on public.reply_drafts for all
  using ((select public.is_agent())) with check ((select public.is_agent()));
