-- STAGING ONLY (yother-crm-staging). Four showings next Sunday on Sample: Jordan Ellis's "Next home"
-- search, the last not confirmed yet, for "Add to calendar" (Dec 31). Made-up homes. Never run on the
-- real database. Safe to run again: they move to the coming Sunday.
delete from deal_homes where id in ('ca1e0000-0000-4000-8000-000000000001','ca1e0000-0000-4000-8000-000000000002','ca1e0000-0000-4000-8000-000000000003','ca1e0000-0000-4000-8000-000000000004');
insert into deal_homes (id, deal_id, address, tour_at, sort)
  select v.id::uuid, '39f9a116-00f5-4b6c-9443-469f2ff1dd8f', v.address, (date_trunc('week', now() at time zone 'America/Chicago') + interval '6 days' + v.at) at time zone 'America/Chicago', v.sort
  from (values ('ca1e0000-0000-4000-8000-000000000001','101 Sample Oak St, Huntsville, AL 35801',interval '13 hours',-4),
               ('ca1e0000-0000-4000-8000-000000000002','202 Sample Elm Ave, Huntsville, AL 35801',interval '13 hours 30 minutes',-3),
               ('ca1e0000-0000-4000-8000-000000000003','303 Sample Pine Dr, Huntsville, AL 35802',interval '13 hours 45 minutes',-2),
               ('ca1e0000-0000-4000-8000-000000000004','404 Sample Birch Rd, Huntsville, AL 35801 (time not confirmed yet)',interval '14 hours',-1)) v(id, address, at, sort);
