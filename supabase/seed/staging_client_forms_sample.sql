-- STAGING ONLY (yother-crm-staging). Lets the sample client try both questionnaires (Dec 24 nightly
-- catch-up). Never run on the real database.
-- Jordan Ellis joins Riley Brooks on the prep sale, with the questionnaire step open again.
insert into deal_clients (deal_id,contact_id) values ('7c1e2b55-0a1d-4c3e-9f20-5b6a7c8d9e01','fdf6d37f-dc58-4f88-92b9-791c2d05f7c0') on conflict do nothing;
update deal_steps set done=false, done_at=null where deal_id='7c1e2b55-0a1d-4c3e-9f20-5b6a7c8d9e01' and label='Property questionnaire';
-- Jordan's early purchase reads as a search with no home picked yet.
update deals set address='Next home (search in progress)' where id='39f9a116-00f5-4b6c-9443-469f2ff1dd8f';
