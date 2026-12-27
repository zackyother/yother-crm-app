-- Price report (Dec 27 nightly catch-up): the prototype's "Your price report" screen, for a sale that
-- isn't on the MLS yet. Same shape as the listing description (0035).
--   * One small record per deal, on the deal itself (deals.price_report). Clients on the deal can read
--     it, like the rest of their deal; nobody else can. The agent's unsent numbers are never stored
--     here. They stay in the agent's browser until the report is sent.
--   * Clients write only through save_price_report(): pick one of the prices offered, or ask for an
--     updated report. The agent writes through send_price_report(): send a report, take it back, or
--     set the picked price on the deal.
--   * A pick never changes the deal's price by itself. The agent sets it. A new report clears the pick.
--   * Each pick or ask puts one line on the agent's Today list. Nothing is texted or emailed.
--   Keys: report {at,low,high,note,sold[],options[{price,costs}]}, pick {price,at,by,set}, ask {at}
alter table public.deals add column if not exists price_report jsonb not null default '{}'::jsonb;

create or replace function public.save_price_report(p_deal uuid, p_action text, p_seen text default null, p_price numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_contact uuid; d record; c jsonb; v_place text; v_line text; k_now jsonb := to_jsonb(now());
begin
  select contact_id into v_contact from profiles where id = auth.uid();
  if v_contact is null then raise exception 'not allowed'; end if;
  select x.id, x.kind, x.status, x.stage, x.listing_key, x.address, x.price_report into d
    from deals x join deal_clients dc on dc.deal_id = x.id and dc.contact_id = v_contact
    where x.id = p_deal for update of x;
  if d.id is null or d.status <> 'active' or d.kind <> 'sell' or d.stage <> 1 or d.listing_key is not null then
    raise exception 'not allowed';
  end if;
  c := coalesce(d.price_report, '{}'::jsonb);
  if not (c ? 'report') then raise exception 'not now'; end if;
  -- They have to be looking at the newest report, or a price from an old one could be picked by accident.
  if c #>> '{report,at}' is distinct from p_seen then raise exception 'newer version'; end if;
  v_place := case when d.address ~ '\d' then ' for ' || split_part(d.address, ',', 1) else '' end;

  if p_action = 'pick' then
    if p_price is null or not exists (select 1 from jsonb_array_elements(c #> '{report,options}') o where (o ->> 'price')::numeric = p_price) then
      raise exception 'not one of the prices';
    end if;
    -- A second tap on the same price changes nothing.
    if (c #>> '{pick,price}')::numeric = p_price then return c; end if;
    c := c || jsonb_build_object('pick', jsonb_build_object('price', p_price, 'at', k_now, 'by', v_contact, 'set', false));
    v_line := 'Picked $' || to_char(p_price, 'FM999,999,999') || ' as the list price' || v_place || '. Set it on the deal, under Deals.';
  elsif p_action = 'more' then
    if c ? 'ask' then return c; end if;
    c := c || jsonb_build_object('ask', jsonb_build_object('at', k_now));
    v_line := 'Asked for an updated price report' || v_place || '.';
  else
    raise exception 'not now';
  end if;
  update deals set price_report = c where id = d.id;

  if not exists (select 1 from home_questions where contact_id = v_contact and handled_at is null and body = v_line) then
    -- A full Today list never blocks picking a price.
    begin
      insert into home_questions (contact_id, kind, body) values (v_contact, 'question', v_line);
    exception when others then null;
    end;
  end if;
  return c;
end $$;
revoke all on function public.save_price_report(uuid, text, text, numeric) from public, anon;
grant execute on function public.save_price_report(uuid, text, text, numeric) to authenticated;

create or replace function public.send_price_report(p_deal uuid, p_action text, p_report jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d record; c jsonb; o jsonb;
begin
  if not is_agent() then raise exception 'not allowed'; end if;
  select id, kind, status, stage, listing_key, price_report into d from deals where id = p_deal for update;
  if d.id is null or d.status <> 'active' or d.kind <> 'sell' or d.stage <> 1 or d.listing_key is not null then raise exception 'not allowed'; end if;
  c := coalesce(d.price_report, '{}'::jsonb);
  if p_action = 'report' then
    if p_report is null or jsonb_typeof(p_report) <> 'object' or length(p_report::text) > 8000
       or jsonb_typeof(p_report -> 'low') is distinct from 'number' or jsonb_typeof(p_report -> 'high') is distinct from 'number'
       or jsonb_typeof(p_report -> 'sold') is distinct from 'array' or jsonb_typeof(p_report -> 'options') is distinct from 'array'
    then raise exception 'bad report'; end if;
    if (p_report ->> 'low')::numeric <= 0 or (p_report ->> 'high')::numeric < (p_report ->> 'low')::numeric
       or jsonb_array_length(p_report -> 'options') not between 1 and 3 then raise exception 'bad report'; end if;
    for o in select * from jsonb_array_elements(p_report -> 'options') loop
      if jsonb_typeof(o -> 'price') is distinct from 'number' then raise exception 'bad report'; end if;
      if (o ->> 'price')::numeric <= 0 then raise exception 'bad report'; end if;
    end loop;
    c := jsonb_build_object('report', p_report || jsonb_build_object('at', to_jsonb(now())));
  elsif p_action = 'clear' then
    c := '{}'::jsonb;
  elsif p_action = 'use' and c ? 'pick' then
    c := jsonb_set(c, '{pick,set}', 'true'::jsonb);
    update deals set price = (c #>> '{pick,price}')::numeric where id = d.id;
  else
    raise exception 'not now';
  end if;
  update deals set price_report = c where id = d.id;
  return c;
end $$;
revoke all on function public.send_price_report(uuid, text, jsonb) from public, anon;
grant execute on function public.send_price_report(uuid, text, jsonb) to authenticated;
