-- Private document folder for each deal (contracts, inspections, appraisals, closing papers).
-- Files live in a private Storage bucket. Clients reach a file only through a 60-second signed
-- link that the site makes after checking they are on that deal. Nothing is public.
-- After running this file, add the worker address for this project (see HANDOFF.md):
--   insert into private.settings(key,value) values ('docs_worker_url','https://<ref>.supabase.co/functions/v1/deal-docs')
--   on conflict (key) do update set value = excluded.value;

create extension if not exists pg_net;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.settings (key text primary key, value text not null);

-- One row per file in a deal's folder
create table if not exists public.deal_documents (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  category text not null default 'Other'
    check (category in ('Contract','Disclosures','Inspection','Appraisal','Survey','Closing','Other')),
  label text not null check (char_length(label) between 1 and 140),
  file_name text not null check (char_length(file_name) between 1 and 200),
  content_type text,
  size_bytes bigint check (size_bytes between 0 and 26214400),
  storage_path text not null unique,          -- <deal id>/<document id>/<file name>
  visible_to_client boolean not null default true,
  status text not null default 'uploading'
    check (status in ('uploading','processing','ready','failed','deleting')),
  error text,
  uploaded_at timestamptz not null default now()
);
create index if not exists deal_documents_deal_id_idx on public.deal_documents(deal_id, category, uploaded_at desc);

-- Pieces of a file sent from the CRM page (which reaches the database only through SQL).
-- The deal-docs worker joins them into the Storage file, then deletes them.
create table if not exists public.deal_document_chunks (
  document_id uuid not null references public.deal_documents(id) on delete cascade,
  seq int not null check (seq >= 0),
  data text not null,                          -- base64
  primary key (document_id, seq)
);

alter table public.deal_documents enable row level security;
alter table public.deal_document_chunks enable row level security;
-- Chunks: no policies, so only the database owner and the worker's service key can touch them.

create policy agent_all on public.deal_documents for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));
create policy client_read on public.deal_documents for select to authenticated
  using (visible_to_client and status = 'ready' and exists (
    select 1 from public.deal_clients dc join public.profiles p on p.contact_id = dc.contact_id
    where dc.deal_id = deal_documents.deal_id and p.id = (select auth.uid())));

-- Private bucket, 25 MB per file, PDFs, pictures and Office files only
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('deal-documents', 'deal-documents', false, 26214400, array[
  'application/pdf','image/jpeg','image/png','image/heic','image/heif','image/webp',
  'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/plain'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy deal_docs_agent on storage.objects for all to authenticated
  using (bucket_id = 'deal-documents' and (select public.is_agent()))
  with check (bucket_id = 'deal-documents' and (select public.is_agent()));
create policy deal_docs_client_read on storage.objects for select to authenticated
  using (bucket_id = 'deal-documents' and exists (
    select 1 from public.deal_documents d
      join public.deal_clients dc on dc.deal_id = d.deal_id
      join public.profiles p on p.contact_id = dc.contact_id
    where d.storage_path = storage.objects.name and d.visible_to_client and d.status = 'ready'
      and p.id = (select auth.uid())));

-- Called by the CRM page after it has sent every piece: checks the count and size, then hands off.
create or replace function public.finish_document_upload(p_id uuid, p_chunks int, p_size bigint)
returns text language plpgsql security definer set search_path = public as $$
declare n int; total bigint;
begin
  select count(*), coalesce(sum(floor(length(data) * 3 / 4.0) - (case when right(data,2)='==' then 2 when right(data,1)='=' then 1 else 0 end)),0)
    into n, total from deal_document_chunks where document_id = p_id;
  if n <> p_chunks or total <> p_size then
    raise exception 'Upload incomplete: % of % pieces, % of % bytes', n, p_chunks, total, p_size;
  end if;
  update deal_documents set status = 'processing', error = null where id = p_id and status in ('uploading','failed');
  if not found then raise exception 'No upload waiting with that id'; end if;
  -- Clear out uploads that were started and abandoned more than a day ago
  delete from deal_documents where status = 'uploading' and uploaded_at < now() - interval '1 day';
  return 'processing';
end $$;
revoke execute on function public.finish_document_upload(uuid,int,bigint) from public, anon, authenticated;

-- Wake the worker when a file is ready to be put together or removed
create or replace function public.deal_documents_wake_worker() returns trigger
language plpgsql security definer set search_path = public as $$
declare url text;
begin
  select value into url from private.settings where key = 'docs_worker_url';
  if url is null then
    raise exception 'docs_worker_url is not set in private.settings';
  end if;
  perform net.http_post(url := url, body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 60000);
  return new;
end $$;
revoke execute on function public.deal_documents_wake_worker() from public, anon, authenticated;
create trigger deal_documents_wake after insert or update of status on public.deal_documents
  for each row when (new.status in ('processing','deleting')) execute function public.deal_documents_wake_worker();
