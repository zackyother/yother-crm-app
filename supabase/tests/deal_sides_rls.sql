-- Proves the two sides of one home stay apart: a buyer signed in to the client hub can't read
-- anything of the seller's deal, and the seller can't read the buyer's, even when Zack has linked
-- the two deals. Also checks clients can't read the link, invites or Let's connect requests.
-- Run on a test database only. Everything is rolled back at the end; it changes nothing.
-- Success: the statement finishes with no error. Any failed check raises 'RLS CHECK FAILED: ...'.
begin;
do $$
declare
  seller_u uuid := gen_random_uuid(); buyer_u uuid := gen_random_uuid();
  seller_c uuid; buyer_c uuid; s_deal uuid; b_deal uuid;
  n int;
begin
  insert into auth.users (id, aud, role, email) values
    (seller_u, 'authenticated', 'authenticated', 'rls-seller-' || seller_u || '@test.invalid'),
    (buyer_u,  'authenticated', 'authenticated', 'rls-buyer-'  || buyer_u  || '@test.invalid');
  insert into contacts (name, type) values ('RLS test seller', 'Seller') returning id into seller_c;
  insert into contacts (name, type) values ('RLS test buyer', 'Buyer') returning id into buyer_c;
  insert into profiles (id, role, contact_id) values (seller_u, 'client', seller_c), (buyer_u, 'client', buyer_c);
  insert into deals (kind, address, latest_update) values ('sell', '1 Test Ln', 'Seller-only update') returning id into s_deal;
  insert into deals (kind, address, latest_update) values ('buy', '1 Test Ln', 'Buyer-only update') returning id into b_deal;
  insert into deal_clients values (s_deal, seller_c), (b_deal, buyer_c);
  insert into deal_links (sell_deal_id, buy_deal_id) values (s_deal, b_deal);
  insert into deal_steps (deal_id, label) values (s_deal, 'Seller step'), (b_deal, 'Buyer step');
  insert into offers (deal_id, price, net_to_seller) values (s_deal, 400000, 370000);
  insert into deal_documents (deal_id, label, file_name, storage_path, visible_to_client, status)
    values (s_deal, 'Seller disclosure', 'a.pdf', s_deal || '/x/a.pdf', true, 'ready'),
           (b_deal, 'Buyer pre-approval', 'b.pdf', b_deal || '/y/b.pdf', true, 'ready');
  insert into deal_homes (deal_id, address) values (b_deal, '2 Other Rd');
  insert into client_invites (deal_id, contact_id, channel, status) values (s_deal, seller_c, 'text', 'test');

  -- As the buyer
  perform set_config('request.jwt.claims', json_build_object('sub', buyer_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from deals where id = s_deal;            if n <> 0 then raise exception 'RLS CHECK FAILED: buyer sees seller deal'; end if;
  select count(*) into n from deals where id = b_deal;            if n <> 1 then raise exception 'RLS CHECK FAILED: buyer cannot see own deal'; end if;
  select count(*) into n from deal_steps where deal_id = s_deal;  if n <> 0 then raise exception 'RLS CHECK FAILED: buyer sees seller steps'; end if;
  select count(*) into n from offers where deal_id = s_deal;      if n <> 0 then raise exception 'RLS CHECK FAILED: buyer sees seller offers'; end if;
  select count(*) into n from deal_documents where deal_id = s_deal; if n <> 0 then raise exception 'RLS CHECK FAILED: buyer sees seller documents'; end if;
  select count(*) into n from deal_documents where deal_id = b_deal; if n <> 1 then raise exception 'RLS CHECK FAILED: buyer cannot see own document'; end if;
  select count(*) into n from deal_clients where deal_id = s_deal; if n <> 0 then raise exception 'RLS CHECK FAILED: buyer sees who the sellers are'; end if;
  select count(*) into n from deal_links;                          if n <> 0 then raise exception 'RLS CHECK FAILED: buyer sees the deal link'; end if;
  select count(*) into n from client_invites;                      if n <> 0 then raise exception 'RLS CHECK FAILED: buyer sees invites'; end if;
  select count(*) into n from connect_requests;                    if n <> 0 then raise exception 'RLS CHECK FAILED: buyer sees connect requests'; end if;
  select count(*) into n from contacts where id = seller_c;        if n <> 0 then raise exception 'RLS CHECK FAILED: buyer sees seller contact'; end if;
  reset role;

  -- As the seller
  perform set_config('request.jwt.claims', json_build_object('sub', seller_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from deals where id = b_deal;            if n <> 0 then raise exception 'RLS CHECK FAILED: seller sees buyer deal'; end if;
  select count(*) into n from deals where id = s_deal;            if n <> 1 then raise exception 'RLS CHECK FAILED: seller cannot see own deal'; end if;
  select count(*) into n from deal_steps where deal_id = b_deal;  if n <> 0 then raise exception 'RLS CHECK FAILED: seller sees buyer steps'; end if;
  select count(*) into n from deal_documents where deal_id = b_deal; if n <> 0 then raise exception 'RLS CHECK FAILED: seller sees buyer documents'; end if;
  select count(*) into n from deal_homes where deal_id = b_deal;  if n <> 0 then raise exception 'RLS CHECK FAILED: seller sees buyer tour list'; end if;
  select count(*) into n from offers where deal_id = s_deal;      if n <> 1 then raise exception 'RLS CHECK FAILED: seller cannot see own offer'; end if;
  select count(*) into n from deal_links;                          if n <> 0 then raise exception 'RLS CHECK FAILED: seller sees the deal link'; end if;
  select count(*) into n from client_invites;                      if n <> 0 then raise exception 'RLS CHECK FAILED: seller sees invites'; end if;
  reset role;

  -- Nobody signed in
  perform set_config('request.jwt.claims', '', true);
  set local role anon;
  select count(*) into n from deals;            if n <> 0 then raise exception 'RLS CHECK FAILED: anonymous sees deals'; end if;
  select count(*) into n from connect_requests; if n <> 0 then raise exception 'RLS CHECK FAILED: anonymous sees connect requests'; end if;
  reset role;
end $$;
rollback;
