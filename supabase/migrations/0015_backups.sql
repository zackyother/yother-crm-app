-- Nightly backups. The site copies every table into a private file in Zack's Vercel account
-- (a private Vercel Blob store, separate from this database), so a lost or paused database
-- can be rebuilt. See /api/cron/backup and Console > Backups.

-- Tables a backup leaves out or trims:
--   deal_document_chunks: pieces of an upload in progress; they're deleted once the file lands.
--   vault_mail_settings: the Google sign-in for the vault inbox is left out (refresh_token,
--   setup_token_hash). After a restore, Zack connects the vault inbox again.

-- One row per backup run, so the console can show when the last one worked.
create table if not exists public.backup_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  trigger text not null default 'nightly' check (trigger in ('nightly', 'manual')),
  status text not null default 'running' check (status in ('running', 'ok', 'failed')),
  pathname text,                -- where the file sits in the Blob store
  bytes bigint,                 -- size of the saved (compressed) file
  row_counts jsonb,             -- {"contacts": 1100, ...}
  error text
);
create index if not exists backup_runs_started_idx on public.backup_runs (started_at desc);
alter table public.backup_runs enable row level security;
drop policy if exists agent_all on public.backup_runs;
create policy agent_all on public.backup_runs for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));

-- Only the site's server key or Zack's own sign-in may read a whole table this way.
-- (It reads the caller from the request's sign-in, not current_user, because the two
-- functions below run as their owner.)
create or replace function public.backup_allowed() returns boolean
language sql stable security invoker set search_path = public
as $$
  select coalesce(auth.role(), '') = 'service_role'
      or coalesce((select public.is_agent()), false);
$$;

-- Every table in the public schema a backup copies, with its row count.
create or replace function public.backup_tables()
returns table (name text, row_count bigint)
language plpgsql stable security definer set search_path = public
as $$
declare t text;
begin
  if not public.backup_allowed() then raise exception 'not allowed'; end if;
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and c.relname not in ('deal_document_chunks')
    order by c.relname
  loop
    name := t;
    execute format('select count(*) from public.%I', t) into row_count;
    return next;
  end loop;
  -- Who can sign in (no passwords or codes), and the list of stored documents.
  name := 'auth.users';      select count(*) into row_count from auth.users;      return next;
  name := 'storage.objects'; select count(*) into row_count from storage.objects; return next;
end;
$$;

-- One page of one table, as a JSON array. Rows come in a fixed order so pages don't overlap.
create or replace function public.backup_rows(p_table text, p_offset int default 0, p_limit int default 1000)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare out jsonb;
begin
  if not public.backup_allowed() then raise exception 'not allowed'; end if;
  p_limit := least(greatest(coalesce(p_limit, 1000), 1), 5000);
  p_offset := greatest(coalesce(p_offset, 0), 0);

  if p_table = 'auth.users' then
    select coalesce(jsonb_agg(r), '[]') into out from (
      select id, email, phone, created_at, last_sign_in_at, raw_user_meta_data
      from auth.users order by id limit p_limit offset p_offset) r;
  elsif p_table = 'storage.objects' then
    select coalesce(jsonb_agg(r), '[]') into out from (
      select id, bucket_id, name, metadata->>'size' as size, metadata->>'mimetype' as mimetype, created_at
      from storage.objects order by id limit p_limit offset p_offset) r;
  elsif p_table = 'vault_mail_settings' then
    select coalesce(jsonb_agg(to_jsonb(v) - 'refresh_token' - 'setup_token_hash'), '[]') into out
    from (select * from public.vault_mail_settings order by id limit p_limit offset p_offset) v;
  elsif exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname = p_table
      and c.relname not in ('deal_document_chunks')
  ) then
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(t)), ''[]'') from (select * from public.%I order by 1 limit %s offset %s) t',
      p_table, p_limit, p_offset) into out;
  else
    raise exception 'unknown table %', p_table;
  end if;
  return out;
end;
$$;

revoke all on function public.backup_allowed() from public, anon;
revoke all on function public.backup_tables() from public, anon;
revoke all on function public.backup_rows(text, int, int) from public, anon;
grant execute on function public.backup_allowed() to authenticated, service_role;
grant execute on function public.backup_tables() to authenticated, service_role;
grant execute on function public.backup_rows(text, int, int) to authenticated, service_role;
