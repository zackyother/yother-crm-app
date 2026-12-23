-- STAGING ONLY (yother-crm-staging). Sample data for the buyer "Your home search" tiles and the
-- seller launch plan (Dec 23 nightly catch-up). Never run on the real database.
insert into deals (id,kind,address,price,stage,market_area,status) values ('7c1e2b55-0a1d-4c3e-9f20-5b6a7c8d9e01','sell','88 Sample Prep Way, Madison',389000,1,'Madison','active');
insert into deal_clients (deal_id,contact_id) values ('7c1e2b55-0a1d-4c3e-9f20-5b6a7c8d9e01','3938fd88-9d95-4007-90eb-0e2ad1817384'); -- Sample: Riley Brooks
insert into deal_steps (deal_id,label,due_at,done,done_at,sort) values
  ('7c1e2b55-0a1d-4c3e-9f20-5b6a7c8d9e01','Listing agreement signed',null,true,now()-interval '2 days',1),
  ('7c1e2b55-0a1d-4c3e-9f20-5b6a7c8d9e01','Property questionnaire',null,true,now()-interval '1 day',2),
  ('7c1e2b55-0a1d-4c3e-9f20-5b6a7c8d9e01','Pricing meeting with Zack',now()+interval '2 days',false,null,3),
  ('7c1e2b55-0a1d-4c3e-9f20-5b6a7c8d9e01','Photo shoot',now()+interval '5 days',false,null,4);
-- Sample: Jordan Ellis: one saved search and one showing on the 215 Sample Pines Ln purchase
insert into saved_searches (contact_id,name,criteria,last_seen_at) values ('fdf6d37f-dc58-4f88-92b9-791c2d05f7c0','SAMPLE 3+ beds under $450K','{"beds":3,"maxPrice":450000}', now()-interval '10 days');
insert into deal_homes (deal_id,listing_key,address,tour_at,sort)
  select '39f9a116-00f5-4b6c-9443-469f2ff1dd8f', listing_key, unparsed_address, date_trunc('day', now()) + interval '3 days 16 hours', 1
  from listings where standard_status='Active' order by list_price limit 1;
