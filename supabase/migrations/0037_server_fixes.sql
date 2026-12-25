-- Small fixes on the server side (Dec 25). Safe to run again; nothing already saved is changed.

-- 1. A paper that waits because Zack has the buyer and the seller at one address: his answer on Today
--    (whose it is). The next inbox check files it there.
alter table public.vault_mail_items add column if not exists side text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'vault_mail_items_side_check') then
    alter table public.vault_mail_items add constraint vault_mail_items_side_check check (side in ('sell', 'buy', 'both'));
  end if;
end $$;

-- 2. Taking someone off a deal also cancels the "New on your page" text waiting to go to them about it.
--    In the database, so it holds from the console and from the CRM page alike.
create or replace function public.cancel_page_alerts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update messages set status = 'canceled'
   where contact_id = old.contact_id and deal_id = old.deal_id and purpose = 'page-alert' and status = 'scheduled';
  return old;
end $$;
revoke all on function public.cancel_page_alerts() from public, anon, authenticated;
create or replace trigger cancel_page_alerts after delete on public.deal_clients
  for each row execute function public.cancel_page_alerts();

-- 3. Going under contract puts only the listing's own sellers, or the buyer, on the new deal. It used to
--    add everyone whose household name matched, and two unrelated families can both be "Smith": anyone
--    added can open the whole deal, offers and papers included. The deal page offers the others by name
--    and Zack adds them with one tap.
create or replace function public.make_listing_deal(p_property uuid) returns uuid
language plpgsql set search_path = public as $$
declare p properties; v_deal uuid;
begin
  select * into p from properties where id = p_property;
  if not found then raise exception 'listing not found' using errcode = '22023'; end if;
  insert into deals (kind, property_id, address, price, stage, mls_number)
  values ('sell', p.id, concat_ws(', ', p.address, nullif(p.city, '')), p.list_price, 3, p.mls)
  returning id into v_deal;
  insert into deal_steps (deal_id, label, done, sort)
  select v_deal, s.label, s.done, s.n - 1 from unnest(
    array['Sign the listing agreement','Photos and listing go live','Review offers','Inspection','Appraisal','Final walk-through','Closing'],
    array[true, true, true, false, false, false, false]) with ordinality as s(label, done, n);
  insert into deal_clients (deal_id, contact_id)
  select v_deal, ps.contact_id from property_sellers ps where ps.property_id = p.id
  on conflict do nothing;
  return v_deal;
end $$;

create or replace function public.make_buyer_deal(p_home uuid) returns uuid
language plpgsql set search_path = public as $$
declare h buyer_homes; v_deal uuid;
begin
  select * into h from buyer_homes where id = p_home;
  if not found then raise exception 'home not found' using errcode = '22023'; end if;
  insert into deals (kind, address, price, stage, stage_names, source_buyer_home_id)
  values ('buy', h.address, h.price, 3,
          array['Pre-approval','Touring','Under contract','Inspection','Appraisal','Closing'], h.id)
  returning id into v_deal;
  insert into deal_steps (deal_id, label, done, sort)
  select v_deal, s.label, s.done, s.n - 1 from unnest(
    array['Get pre-approved','Tour homes','Offer accepted','Inspection','Appraisal','Final walk-through','Closing'],
    array[true, true, true, false, false, false, false]) with ordinality as s(label, done, n);
  insert into deal_clients (deal_id, contact_id) values (v_deal, h.contact_id) on conflict do nothing;
  update contacts set stage = 'Under contract' where id = h.contact_id and type = 'Buyer';
  return v_deal;
end $$;

-- 4. The page assistant's cost for a message is filled in by the site's server only. A signed-in client
--    could call this with a made-up cost and use up the month's limit for everyone.
-- (Only where the assistant is set up, 0033. That file now carries the same lock for a database that gets it later.)
do $do$ begin if to_regclass('public.assistant_usage') is not null then
create or replace function public.assistant_finish(p_id uuid, p_model text, p_input int, p_output int, p_cost numeric, p_tools text[] default '{}', p_flags text[] default '{}')
returns void language plpgsql security definer set search_path = public as $$
begin
  update assistant_usage set finished_at = now(), model = left(p_model, 60),
    input_tokens = least(greatest(coalesce(p_input, 0), 0), 2000000), output_tokens = least(greatest(coalesce(p_output, 0), 0), 200000),
    cost_usd = least(greatest(coalesce(p_cost, 0), 0), 0.75),
    tools = (select coalesce(array_agg(left(x, 40)), '{}') from unnest(p_tools[1:12]) x), flags = (select coalesce(array_agg(left(x, 40)), '{}') from unnest(p_flags[1:12]) x)
  where id = p_id and finished_at is null and at > now() - interval '10 minutes';
end $$;
revoke all on function public.assistant_finish(uuid, text, int, int, numeric, text[], text[]) from public, anon, authenticated;
grant execute on function public.assistant_finish(uuid, text, int, int, numeric, text[], text[]) to service_role;
end if; end $do$;
