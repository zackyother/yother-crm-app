-- The page assistant (Dec 24). Zack: "Can we have some type of chatbot pwered by Claude in the portal
-- for clients?", "Maybe even a bot for their page in general".
--   * assistant_settings: who it speaks for, how it sounds, what it may read, and its limits. One row,
--     so another agent or brokerage is a change of settings, not code.
--   * assistant_usage: one row per message with counts and cost. Never what anyone typed or was told.
--   * assistant_begin() / assistant_finish(): the only way a row gets in, and where the limits hold.
-- Off until `enabled` is turned on. Paper contents and MLS listing details stay out of the AI service
-- until read_documents and share_listings are turned on.

create table if not exists public.assistant_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,
  agent_first text,                    -- blank = first word of mls_settings.agent_name
  market text,
  tone text check (char_length(tone) <= 600),
  hand_off text check (char_length(hand_off) <= 300),
  area_note text check (char_length(area_note) <= 600),
  model text not null default 'claude-opus-5-6',
  effort text not null default 'low' check (effort in ('low', 'medium', 'high')),
  per_client_daily int not null default 40 check (per_client_daily between 1 and 500),
  monthly_messages int not null default 2000 check (monthly_messages between 1 and 100000),
  monthly_cost_usd numeric not null default 25 check (monthly_cost_usd between 0 and 2000),
  read_documents boolean not null default false,
  share_listings boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.assistant_settings (id) values (1) on conflict (id) do nothing;
alter table public.assistant_settings enable row level security;
revoke all on public.assistant_settings from anon;
drop policy if exists agent_all on public.assistant_settings;
create policy agent_all on public.assistant_settings for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));
-- No secrets in here; the server reads it with the client's own sign-in.
drop policy if exists client_read on public.assistant_settings;
create policy client_read on public.assistant_settings for select to authenticated using (true);

create table if not exists public.assistant_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  contact_id uuid references public.contacts(id) on delete set null,
  at timestamptz not null default now(),
  finished_at timestamptz,
  model text,
  input_tokens int, output_tokens int,
  cost_usd numeric not null default 0.05,   -- held at a cautious guess until the message finishes
  tools text[] not null default '{}',
  flags text[] not null default '{}'        -- which safety check stepped in, if any
);
create index if not exists assistant_usage_user_idx on public.assistant_usage (user_id, at desc);
create index if not exists assistant_usage_at_idx on public.assistant_usage (at);
create index if not exists assistant_usage_contact_idx on public.assistant_usage (contact_id);
alter table public.assistant_usage enable row level security;
revoke all on public.assistant_usage from anon, authenticated;
grant select on public.assistant_usage to authenticated;
drop policy if exists agent_read on public.assistant_usage;
create policy agent_read on public.assistant_usage for select to authenticated using ((select public.is_agent()));

create or replace function public.assistant_begin()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid := (select auth.uid()); v_contact uuid; v_role text; s assistant_settings; v_id uuid; v_day timestamptz; v_month timestamptz;
begin
  if v_user is null then return jsonb_build_object('ok', false, 'why', 'signin'); end if;
  select p.contact_id, p.role into v_contact, v_role from profiles p where p.id = v_user;
  select * into s from assistant_settings where id = 1;
  if v_role is null or s.id is null or not s.enabled then return jsonb_build_object('ok', false, 'why', 'off'); end if;
  -- One at a time, so a burst from many tabs can't slip past the count.
  perform pg_advisory_xact_lock(hashtext('assistant_begin'));
  v_day := date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago';
  v_month := date_trunc('month', now() at time zone 'America/Chicago') at time zone 'America/Chicago';
  if (select count(*) from assistant_usage where user_id = v_user and at > now() - interval '1 minute') >= 8 then return jsonb_build_object('ok', false, 'why', 'minute'); end if;
  if (select count(*) from assistant_usage where user_id = v_user and at >= v_day) >= s.per_client_daily then return jsonb_build_object('ok', false, 'why', 'day'); end if;
  if (select count(*) >= s.monthly_messages or coalesce(sum(cost_usd), 0) >= s.monthly_cost_usd from assistant_usage where at >= v_month) then return jsonb_build_object('ok', false, 'why', 'month'); end if;
  insert into assistant_usage (user_id, contact_id) values (v_user, v_contact) returning id into v_id;
  if random() < 0.01 then delete from assistant_usage where at < now() - interval '13 months'; end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke all on function public.assistant_begin() from public, anon;
grant execute on function public.assistant_begin() to authenticated;

-- Fills in one message's row, once.
create or replace function public.assistant_finish(p_id uuid, p_model text, p_input int, p_output int, p_cost numeric, p_tools text[] default '{}', p_flags text[] default '{}')
returns void language plpgsql security definer set search_path = public as $$
begin
  update assistant_usage set finished_at = now(), model = left(p_model, 60),
    input_tokens = least(greatest(coalesce(p_input, 0), 0), 2000000), output_tokens = least(greatest(coalesce(p_output, 0), 0), 200000),
    cost_usd = least(greatest(coalesce(p_cost, 0), 0), 0.75),
    tools = (select coalesce(array_agg(left(x, 40)), '{}') from unnest(p_tools[1:12]) x), flags = (select coalesce(array_agg(left(x, 40)), '{}') from unnest(p_flags[1:12]) x)
  where id = p_id and finished_at is null and at > now() - interval '10 minutes';
end $$;
-- The site's server only (0037): a signed-in client could call it with a made-up cost and use up the month's limit.
revoke all on function public.assistant_finish(uuid, text, int, int, numeric, text[], text[]) from public, anon, authenticated;
grant execute on function public.assistant_finish(uuid, text, int, int, numeric, text[], text[]) to service_role;
