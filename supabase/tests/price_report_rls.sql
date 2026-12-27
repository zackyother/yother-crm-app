-- Proves who can send, pick and read a price report, and that a pick only counts for the report on
-- the screen. Run on a test database only. Everything is rolled back.
-- Success: the statement finishes with no error. A failed check raises 'PRICE REPORT CHECK FAILED: ...'.
begin;
do $$
declare
  seller_u uuid := gen_random_uuid(); other_u uuid := gen_random_uuid(); agent_u uuid := gen_random_uuid();
  seller_c uuid; other_c uuid; d uuid; c jsonb; seen text; n int; m0 int; m1 int; bad jsonb;
  good jsonb := '{"low":389000,"high":409000,"note":"","sold":[],"options":[{"price":389000,"costs":27000},{"price":399000,"costs":null}]}';
begin
  insert into auth.users (id, aud, role, email) values
    (seller_u, 'authenticated', 'authenticated', 'pr-' || seller_u || '@test.invalid'), (other_u, 'authenticated', 'authenticated', 'pr-' || other_u || '@test.invalid'),
    (agent_u, 'authenticated', 'authenticated', 'pr-' || agent_u || '@test.invalid');
  insert into contacts (name, type, phone, sms_opted_in_at) values ('Price report seller', 'Seller', '2565550197', now()) returning id into seller_c;
  insert into contacts (name, type) values ('Price report other', 'Seller') returning id into other_c;
  insert into profiles (id, role, contact_id) values (seller_u, 'client', seller_c), (other_u, 'client', other_c), (agent_u, 'agent', null);
  insert into deals (kind, address, stage, price) values ('sell', '9 Price Test Ln, Nowhere', 1, 300000) returning id into d;
  insert into deal_clients values (d, seller_c);
  select count(*) into m0 from messages;

  -- The seller can't pick before there's a report, write the record directly, or act as the agent.
  perform set_config('request.jwt.claims', json_build_object('sub', seller_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform save_price_report(d, 'pick', null, 389000); raise exception 'PRICE REPORT CHECK FAILED: picked with no report'; exception when raise_exception then if sqlerrm like 'PRICE%' then raise; end if; end;
  begin perform send_price_report(d, 'report', good); raise exception 'PRICE REPORT CHECK FAILED: a client sent a report'; exception when raise_exception then if sqlerrm like 'PRICE%' then raise; end if; end;
  update deals set price_report = '{"pick":{}}' where id = d;
  get diagnostics n = row_count; if n <> 0 then raise exception 'PRICE REPORT CHECK FAILED: seller wrote the deal directly'; end if;
  reset role;

  -- The agent: half a report is turned away, a whole one goes through.
  perform set_config('request.jwt.claims', json_build_object('sub', agent_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  foreach bad in array array[null, '[]'::jsonb, '{}'::jsonb, good - 'low', good - 'options', good || '{"high":1}', good || '{"options":[]}', good || '{"options":[{"price":"389000"}]}', good || '{"options":[{}]}', good || '{"low":"389000"}'] loop
    begin perform send_price_report(d, 'report', bad); raise exception 'PRICE REPORT CHECK FAILED: took %', bad; exception when raise_exception then if sqlerrm like 'PRICE%' then raise; end if; end;
  end loop;
  begin perform send_price_report(d, 'use'); raise exception 'PRICE REPORT CHECK FAILED: used a price nobody picked'; exception when raise_exception then if sqlerrm like 'PRICE%' then raise; end if; end;
  c := send_price_report(d, 'report', good); seen := c #>> '{report,at}';
  reset role;

  -- Someone else's client can't see it or touch it.
  perform set_config('request.jwt.claims', json_build_object('sub', other_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from deals where id = d; if n <> 0 then raise exception 'PRICE REPORT CHECK FAILED: another client reads the deal'; end if;
  begin perform save_price_report(d, 'pick', seen, 389000); raise exception 'PRICE REPORT CHECK FAILED: another client picked'; exception when raise_exception then if sqlerrm like 'PRICE%' then raise; end if; end;
  reset role;

  -- The seller picks only a price that's offered, from the newest report. The deal's price stays put.
  perform set_config('request.jwt.claims', json_build_object('sub', seller_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform save_price_report(d, 'pick', 'an older report', 389000); raise exception 'PRICE REPORT CHECK FAILED: picked from an old page'; exception when raise_exception then if sqlerrm like 'PRICE%' then raise; end if; end;
  begin perform save_price_report(d, 'pick', seen, 500000); raise exception 'PRICE REPORT CHECK FAILED: picked a price not offered'; exception when raise_exception then if sqlerrm like 'PRICE%' then raise; end if; end;
  c := save_price_report(d, 'pick', seen, 399000); c := save_price_report(d, 'pick', seen, 399000); c := save_price_report(d, 'more', seen); c := save_price_report(d, 'more', seen);
  if (c #>> '{pick,price}')::numeric <> 399000 or not c ? 'ask' then raise exception 'PRICE REPORT CHECK FAILED: pick: %', c; end if;
  reset role;
  select price into n from deals where id = d; if n <> 300000 then raise exception 'PRICE REPORT CHECK FAILED: a pick changed the price'; end if;

  -- The agent sets it, then a new report clears the pick and the ask.
  perform set_config('request.jwt.claims', json_build_object('sub', agent_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  c := send_price_report(d, 'use');
  select price into n from deals where id = d; if n <> 399000 or (c #>> '{pick,set}')::boolean is not true then raise exception 'PRICE REPORT CHECK FAILED: the price was not set'; end if;
  c := send_price_report(d, 'report', good); if c ? 'pick' or c ? 'ask' then raise exception 'PRICE REPORT CHECK FAILED: a new report kept the old pick'; end if;
  c := send_price_report(d, 'clear'); if c <> '{}'::jsonb then raise exception 'PRICE REPORT CHECK FAILED: not taken back'; end if;
  c := send_price_report(d, 'report', good); seen := c #>> '{report,at}';
  reset role;

  -- Once it's listed, nothing moves. Today got one line per act, and no text was queued.
  update deals set stage = 2 where id = d;
  perform set_config('request.jwt.claims', json_build_object('sub', seller_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform save_price_report(d, 'pick', seen, 389000); raise exception 'PRICE REPORT CHECK FAILED: changed after listing'; exception when raise_exception then if sqlerrm like 'PRICE%' then raise; end if; end;
  reset role;
  select count(*) into n from home_questions where contact_id = seller_c; if n <> 2 then raise exception 'PRICE REPORT CHECK FAILED: % lines on Today', n; end if;
  select count(*) into m1 from messages; if m1 <> m0 then raise exception 'PRICE REPORT CHECK FAILED: a text was queued'; end if;
  if has_function_privilege('anon', 'public.save_price_report(uuid,text,text,numeric)', 'execute') or has_function_privilege('anon', 'public.send_price_report(uuid,text,jsonb)', 'execute') then raise exception 'PRICE REPORT CHECK FAILED: signed-out access'; end if;
end $$;
rollback;
