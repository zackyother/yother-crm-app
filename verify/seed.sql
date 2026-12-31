-- Made-up people for the check. Every private value carries its owner's marker (ZQ-ANN, ZQ-BEN ...),
-- so any page or answer that shows one person another's marker is a leak, whatever screen it's on.
--   Ann + Al  sell 7 Cotton Test Ct (a household, listed, offers, showings)
--   Ben       buys the same home (both sides of one address, linked for Zack only)
--   Cam       closed purchase, plus a second search
--   Dee       no deal yet
insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000001','owner@staging.invalid','owner-pass',now()),
  ('00000000-0000-4000-8000-00000000000a','client@staging.invalid','client-pass',now()),
  ('00000000-0000-4000-8000-00000000001a','al@verify.invalid','',now()),
  ('00000000-0000-4000-8000-00000000000b','ben@verify.invalid','',now()),
  ('00000000-0000-4000-8000-00000000000c','cam@verify.invalid','',now()),
  ('00000000-0000-4000-8000-00000000000d','dee@verify.invalid','',now());
insert into contacts (id, name, type, phone, email, notes, household, tags, next_touch, tier, signup_token, sms_opted_in_at) values
  ('10000000-0000-4000-8000-00000000000a','Sample: Ann Archer','Seller','256-555-0111','client@staging.invalid','ZQ-ANN private note','Archer','{Selling}',current_date,'A','tok-ann-0123456789abcdefgh',now()),
  ('10000000-0000-4000-8000-00000000001a','Sample: Al Archer','Seller','256-555-0112','al@verify.invalid','ZQ-AL private note','Archer','{}',current_date,'A',null,null),
  ('10000000-0000-4000-8000-00000000000b','Sample: Ben Birch','Buyer','256-555-0113','ben@verify.invalid','ZQ-BEN private note',null,'{Buying}',current_date,'A',null,now()),
  ('10000000-0000-4000-8000-00000000000c','Sample: Cam Cole','Past client','256-555-0114','cam@verify.invalid','ZQ-CAM private note',null,'{}',current_date + 3,'B',null,null),
  ('10000000-0000-4000-8000-00000000000d','Sample: Dee Dunn','Lead','256-555-0115','dee@verify.invalid','ZQ-DEE private note',null,'{Lead}',current_date,'C',null,null),
  ('10000000-0000-4000-8000-0000000000f1','Sample: Vic Vendor','Lender','256-555-0190','vic@verify.invalid','ZQ-ZACK about a vendor',null,'{}',null,null,null,null);
insert into contacts (name, type, phone, tags, next_touch) select 'Sample: Person ' || g, 'Sphere', '256-555-' || lpad((2000 + g)::text, 4, '0'), '{}', current_date + (g % 60) from generate_series(1, 1200) g;
insert into profiles (id, role, contact_id) values
  ('00000000-0000-4000-8000-000000000001','agent',null),
  ('00000000-0000-4000-8000-00000000000a','client','10000000-0000-4000-8000-00000000000a'),
  ('00000000-0000-4000-8000-00000000001a','client','10000000-0000-4000-8000-00000000001a'),
  ('00000000-0000-4000-8000-00000000000b','client','10000000-0000-4000-8000-00000000000b'),
  ('00000000-0000-4000-8000-00000000000c','client','10000000-0000-4000-8000-00000000000c'),
  ('00000000-0000-4000-8000-00000000000d','client','10000000-0000-4000-8000-00000000000d');
-- Tying a login to a client clears its password (0036). Ann's sample one is set again afterwards, as on the test site.
update auth.users set encrypted_password = 'client-pass' where email = 'client@staging.invalid';

insert into listings (listing_key, listing_id, source, standard_status, property_type, list_price, unparsed_address, city, state_or_province, postal_code, latitude, longitude, bedrooms_total, bathrooms_total_integer, living_area, year_built, public_remarks, list_office_name, on_market_date, raw) values
  ('SAMPLE-WITHHELD','9900001','sample','Active','Residential',415000,'44 Secret Withheld Way','Huntsville','AL','35801',34.7311,-86.5822,3,2,1900,1999,'Kept off the internet by its seller. Welcome to 44 Secret Withheld Way!','Sample Realty',current_date - 2,'{"PrivateRemarks":"ZQ-MLS lockbox 4471","ShowingInstructions":"ZQ-MLS call first"}');
update listings set internet_address_display_yn = false where listing_key = 'SAMPLE-WITHHELD';
update listings set photos_count = 0 where listing_key = 'SAMPLE-WITHHELD';
insert into open_houses (open_house_key, listing_key, start_at, end_at, remarks) values ('OH-WITHHELD','SAMPLE-WITHHELD',now() + interval '1 day',now() + interval '26 hours','Park at 44 Secret Withheld Way');

insert into deals (id, kind, address, price, stage, status, latest_update, latest_update_at, closing_on, market_area, next_deadline_at, next_deadline_label, listing_key) values
  ('20000000-0000-4000-8000-00000000000a','sell','7 Cotton Test Ct, Huntsville, AL 35801',420000,2,'active','ZQ-ANN update: two offers are in.',now(),current_date + 40,'Huntsville',now() + interval '2 days','Answer the offers','SAMPLE-1000'),
  ('20000000-0000-4000-8000-00000000000b','buy','7 Cotton Test Ct, Huntsville, AL 35801',420000,4,'active','ZQ-BEN update: inspection is set.',now(),current_date + 40,'Huntsville',now() + interval '5 days','Inspection',null),
  ('20000000-0000-4000-8000-00000000000c','buy','9 Closed Sample Ln, Madison, AL 35758',310000,6,'closed','ZQ-CAM update: welcome home.',now(),current_date - 60,'Madison',null,null,null),
  ('20000000-0000-4000-8000-0000000000c2','buy','Home search',null,1,'active',null,null,null,'Madison',null,null,null),
  ('20000000-0000-4000-8000-0000000000ca','sell','12 Cancelled Sample Rd, Huntsville, AL',1,1,'cancelled','ZQ-ZACK cancelled',now(),null,null,null,null,null);
-- Earlier updates, only where this copy of the code keeps them (0039). The newest of each is there already.
do $$ begin if to_regclass('public.deal_updates') is not null then
insert into deal_updates (deal_id, body, posted_at, created_at) select d.id, m.who || ' earlier update ' || g || case when g = 2 then ': the buyers asked about the roof, the water heater and whether the shed stays, and I sent them the receipts you gave me.' else '.' end, now() - g * interval '3 days', now() - g * interval '3 days'
  from (values ('20000000-0000-4000-8000-00000000000a'::uuid,'ZQ-ANN'),('20000000-0000-4000-8000-00000000000b','ZQ-BEN'),('20000000-0000-4000-8000-00000000000c','ZQ-CAM')) m(id, who) join deals d on d.id = m.id cross join generate_series(1, 4) g;
end if; end $$;
insert into deal_clients (deal_id, contact_id) values
  ('20000000-0000-4000-8000-00000000000a','10000000-0000-4000-8000-00000000000a'),
  ('20000000-0000-4000-8000-00000000000a','10000000-0000-4000-8000-00000000001a'),
  ('20000000-0000-4000-8000-00000000000b','10000000-0000-4000-8000-00000000000b'),
  ('20000000-0000-4000-8000-00000000000c','10000000-0000-4000-8000-00000000000c'),
  ('20000000-0000-4000-8000-0000000000c2','10000000-0000-4000-8000-00000000000c');
insert into deal_links (sell_deal_id, buy_deal_id) values ('20000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-00000000000b');
insert into deal_steps (deal_id, label, due_at, done, sort) select d.id, m.who || ' ' || s.label, now() + (s.n * interval '6 days'), s.n < 1, s.n
  from (values ('20000000-0000-4000-8000-00000000000a'::uuid,'ZQ-ANN'),('20000000-0000-4000-8000-00000000000b','ZQ-BEN'),('20000000-0000-4000-8000-00000000000c','ZQ-CAM')) m(id, who)
  join deals d on d.id = m.id cross join (values (0,'agreement'),(1,'inspection'),(2,'appraisal'),(3,'closing')) s(n, label);
insert into offers (deal_id, label, price, financing, concessions, est_costs, net_to_seller, status) values
  ('20000000-0000-4000-8000-00000000000a','ZQ-ANN offer one',420000,'Conventional',4000,26000,390000,'open'),
  ('20000000-0000-4000-8000-00000000000a','ZQ-ANN offer two',415000,'Cash',0,25000,390000,'open'),
  ('20000000-0000-4000-8000-00000000000b','ZQ-BEN offer',420000,'Conventional',4000,0,0,'approved');
insert into offers (deal_id, label, price, financing, concessions, status, earnest_money, inspection_days, close_on) values
  ('20000000-0000-4000-8000-0000000000c2','1 Tour Sample Rd, Madison, AL 35758',298000,'FHA',6000,'countered',3000,10,current_date + 45),
  ('20000000-0000-4000-8000-0000000000c2','4417 Southeast Long Sample Orchard Crossing Boulevard, Owens Cross Roads, AL 35763',305000,'Conventional',0,'open',null,null,null),
  ('20000000-0000-4000-8000-0000000000c2','ZQ-CAM first try',290000,null,0,'declined',null,null,null);
insert into deal_documents (id, deal_id, category, label, file_name, content_type, size_bytes, storage_path, visible_to_client, status) values
  ('30000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-00000000000a','Contract','ZQ-ANN listing agreement','a.pdf','application/pdf',1200,'20000000-0000-4000-8000-00000000000a/a/a.pdf',true,'ready'),
  ('30000000-0000-4000-8000-0000000000a2','20000000-0000-4000-8000-00000000000a','Other','ZQ-ZACK hidden from Ann','h.pdf','application/pdf',1200,'20000000-0000-4000-8000-00000000000a/h/h.pdf',false,'ready'),
  ('30000000-0000-4000-8000-00000000000b','20000000-0000-4000-8000-00000000000b','Contract','ZQ-BEN pre-approval','b.pdf','application/pdf',1200,'20000000-0000-4000-8000-00000000000b/b/b.pdf',true,'ready'),
  ('30000000-0000-4000-8000-00000000000c','20000000-0000-4000-8000-00000000000c','Closing','ZQ-CAM closing statement','c.pdf','application/pdf',1200,'20000000-0000-4000-8000-00000000000c/c/c.pdf',true,'ready');
insert into storage.objects (bucket_id, name) select 'deal-documents', storage_path from deal_documents;
insert into listing_showings (id, deal_id, appt_no, starts_at, status, agent_name, agent_office, last_event_at) values
  ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-00000000000a','A1',now() - interval '5 days','confirmed','ZQ-ZACK buyer agent','ZQ-ZACK office',now()),
  ('40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-00000000000a','A2',now() - interval '3 days','confirmed','ZQ-ZACK buyer agent','ZQ-ZACK office',now());
insert into showing_feedback (showing_id, interest, rating, comment, received_at, review, seller_comment) values
  ('40000000-0000-4000-8000-000000000001','Interested',4,'ZQ-ZACK original comment',now(),'shared','ZQ-ANN they liked the kitchen'),
  ('40000000-0000-4000-8000-000000000002','No',2,'ZQ-ZACK my buyer is divorcing',now(),'new',null);
insert into listing_stats (deal_id, address, stat_date, source, views, saves) select '20000000-0000-4000-8000-00000000000a','7 Cotton Test Ct', current_date - g, 'Zillow', 30 + g, 3 from generate_series(1, 20) g;
insert into deal_homes (deal_id, address, note, listing_key) values ('20000000-0000-4000-8000-0000000000c2','1 Tour Sample Rd','ZQ-CAM tour note','SAMPLE-1002'),
  ('20000000-0000-4000-8000-00000000000b','2 Tour Sample Rd','ZQ-BEN tour note',null);
insert into deal_homes (deal_id, address, mls_number, note, tour_at, sort) values ('20000000-0000-4000-8000-0000000000c2','4417 Southeast Long Sample Orchard Crossing Boulevard, Owens Cross Roads, AL 35763',null,'ZQ-CAM park on the street',now() + interval '2 days',1),
  ('20000000-0000-4000-8000-0000000000c2','6 Tour Sample Rd, Madison',null,null,now() - interval '4 days',2),('20000000-0000-4000-8000-0000000000c2',null,'S99999',null,null,3);
insert into home_questions (contact_id, kind, body, listing_key) values ('10000000-0000-4000-8000-00000000000a','question','ZQ-ANN question',null),('10000000-0000-4000-8000-00000000000b','question','ZQ-BEN question','SAMPLE-WITHHELD');
insert into saved_searches (contact_id, name, criteria) values ('10000000-0000-4000-8000-00000000000b','ZQ-BEN search','{"area":"Madison"}'),('10000000-0000-4000-8000-00000000000a','ZQ-ANN search','{"area":"Harvest"}');
insert into home_search_state (contact_id, criteria) values ('10000000-0000-4000-8000-00000000000b','{"area":"Madison"}');
insert into listing_reactions (contact_id, listing_key, reaction, note) values ('10000000-0000-4000-8000-00000000000b','SAMPLE-1003','like','ZQ-BEN heart'),('10000000-0000-4000-8000-00000000000b','SAMPLE-WITHHELD','like','ZQ-BEN heart two'),('10000000-0000-4000-8000-00000000000a','SAMPLE-1004','like','ZQ-ANN heart');
insert into client_forms (deal_id, kind, answers) values ('20000000-0000-4000-8000-00000000000a','sell','{"other":"ZQ-ANN roof leak"}'),('20000000-0000-4000-8000-0000000000c2','buy','{"other":"ZQ-CAM wish"}');
-- Al alone has a sale that isn't listed yet, so the getting-ready screens open for real (Ann's sale is
-- past them). Only where this copy of the code has the listing description (0035) and price report (0038).
insert into deals (id, kind, address, price, stage, status, market_area) values ('20000000-0000-4000-8000-00000000000e','sell','31 Prep Sample Way, Madison, AL 35758',399000,1,'active','Madison');
insert into deal_clients (deal_id, contact_id) values ('20000000-0000-4000-8000-00000000000e','10000000-0000-4000-8000-00000000001a');
do $$ begin
if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'deals' and column_name = 'listing_copy') then
update deals set listing_copy = '{"agent":{"at":"2026-12-01T15:00:00+00:00","text":"ZQ-AL description","tips":[{"note":"Mention the garage","words":"Two-car garage.","swap":""}]}}' where id = '20000000-0000-4000-8000-00000000000e';
end if;
if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'deals' and column_name = 'price_report') then
update deals set price_report = '{"report":{"at":"2026-12-01T15:00:00+00:00","low":1289000,"high":1409000,"note":"ZQ-AL why this range","sold":[{"place":"4417 Southeast Long Sample Orchard Crossing Boulevard","details":"4 bd · 2.5 ba · 2,380 sq ft","price":1396500,"on":"2026-11"},{"place":"0.7 miles away","details":"","price":405000,"on":""}],"options":[{"price":1289000,"costs":91000},{"price":1349000,"costs":95000},{"price":1409000,"costs":null}]}}' where id = '20000000-0000-4000-8000-00000000000e';
end if; end $$;
-- Only where this copy of the code has pictures (0034).
do $$ begin if to_regclass('public.home_pictures') is not null then
insert into home_pictures (contact_id, listing_key, storage_path) values ('10000000-0000-4000-8000-00000000000b','SAMPLE-1003','10000000-0000-4000-8000-00000000000b/50000000-0000-4000-8000-00000000000b.jpg');
insert into storage.objects (bucket_id, name) values ('home-pictures','10000000-0000-4000-8000-00000000000b/50000000-0000-4000-8000-00000000000b.jpg');
end if; end $$;
insert into messages (contact_id, direction, body, status) values ('10000000-0000-4000-8000-00000000000a','in','ZQ-ANN text','received'),('10000000-0000-4000-8000-00000000000b','out','ZQ-BEN text','test');
insert into touches (contact_id, happened_on, kind, note) values ('10000000-0000-4000-8000-00000000000a',current_date,'note','ZQ-ANN touch');
insert into recommended_vendors (contact_id, category, blurb) values ('10000000-0000-4000-8000-0000000000f1','Lender','Quick answers.');
insert into market_notes (title, body, area, published) values ('Winter market','Inventory is up a little.','Huntsville',true),('ZQ-ZACK draft note','not yet',null,false);
insert into area_sales (area, street, beds, baths, sqft, sold_price, sold_on) select 'Huntsville', g || ' Sold Sample St', 3, 2, 1500 + g * 10, 250000 + g * 1000, current_date - g from generate_series(1, 12) g;
insert into client_invites (deal_id, contact_id, channel, status, detail) values ('20000000-0000-4000-8000-00000000000b','10000000-0000-4000-8000-00000000000b','text','test','ZQ-BEN invite');
insert into connect_requests (name, email, interest) values ('ZQ-DEE request','dee@verify.invalid','buying');
insert into client_activity (contact_id, deal_id, action) values ('10000000-0000-4000-8000-00000000000b','20000000-0000-4000-8000-00000000000b','home');
-- Al also sold a home a week ago, for the seller's wrap-up ("Sold!") and the after-closing Home a seller gets.
insert into deals (id, kind, address, price, stage, status, market_area, closing_on) values ('20000000-0000-4000-8000-00000000000f','sell','18 Southeast Sold Sample Orchard Crossing Boulevard, Owens Cross Roads, AL 35763',351000,6,'closed','Huntsville',current_date - 7);
insert into deal_clients (deal_id, contact_id) values ('20000000-0000-4000-8000-00000000000f','10000000-0000-4000-8000-00000000001a');
insert into offers (deal_id, label, price, financing, status, closing_agent) values ('20000000-0000-4000-8000-00000000000f','ZQ-AL accepted',349000,'Conventional','approved','Sample Title');
