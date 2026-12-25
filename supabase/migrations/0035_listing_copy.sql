-- Listing description and listing approval (Dec 25 nightly catch-up): the prototype's "Listing
-- description" and "Review & submit" screens, for a sale that isn't on the MLS yet.
--   * One small record per deal, on the deal itself (deals.listing_copy), so it goes wherever the
--     deal goes. Clients on the deal can read it, like the rest of their deal; nobody else can.
--     The agent's unsent wording is never stored here. It stays in the agent's browser until it's sent.
--   * Clients write only through save_listing_copy(): keep a draft, send it, approve the
--     description, ask for a change, approve the listing. The agent writes through
--     send_listing_copy(): send a version with suggestions, ask for the listing approval.
--   * The order is fixed: agent sends a version, client approves it, agent asks for the listing
--     approval, client approves the listing at the price they were shown. A new version, a change or
--     a new price undoes what came after it, so an approval always matches what was on the screen.
--   * Each send or approval puts one line on the agent's Today list. Nothing is texted or emailed.
--   Keys: draft {text,at}, sent {text,at}, agent {text,at,tips}, approved {text,at,by,changed},
--         ask {at,price}, listing {text,at,by,price}
alter table public.deals add column if not exists listing_copy jsonb not null default '{}'::jsonb;

create or replace function public.save_listing_copy(
  p_deal uuid, p_action text, p_text text default null, p_seen text default null, p_price numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_contact uuid; d record; c jsonb; t text; v_place text; v_line text; v_changed boolean; k_now jsonb := to_jsonb(now());
begin
  select contact_id into v_contact from profiles where id = auth.uid();
  if v_contact is null then raise exception 'not allowed'; end if;
  select x.id, x.kind, x.status, x.stage, x.listing_key, x.address, x.price, x.listing_copy into d
    from deals x join deal_clients dc on dc.deal_id = x.id and dc.contact_id = v_contact
    where x.id = p_deal for update of x;
  if d.id is null or d.status <> 'active' or d.kind <> 'sell' or d.stage <> 1 or d.listing_key is not null then
    raise exception 'not allowed';
  end if;
  c := coalesce(d.listing_copy, '{}'::jsonb);
  t := btrim(coalesce(p_text, ''));
  if length(t) > 4000 then raise exception 'too long'; end if;
  -- They have to be looking at the newest version, or an old one could be approved by accident.
  if coalesce(c #>> '{agent,at}', '') <> coalesce(p_seen, '') then raise exception 'newer version'; end if;
  v_place := case when d.address ~ '\d' then ' for ' || split_part(d.address, ',', 1) else '' end;

  if p_action = 'save' and not (c ? 'approved') then
    c := c || jsonb_build_object('draft', jsonb_build_object('text', t, 'at', k_now));
  elsif p_action = 'send' and t <> '' and not (c ? 'agent') then
    c := (c - 'draft') || jsonb_build_object('sent', jsonb_build_object('text', t, 'at', k_now));
    v_line := 'Wrote a listing description' || v_place || '. It''s on the deal, under Deals.';
  elsif p_action = 'approve' and t <> '' and c ? 'agent' and not (c ? 'approved') then
    v_changed := t is distinct from btrim(c #>> '{agent,text}');
    c := (c - 'draft' - 'ask' - 'listing')
      || jsonb_build_object('approved', jsonb_build_object('text', t, 'at', k_now, 'by', v_contact, 'changed', v_changed));
    v_line := 'Approved the listing description' || v_place || case when v_changed then ', with their own changes' else '' end || '.';
  elsif p_action = 'change' and c ? 'approved' then
    c := (c - 'approved' - 'ask' - 'listing') || jsonb_build_object('draft', jsonb_build_object('text', c #>> '{approved,text}', 'at', k_now));
    v_line := 'Wants to change the listing description' || v_place || ' they approved.';
  elsif p_action = 'approve_listing' and c ? 'approved' and c ? 'ask' and d.price is not null and d.price = p_price then
    c := c || jsonb_build_object('listing', jsonb_build_object('text', c #>> '{approved,text}', 'at', k_now, 'by', v_contact, 'price', d.price));
    v_line := 'Approved the listing' || v_place || ' at $' || to_char(d.price, 'FM999,999,999') || '. It''s ready for you to put live.';
  else
    raise exception 'not now';
  end if;
  update deals set listing_copy = c where id = d.id;

  if v_line is not null and not exists (select 1 from home_questions where contact_id = v_contact and handled_at is null and body = v_line) then
    -- A full Today list never blocks sending or approving.
    begin
      insert into home_questions (contact_id, kind, body) values (v_contact, 'question', v_line);
    exception when others then null;
    end;
  end if;
  return c;
end $$;
revoke all on function public.save_listing_copy(uuid, text, text, text, numeric) from public, anon;
grant execute on function public.save_listing_copy(uuid, text, text, text, numeric) to authenticated;

create or replace function public.send_listing_copy(p_deal uuid, p_action text, p_text text default null, p_tips jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d record; c jsonb; t text; k_now jsonb := to_jsonb(now());
begin
  if not is_agent() then raise exception 'not allowed'; end if;
  select id, kind, status, stage, listing_key, price, listing_copy into d from deals where id = p_deal for update;
  if d.id is null or d.status <> 'active' or d.kind <> 'sell' or d.stage <> 1 or d.listing_key is not null then raise exception 'not allowed'; end if;
  c := coalesce(d.listing_copy, '{}'::jsonb);
  t := btrim(coalesce(p_text, ''));
  if p_action = 'version' and t <> '' and length(t) <= 4000 then
    if p_tips is null or jsonb_typeof(p_tips) <> 'array' or length(p_tips::text) > 6000 then raise exception 'bad suggestions'; end if;
    c := (c - 'draft' - 'approved' - 'ask' - 'listing') || jsonb_build_object('agent', jsonb_build_object('text', t, 'at', k_now, 'tips', p_tips));
  elsif p_action = 'ask' and c ? 'approved' and d.price is not null then
    c := (c - 'listing') || jsonb_build_object('ask', jsonb_build_object('at', k_now, 'price', d.price));
  elsif p_action = 'unask' then
    c := c - 'ask' - 'listing';
  else
    raise exception 'not now';
  end if;
  update deals set listing_copy = c where id = d.id;
  return c;
end $$;
revoke all on function public.send_listing_copy(uuid, text, text, jsonb) from public, anon;
grant execute on function public.send_listing_copy(uuid, text, text, jsonb) to authenticated;
