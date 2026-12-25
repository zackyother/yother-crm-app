-- "Snap a home" (Zack, Dec 24): a client in front of a listed home takes a picture, sees the listing and
-- can ask to start an offer.
-- 1. "Start an offer" requests land on the agent's Today list with the other questions.
-- 2. A picture is stored only when the client taps "Keep my picture": private, one per home, theirs to
--    delete, seen by them and the agent. No location is stored anywhere.
-- 3. Client activity knows the two new things a client can do.

-- 1. Offer requests -----------------------------------------------------------------------------
alter table public.home_questions drop constraint if exists home_questions_kind_check;
alter table public.home_questions add constraint home_questions_kind_check check (kind in ('question', 'tour', 'offer'));

-- 2. Kept pictures ------------------------------------------------------------------------------
create table if not exists public.home_pictures (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts(id) on delete cascade,
  listing_key text not null,                  -- no link to listings on purpose: when a home sells or leaves the feed, its picture stays findable and deletable
  address text,                               -- filled from the listing below
  storage_path text not null unique,          -- <contact id>/<random>.jpg
  created_at timestamptz not null default now(),
  unique (contact_id, listing_key),
  check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' and split_part(storage_path, '/', 1) = contact_id::text)
);
create index if not exists home_pictures_listing_idx on public.home_pictures (listing_key);
alter table public.home_pictures enable row level security;
drop policy if exists agent_all on public.home_pictures;
create policy agent_all on public.home_pictures for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));
-- A client can see, add and delete their own; nobody but the agent can change one.
drop policy if exists client_read on public.home_pictures;
create policy client_read on public.home_pictures for select to authenticated
  using (contact_id = (select contact_id from public.profiles where id = (select auth.uid())));
drop policy if exists client_delete on public.home_pictures;
create policy client_delete on public.home_pictures for delete to authenticated
  using (contact_id = (select contact_id from public.profiles where id = (select auth.uid())));
drop policy if exists client_add on public.home_pictures;
create policy client_add on public.home_pictures for insert to authenticated
  with check (contact_id = (select contact_id from public.profiles where id = (select auth.uid()))
    and exists (select 1 from public.listings l where l.listing_key = home_pictures.listing_key));
revoke all on public.home_pictures from anon;

-- The address comes from the listing, never from what the browser sent.
create or replace function public.home_picture_address() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select concat_ws(', ', l.unparsed_address, l.city) into new.address from public.listings l where l.listing_key = new.listing_key;
  return new;
end $$;
revoke execute on function public.home_picture_address() from public, anon, authenticated;
drop trigger if exists home_picture_address on public.home_pictures;
create trigger home_picture_address before insert on public.home_pictures for each row execute function public.home_picture_address();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('home-pictures', 'home-pictures', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists home_pictures_agent on storage.objects;
create policy home_pictures_agent on storage.objects for all to authenticated
  using (bucket_id = 'home-pictures' and (select public.is_agent()))
  with check (bucket_id = 'home-pictures' and (select public.is_agent()));
drop policy if exists home_pictures_read on storage.objects;
create policy home_pictures_read on storage.objects for select to authenticated
  using (bucket_id = 'home-pictures' and (storage.foldername(name))[1] = (select contact_id::text from public.profiles where id = (select auth.uid())));
drop policy if exists home_pictures_delete on storage.objects;
create policy home_pictures_delete on storage.objects for delete to authenticated
  using (bucket_id = 'home-pictures' and (storage.foldername(name))[1] = (select contact_id::text from public.profiles where id = (select auth.uid())));

-- At most 100 pictures per client, counted from the files themselves so it can't be stepped around.
create or replace function public.home_picture_room() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 100 from storage.objects o
   where o.bucket_id = 'home-pictures'
     and (storage.foldername(o.name))[1] = (select p.contact_id::text from public.profiles p where p.id = (select auth.uid()));
$$;
revoke execute on function public.home_picture_room() from public, anon;
grant execute on function public.home_picture_room() to authenticated;
drop policy if exists home_pictures_add on storage.objects;
create policy home_pictures_add on storage.objects for insert to authenticated
  with check (bucket_id = 'home-pictures' and (storage.foldername(name))[1] = (select contact_id::text from public.profiles where id = (select auth.uid()))
    and (select public.home_picture_room()));

-- 3. Client activity ----------------------------------------------------------------------------
alter table public.client_activity drop constraint if exists client_activity_action_check,
  add constraint client_activity_action_check check (action in ('home','offers','showings','docs','market','vendors','homes','snap','listing','answers','answer','form','document','text_zack','call_zack'));
-- Two small edits to functions from 0031/0032. Stops with an error if either one reads differently.
do $$
declare f text; g text;
begin
  f := pg_get_functiondef('public.log_client_activity(text,text,uuid)'::regprocedure);
  if position('''snap''' in f) = 0 then
    g := replace(f, '''homes'',''listing''', '''homes'',''snap'',''listing''');
    if g = f then raise exception 'log_client_activity has changed: add ''snap'' by hand'; end if;
    execute g;
  end if;
  f := pg_get_functiondef('public.client_activity_report()'::regprocedure);
  if position('''offer''' in f) = 0 then
    g := replace(f, 'when kind = ''tour'' then ''tour''', 'when kind = ''tour'' then ''tour'' when kind = ''offer'' then ''offer''');
    if g = f then raise exception 'client_activity_report has changed: add ''offer'' by hand'; end if;
    execute g;
  end if;
end $$;
