-- Proves a seller can only get dates and shared feedback, and nobody else gets anything.
-- Run on a test database only. Everything is rolled back; it changes nothing.
-- Success: the statement finishes with no error. Any failed check raises 'SHOWINGS CHECK FAILED: ...'.
begin;
do $$
declare
  seller_u uuid := gen_random_uuid(); other_u uuid := gen_random_uuid(); seller_c uuid; other_c uuid; d uuid; r jsonb; j jsonb; n int; sid uuid;
  m0 int; m1 int;
begin
  insert into auth.users (id, aud, role, email) values
    (seller_u, 'authenticated', 'authenticated', 'sh-' || seller_u || '@test.invalid'), (other_u, 'authenticated', 'authenticated', 'sh-' || other_u || '@test.invalid');
  insert into contacts (name, type, phone, sms_opted_in_at) values ('Showings test seller', 'Seller', '2565550199', now()) returning id into seller_c;
  insert into contacts (name, type) values ('Showings test other', 'Seller') returning id into other_c;
  insert into profiles (id, role, contact_id) values (seller_u, 'client', seller_c), (other_u, 'client', other_c);
  insert into deals (kind, address, stage, mls_number) values ('sell', '9 Showings Test Ln, Nowhere', 2, 'T-1') returning id into d;
  insert into deal_clients values (d, seller_c);
  select count(*) into m0 from messages;

  -- Matched by address alone, a late email can't undo a newer one, and an unknown home is left alone.
  r := record_showing_event('confirmed', 'T900001', null, '9 SHOWINGS TEST LANE, NOWHERE 35801', now() - interval '2 days', null, now() - interval '3 days', 'Secret Agent', 'Secret Office');
  if r->>'deal_id' <> d::text then raise exception 'SHOWINGS CHECK FAILED: no match by address'; end if;
  sid := (r->>'showing_id')::uuid;
  perform record_showing_event('requested', 'T900001', 'T-1', 'x', now() - interval '5 days', null, now() - interval '4 days');
  if (select status from listing_showings where id = sid) <> 'confirmed' then raise exception 'SHOWINGS CHECK FAILED: a late email undid a newer one'; end if;
  if record_showing_event('confirmed', 'T900009', 'T-404', '1 Unknown Rd', now(), null, now())->>'status' <> 'no_deal' then raise exception 'SHOWINGS CHECK FAILED: unknown home matched'; end if;
  if exists (select 1 from listing_showings where appt_no = 'T900009') then raise exception 'SHOWINGS CHECK FAILED: unknown home saved'; end if;
  perform record_showing_event('feedback', 'T900001', 'T-1', 'x', now() - interval '2 days', null, now() - interval '1 day', 'Secret Agent', 'Secret Office',
    '{"interest":"Maybe","price":"Too high","rating":3,"comment":"secret original"}');

  perform set_config('request.jwt.claims', json_build_object('sub', seller_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  j := seller_showings(d);
  if jsonb_array_length(j->'items') <> 1 or j::text ilike '%secret%' or j->'items'->0->'feedback' <> 'null'::jsonb then raise exception 'SHOWINGS CHECK FAILED: unread feedback reached the seller: %', j; end if;
  select count(*) into n from listing_showings; if n <> 0 then raise exception 'SHOWINGS CHECK FAILED: seller reads showings directly'; end if;
  select count(*) into n from showing_feedback; if n <> 0 then raise exception 'SHOWINGS CHECK FAILED: seller reads feedback directly'; end if;
  select count(*) into n from showing_mail; if n <> 0 then raise exception 'SHOWINGS CHECK FAILED: seller reads the email log'; end if;
  begin perform review_showing_feedback(sid, 'shared', 'x'); raise exception 'SHOWINGS CHECK FAILED: seller shared feedback'; exception when insufficient_privilege then null; end;
  begin perform record_showing_event('confirmed', 'T900002', 'T-1', 'x', now(), null, now()); raise exception 'SHOWINGS CHECK FAILED: seller added a showing'; exception when insufficient_privilege then null; end;
  reset role;

  perform set_config('request.jwt.claims', '', true);
  perform review_showing_feedback(sid, 'shared', 'Zack version');
  perform set_config('request.jwt.claims', json_build_object('sub', seller_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  j := seller_showings(d);
  if j->'items'->0->'feedback'->>'comment' <> 'Zack version' or j::text ilike '%secret%' then raise exception 'SHOWINGS CHECK FAILED: shared version wrong: %', j; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', other_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if seller_showings(d) is not null then raise exception 'SHOWINGS CHECK FAILED: another client got in'; end if;
  reset role;

  -- The agent changes their feedback: it goes back to waiting for Zack.
  perform set_config('request.jwt.claims', '', true);
  perform record_showing_event('feedback', 'T900001', 'T-1', 'x', now() - interval '2 days', null, now(), null, null, '{"interest":"Maybe","price":"Just right","rating":3,"comment":"secret second"}');
  if (select review || coalesce(seller_comment, '') from showing_feedback where showing_id = sid) <> 'new' then raise exception 'SHOWINGS CHECK FAILED: changed feedback stayed shared'; end if;
  update deals set show_showings = false where id = d;
  perform set_config('request.jwt.claims', json_build_object('sub', seller_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if seller_showings(d) is not null then raise exception 'SHOWINGS CHECK FAILED: hidden showings still show'; end if;
  reset role;
  select count(*) into m1 from messages; if m1 <> m0 then raise exception 'SHOWINGS CHECK FAILED: a text was queued'; end if;
  if has_function_privilege('anon', 'seller_showings(uuid)', 'execute') then raise exception 'SHOWINGS CHECK FAILED: signed-out visitors can call it'; end if;
end $$;
rollback;
