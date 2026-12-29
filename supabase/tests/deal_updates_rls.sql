-- Proves the history of updates is kept, that a fix or a cleared update leaves nothing behind, and who
-- can read and change it. Run on a test database only. Everything is rolled back.
-- Success: the statement finishes with no error. A failed check raises 'DEAL UPDATES CHECK FAILED: ...'.
begin;
do $$
declare
  one_u uuid := gen_random_uuid(); two_u uuid := gen_random_uuid(); agent_u uuid := gen_random_uuid();
  one_c uuid; two_c uuid; d uuid; n int; m0 int; s text;
begin
  insert into auth.users (id, aud, role, email) values
    (one_u, 'authenticated', 'authenticated', 'du-' || one_u || '@test.invalid'), (two_u, 'authenticated', 'authenticated', 'du-' || two_u || '@test.invalid'),
    (agent_u, 'authenticated', 'authenticated', 'du-' || agent_u || '@test.invalid');
  insert into contacts (name, type) values ('Updates client', 'Seller') returning id into one_c;
  insert into contacts (name, type) values ('Updates other', 'Seller') returning id into two_c;
  insert into profiles (id, role, contact_id) values (one_u, 'client', one_c), (two_u, 'client', two_c), (agent_u, 'agent', null);
  select count(*) into m0 from messages;

  -- The agent, through the same door as the console.
  perform set_config('request.jwt.claims', json_build_object('sub', agent_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into deals (kind, address, stage, latest_update, latest_update_at) values ('sell', '9 Updates Test Ln, Nowhere', 1, 'Frist', now()) returning id into d;
  insert into deal_clients values (d, one_c);
  select string_agg(body, '|' order by created_at) into s from deal_updates where deal_id = d;
  if s is distinct from 'Frist' then raise exception 'DEAL UPDATES CHECK FAILED: a new deal kept %', s; end if;
  update deals set latest_update = 'First' where id = d;                      -- a fix, minutes later
  update deals set price = 5, latest_update = 'First ' where id = d;          -- saved again with nothing new
  select string_agg(body, '|' order by created_at) into s from deal_updates where deal_id = d;
  if s is distinct from 'First' then raise exception 'DEAL UPDATES CHECK FAILED: after a fix %', s; end if;
  update deal_updates set created_at = now() - interval '2 days', posted_at = now() - interval '2 days' where deal_id = d;
  update deals set latest_update = 'Second' where id = d;                     -- no time stamped, like the CRM page
  select string_agg(body, '|' order by created_at) into s from deal_updates where deal_id = d;
  if s is distinct from 'First|Second' then raise exception 'DEAL UPDATES CHECK FAILED: after a second one %', s; end if;
  if exists (select 1 from deal_updates where deal_id = d and body = 'Second' and (posted_at is null or posted_at < now() - interval '1 minute')) then raise exception 'DEAL UPDATES CHECK FAILED: wrong time on it'; end if;
  update deals set latest_update = null where id = d;                         -- taken down
  update deals set latest_update = '  ' where id = d;
  select string_agg(body, '|' order by created_at) into s from deal_updates where deal_id = d;
  if s is distinct from 'First' then raise exception 'DEAL UPDATES CHECK FAILED: after clearing %', s; end if;
  update deals set latest_update = 'Third' where id = d;
  reset role;
  if (select count(*) from messages) <> m0 then raise exception 'DEAL UPDATES CHECK FAILED: it wrote a text'; end if;

  -- The client on the deal reads both and changes neither.
  perform set_config('request.jwt.claims', json_build_object('sub', one_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from deal_updates; if n <> 2 then raise exception 'DEAL UPDATES CHECK FAILED: the client sees % of 2', n; end if;
  update deal_updates set body = 'x'; get diagnostics n = row_count; if n <> 0 then raise exception 'DEAL UPDATES CHECK FAILED: a client changed one'; end if;
  delete from deal_updates; get diagnostics n = row_count; if n <> 0 then raise exception 'DEAL UPDATES CHECK FAILED: a client deleted one'; end if;
  begin insert into deal_updates (deal_id, body) values (d, 'x'); raise exception 'DEAL UPDATES CHECK FAILED: a client wrote one'; exception when insufficient_privilege then null; end;
  reset role;

  -- Another client sees none. A visitor can't ask.
  perform set_config('request.jwt.claims', json_build_object('sub', two_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from deal_updates where deal_id = d; if n <> 0 then raise exception 'DEAL UPDATES CHECK FAILED: another client reads them'; end if;
  reset role;
  if has_table_privilege('anon', 'public.deal_updates', 'select') then raise exception 'DEAL UPDATES CHECK FAILED: a visitor can ask'; end if;
  if has_function_privilege('authenticated', 'public.keep_deal_update()', 'execute') then raise exception 'DEAL UPDATES CHECK FAILED: a client can call the trigger'; end if;

  -- The agent removes one.
  perform set_config('request.jwt.claims', json_build_object('sub', agent_u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  delete from deal_updates where deal_id = d and body = 'First'; get diagnostics n = row_count; if n <> 1 then raise exception 'DEAL UPDATES CHECK FAILED: the agent could not remove one'; end if;
  reset role;
end $$;
rollback;
