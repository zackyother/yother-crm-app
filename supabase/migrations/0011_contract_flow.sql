-- 0011: Listings and buyers move into Deals when they go under contract.
-- - A listing set to Pending ("Under contract") gets a selling deal with its sellers on it.
-- - A buyer home set to Under contract gets a buying deal with that buyer and their household.
-- - Closing a deal marks the listing Sold / the home Bought and makes the clients Past clients.
--   Cancelling puts the listing back to Active and the buyer back to searching.
-- The listing or buyer stays where it was; the deal links back to it. Nothing is sent to anyone.
-- Works the same from the web console and from the CRM page, because the database does it.

alter table public.buyer_homes drop constraint if exists buyer_homes_status_check;
alter table public.buyer_homes add constraint buyer_homes_status_check
  check (status in ('Sent','Liked','Toured','Offer','Under contract','Bought','Passed'));

alter table public.deals add column if not exists source_buyer_home_id uuid references public.buyer_homes(id) on delete set null;
create index if not exists deals_property_idx on public.deals (property_id);
create index if not exists deals_buyer_home_idx on public.deals (source_buyer_home_id);

-- Everyone in the same household as a contact (same household name, case and spaces ignored).
create or replace function public.household_mates(p_contact uuid) returns setof uuid
language sql stable set search_path = public as $$
  select c2.id from contacts c1
    join contacts c2 on lower(btrim(c2.household)) = lower(btrim(c1.household)) and c2.id <> c1.id
   where c1.id = p_contact and nullif(btrim(c1.household), '') is not null
$$;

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
  union
  select v_deal, m from property_sellers ps cross join lateral household_mates(ps.contact_id) m where ps.property_id = p.id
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
  insert into deal_clients (deal_id, contact_id)
  select v_deal, h.contact_id
  union
  select v_deal, m from household_mates(h.contact_id) m
  on conflict do nothing;
  update contacts set stage = 'Under contract'
   where id in (select contact_id from deal_clients where deal_id = v_deal) and type = 'Buyer';
  return v_deal;
end $$;

-- Start (or find) the deal for a listing or a buyer home. With p_force it starts a second deal
-- even though one is already open; without it, it returns the open one ("existing": true).
create or replace function public.start_deal_from_listing(p_property uuid, p_force boolean default false) returns jsonb
language plpgsql set search_path = public as $$
declare v uuid;
begin
  select id into v from deals where property_id = p_property and status = 'active' order by created_at desc limit 1;
  if v is not null and not p_force then
    update properties set status = 'Pending' where id = p_property and status is distinct from 'Pending';
    return jsonb_build_object('deal_id', v, 'existing', true);
  end if;
  v := make_listing_deal(p_property);
  update properties set status = 'Pending' where id = p_property and status is distinct from 'Pending';
  return jsonb_build_object('deal_id', v, 'existing', false);
end $$;

create or replace function public.start_deal_from_buyer_home(p_home uuid, p_force boolean default false) returns jsonb
language plpgsql set search_path = public as $$
declare v uuid;
begin
  select id into v from deals where source_buyer_home_id = p_home and status = 'active' order by created_at desc limit 1;
  if v is not null and not p_force then
    update buyer_homes set status = 'Under contract' where id = p_home and status is distinct from 'Under contract';
    return jsonb_build_object('deal_id', v, 'existing', true);
  end if;
  v := make_buyer_deal(p_home);
  update buyer_homes set status = 'Under contract' where id = p_home and status is distinct from 'Under contract';
  return jsonb_build_object('deal_id', v, 'existing', false);
end $$;
revoke execute on function public.make_listing_deal(uuid), public.make_buyer_deal(uuid),
  public.start_deal_from_listing(uuid, boolean), public.start_deal_from_buyer_home(uuid, boolean),
  public.household_mates(uuid) from public, anon;
grant execute on function public.make_listing_deal(uuid), public.make_buyer_deal(uuid),
  public.start_deal_from_listing(uuid, boolean), public.start_deal_from_buyer_home(uuid, boolean),
  public.household_mates(uuid) to authenticated;

-- Setting the status alone (from any screen) makes the deal if none is open. Never a duplicate.
create or replace function public.listing_status_deal() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'Pending' and old.status is distinct from 'Pending'
     and not exists (select 1 from deals where property_id = new.id and status = 'active') then
    perform make_listing_deal(new.id);
  end if;
  return new;
end $$;
create trigger listing_under_contract after update of status on public.properties
  for each row execute function public.listing_status_deal();

-- The CRM page saves a changed home as a new row, so first look for this buyer's open deal on the
-- same address and point it at the new row instead of starting a second deal.
create or replace function public.buyer_home_status_deal() returns trigger
language plpgsql set search_path = public as $$
declare v uuid;
begin
  if new.status = 'Under contract' and (tg_op = 'INSERT' or old.status is distinct from 'Under contract')
     and not exists (select 1 from deals where source_buyer_home_id = new.id and status = 'active') then
    select d.id into v from deals d
     where d.kind = 'buy' and d.status = 'active'
       and lower(btrim(coalesce(d.address, ''))) = lower(btrim(coalesce(new.address, '')))
       and exists (select 1 from deal_clients dc where dc.deal_id = d.id and dc.contact_id = new.contact_id)
       and (d.source_buyer_home_id is null or not exists (select 1 from buyer_homes b where b.id = d.source_buyer_home_id and b.id <> new.id and b.status = 'Under contract'))
     order by d.created_at desc limit 1;
    if v is not null then
      update deals set source_buyer_home_id = new.id where id = v;
    else
      perform make_buyer_deal(new.id);
    end if;
  end if;
  return new;
end $$;
create trigger buyer_home_under_contract after insert or update of status on public.buyer_homes
  for each row execute function public.buyer_home_status_deal();

-- Closing, cancelling or reopening a deal updates the listing, the buyer home and the clients.
create or replace function public.deal_status_follow() returns trigger
language plpgsql set search_path = public as $$
declare v_today date := (now() at time zone 'America/Chicago')::date;
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status = 'closed' then
    update properties set status = 'Sold' where id = new.property_id;
    update buyer_homes set status = 'Bought' where id = new.source_buyer_home_id;
    update contacts c set
      type  = case when c.type is null or c.type in ('Buyer','Seller','Lead') then 'Past client' else c.type end,
      tags  = case when (c.type is null or c.type in ('Buyer','Seller','Lead')) or 'Past client' = any(c.tags) then c.tags
                   else array_append(c.tags, 'Past client') end,
      stage = case when c.stage = 'Under contract' then null else c.stage end,
      home_anniv = case when new.kind = 'buy' then coalesce(c.home_anniv, new.closing_on, v_today) else c.home_anniv end
     where c.id in (select contact_id from deal_clients where deal_id = new.id);
  elsif new.status = 'cancelled' then
    update properties set status = 'Active' where id = new.property_id and status = 'Pending';
    update buyer_homes set status = 'Passed',
           note = concat_ws(' ', nullif(note, ''), 'Contract cancelled ' || to_char(v_today, 'Mon DD') || '.')
     where id = new.source_buyer_home_id and status = 'Under contract';
    update contacts set stage = 'Searching'
     where id in (select contact_id from deal_clients where deal_id = new.id) and type = 'Buyer' and stage = 'Under contract';
  elsif new.status = 'active' then
    update properties set status = 'Pending' where id = new.property_id and status is distinct from 'Pending';
    update buyer_homes set status = 'Under contract' where id = new.source_buyer_home_id and status is distinct from 'Under contract';
  end if;
  return new;
end $$;
create trigger deal_status_follow after update of status on public.deals
  for each row execute function public.deal_status_follow();
