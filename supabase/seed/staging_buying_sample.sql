-- STAGING ONLY (yother-crm-staging). Sample tours and offers on Sample: Jordan Ellis's "Next home"
-- search, for a buyer's Tours and Your offers (Dec 26 nightly catch-up). Never run on the real database.
-- The homes are the sample listings already there. Safe to run again: the dates start over from today.
delete from offers where id in ('b26d0000-0000-4000-8000-000000000001','b26d0000-0000-4000-8000-000000000002');
delete from deal_homes where id in ('b26d0000-0000-4000-8000-000000000011','b26d0000-0000-4000-8000-000000000012','b26d0000-0000-4000-8000-000000000013','b26d0000-0000-4000-8000-000000000014');
insert into deal_homes (id, deal_id, address, mls_number, listing_key, tour_at, note, sort)
  select v.id::uuid, '39f9a116-00f5-4b6c-9443-469f2ff1dd8f', l.unparsed_address || ', ' || l.city, l.listing_id, l.listing_key, (date_trunc('day', now() at time zone 'America/Chicago') + v.at) at time zone 'America/Chicago', v.note, v.sort
  from (values ('b26d0000-0000-4000-8000-000000000011','SAMPLE-3002', interval '3 days 14 hours','Sample note: big backyard, check the roof age.',10),
               ('b26d0000-0000-4000-8000-000000000014','SAMPLE-1008', interval '-4 days 15 hours','Sample note: closest to work.',13),
               ('b26d0000-0000-4000-8000-000000000012','SAMPLE-1007', interval '-9 days 11 hours','Sample note: you liked the kitchen here.',11)) v(id, k, at, note, sort)
  join listings l on l.listing_key = v.k and l.source = 'sample';
insert into deal_homes (id, deal_id, address, sort) values ('b26d0000-0000-4000-8000-000000000013','39f9a116-00f5-4b6c-9443-469f2ff1dd8f','62 Sample Orchard Ln, Harvest',12);
insert into offers (id, deal_id, label, price, financing, concessions, earnest_money, inspection_days, inspection_working_days, close_on, status)
  select v.id::uuid, '39f9a116-00f5-4b6c-9443-469f2ff1dd8f', l.unparsed_address || ', ' || l.city, round(l.list_price * v.part, -3), 'Conventional', v.costs, 5000, 10, true, current_date + 45, v.status
  from (values ('b26d0000-0000-4000-8000-000000000001','SAMPLE-1008',0.97,6000,'countered'),('b26d0000-0000-4000-8000-000000000002','SAMPLE-1007',0.95,0,'declined')) v(id, k, part, costs, status)
  join listings l on l.listing_key = v.k and l.source = 'sample';
