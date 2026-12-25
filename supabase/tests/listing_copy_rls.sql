-- Proves the order of the listing description and approval, and that only people on the deal (and
-- the agent) can move it. Run on a test database only. Everything is rolled back.
-- Success: the statement finishes with no error. A failed check raises 'LISTING COPY CHECK FAILED: ...'.
begin;
do $$
declare
  seller_u uuid := gen_random_uuid(); other_u uuid := gen_random_uuid(); agent_u uuid := gen_random_uuid();
  seller_c uuid; other_c uuid; d uuid; c jsonb; seen text; n int; m0 int; m1 int;
begin
  insert into auth.users (id, aud, role, email) values
    (seller_u, 'authenticated', 'authenticated', 'lc-' || seller_u || '@test.invalid'), (other_u, 'authenticated', 'authenticated', 'lc-' || other_u || '@test.invalid'),
    (agent_u, 'authenticated', 'authenticated', 'lc-' || agent_u || '@test.invalid');
  insert into contacts (name, type, phone, sms_opted_in_at) values ('Listing copy seller', 'Seller', '2565550198', now()) returning id into seller_c;
  insert into contacts (name, type) values ('Listing copy other', 'Seller') returning id into other_c;
  insert into profiles (id, role, contact_id) values (seller_u, 'client', seller_c), (other_u, 'client', other_c), (agent_u, 'agent', null);
  insert into deals (kind, address, stage, price) values ('sell', '9 Copy Test Ln, Nowhere', 1, 300000) returning id into d;
  insert into deal_clients values (d, seller_c);
  select count(*) into m0 from messages;

  -- Someone else's client: can't read it, can't move it, and can't use the agent's side.
  perform set_config('request.jwt.claims', json_build_object('sub', other_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from deals where id = d; if n <> 0 then raise exception 'LISTING COPY CHECK FAILED: another client reads the deal'; end if;
  begin perform save_listing_copy(d, 'send', 'x'); raise exception 'LISTING COPY CHECK FAILED: another client wrote'; exception when raise_exception then if sqlerrm like 'LISTING%' then raise; end if; end;
  begin perform send_listing_copy(d, 'version', 'x'); raise exception 'LISTING COPY CHECK FAILED: a client sent as the agent'; exception when raise_exception then if sqlerrm like 'LISTING%' then raise; end if; end;
  reset role;

  -- The seller: can't write the record directly, and can't approve before there's something to approve.
  perform set_config('request.jwt.claims', json_build_object('sub', seller_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update deals set listing_copy = '{"approved":{}}' where id = d;
  get diagnostics n = row_count; if n <> 0 then raise exception 'LISTING COPY CHECK FAILED: seller wrote the deal directly'; end if;
  begin perform save_listing_copy(d, 'approve', 'x'); raise exception 'LISTING COPY CHECK FAILED: approved with no version'; exception when raise_exception then if sqlerrm like 'LISTING%' then raise; end if; end;
  begin perform save_listing_copy(d, 'approve_listing', null, null, 300000); raise exception 'LISTING COPY CHECK FAILED: listing approved too early'; exception when raise_exception then if sqlerrm like 'LISTING%' then raise; end if; end;
  c := save_listing_copy(d, 'save', 'my dra'); c := save_listing_copy(d, 'send', 'my draft');
  if c #>> '{sent,text}' <> 'my draft' or c ? 'draft' then raise exception 'LISTING COPY CHECK FAILED: send: %', c; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', agent_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform send_listing_copy(d, 'ask'); raise exception 'LISTING COPY CHECK FAILED: asked before the description was approved'; exception when raise_exception then if sqlerrm like 'LISTING%' then raise; end if; end;
  c := send_listing_copy(d, 'version', 'agent version', '[{"note":"a","words":"b"}]'); seen := c #>> '{agent,at}';
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', seller_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform save_listing_copy(d, 'approve', 'my draft', null); raise exception 'LISTING COPY CHECK FAILED: approved from an old page'; exception when raise_exception then if sqlerrm like 'LISTING%' then raise; end if; end;
  c := save_listing_copy(d, 'approve', 'agent version plus', seen);
  if (c #>> '{approved,changed}')::boolean is not true then raise exception 'LISTING COPY CHECK FAILED: change not noted'; end if;
  begin perform save_listing_copy(d, 'approve_listing', null, seen, 300000); raise exception 'LISTING COPY CHECK FAILED: listing approved before the agent asked'; exception when raise_exception then if sqlerrm like 'LISTING%' then raise; end if; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', agent_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform send_listing_copy(d, 'ask');
  update deals set price = 295000 where id = d;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', seller_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform save_listing_copy(d, 'approve_listing', null, seen, 300000); raise exception 'LISTING COPY CHECK FAILED: approved an old price'; exception when raise_exception then if sqlerrm like 'LISTING%' then raise; end if; end;
  c := save_listing_copy(d, 'approve_listing', null, seen, 295000);
  if (c #>> '{listing,price}')::numeric <> 295000 or c #>> '{listing,text}' <> 'agent version plus' then raise exception 'LISTING COPY CHECK FAILED: listing: %', c; end if;
  c := save_listing_copy(d, 'change', null, seen);
  if c ? 'approved' or c ? 'ask' or c ? 'listing' or c #>> '{draft,text}' <> 'agent version plus' then raise exception 'LISTING COPY CHECK FAILED: change left an approval: %', c; end if;
  reset role;

  -- Once it's listed, nothing moves. Today got a line for each act, and no text was queued.
  update deals set stage = 2 where id = d;
  set local role authenticated;
  begin perform save_listing_copy(d, 'approve', 'x', seen); raise exception 'LISTING COPY CHECK FAILED: changed after listing'; exception when raise_exception then if sqlerrm like 'LISTING%' then raise; end if; end;
  reset role;
  select count(*) into n from home_questions where contact_id = seller_c; if n <> 4 then raise exception 'LISTING COPY CHECK FAILED: % lines on Today', n; end if;
  select count(*) into m1 from messages; if m1 <> m0 then raise exception 'LISTING COPY CHECK FAILED: a text was queued'; end if;
  if has_function_privilege('anon', 'public.save_listing_copy(uuid,text,text,text,numeric)', 'execute') or has_function_privilege('anon', 'public.send_listing_copy(uuid,text,text,jsonb)', 'execute') then raise exception 'LISTING COPY CHECK FAILED: signed-out access'; end if;
end $$;
rollback;
