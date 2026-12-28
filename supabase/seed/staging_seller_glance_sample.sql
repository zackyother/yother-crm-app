-- STAGING ONLY: numbers for the sample listing at 42 Sample Orchard Way, so "Your listing at a glance"
-- shows all four. Safe to run again: it moves the views to the last two weeks and adds nothing twice.
insert into listing_stats (deal_id, address, stat_date, source, views, saves, origin)
select d.id, d.address, current_date - g, s.source, s.base + (g * 7) % 13 + case when g <= 7 then s.lift else 0 end, case when s.source = 'Zillow' then 1 + g % 3 end, 'sample'
from deals d, generate_series(1, 14) g, (values ('Zillow', 62, 14), ('Realtor.com', 31, 5), ('Homes.com', 12, 2)) s(source, base, lift)
where d.mls_number = 'S22099'
on conflict (address_key, source, stat_date) do nothing;

insert into offers (deal_id, label, price, financing, concessions, est_costs, net_to_seller, status, earnest_money, inspection_days, close_on)
select d.id, o.label, o.price, o.fin, o.con, 24000, o.price - o.con - 24000, 'open', o.em, 10, current_date + 40
from deals d, (values ('Sample offer A', 385000, 'Conventional', 5000, 4000), ('Sample offer B', 379000, 'Cash', 0, 7500)) o(label, price, fin, con, em)
where d.mls_number = 'S22099' and not exists (select 1 from offers x where x.deal_id = d.id and x.label = o.label);

select record_showing_event('confirmed', 'S900008', 'S22099', '42 SAMPLE ORCHARD WAY, HUNTSVILLE 35801',
  ((now() at time zone 'America/Chicago')::date + 3 + time '17:30') at time zone 'America/Chicago',
  ((now() at time zone 'America/Chicago')::date + 3 + time '18:30') at time zone 'America/Chicago',
  now(), 'Sample: Taylor Fox', 'Sample Realty', null, 'sample');
