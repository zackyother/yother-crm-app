-- STAGING ONLY: a made-up listing with showings and feedback, run through the same function the
-- ShowingTime reader uses. Includes a cancel, a decline, a reschedule, a repeat and a late email.
insert into deals (kind, address, price, stage, status, mls_number, market_area, latest_update)
select 'sell', '42 Sample Orchard Way, Huntsville', 389000, 2, 'active', 'S22099', 'Huntsville', 'Sample update: you''re live on the MLS and showings have started.'
where not exists (select 1 from deals where mls_number = 'S22099');
insert into deal_clients (deal_id, contact_id)
select d.id, c.id from deals d, contacts c where d.mls_number = 'S22099' and c.name in ('Sample: Jordan Ellis', 'Sample: Alicia Grant') on conflict do nothing;

with t(ev, appt, day, tm, sent, agent, office, fb) as (values
  ('confirmed','S900001',-26,'11:00', -28.0,'Sample: Dana Reed','Sample Realty', null),
  ('feedback', 'S900001',-26,'11:00', -25.0,'Sample: Dana Reed','Sample Realty','{"interest":"Maybe","experience":"Good","price":"Too high","rating":3,"comment":"They loved the backyard and the light in the kitchen. The primary bath felt dated to them at this price."}'),
  ('confirmed','S900002',-22,'14:30', -23.0,'Sample: Lee Park','Sample Homes', null),
  ('cancelled','S900002',-22,'14:30', -22.5,'Sample: Lee Park','Sample Homes', null),
  ('confirmed','S900003',-17,'17:15', -18.0,'Sample: Robin Vance','Sample Realty', null),
  ('confirmed','S900003',-17,'17:15', -18.0,'Sample: Robin Vance','Sample Realty', null),
  ('rescheduled','S900003',-17,'16:45', -17.5, null, null, null),
  ('confirmed','S900003',-17,'16:45', -17.4,'Sample: Robin Vance','Sample Realty', null),
  ('confirmed','S900004',-9,'13:00', -10.0,'Sample: Casey Bloom','Sample Group', null),
  ('feedback', 'S900004',-9,'13:00', -8.0,'Sample: Casey Bloom','Sample Group','{"interest":"Very interested","experience":"Excellent","price":"Just right","rating":5,"comment":"Showed beautifully. They want a second look with family before they decide."}'),
  ('confirmed','S900005',-4,'10:30', -5.0,'Sample: Jamie Stone','Sample Realty', null),
  ('feedback', 'S900005',-4,'10:30', -3.0,'Sample: Jamie Stone','Sample Realty','{"interest":"Not interested","experience":"Good","price":"Too high","rating":3,"comment":"My buyer is recovering from surgery and needs a bedroom on the main floor. Nice home otherwise."}'),
  ('requested','S900006',-2,'09:00', -3.0,'Sample: Pat Quinn','Sample Homes', null),
  ('declined', 'S900006',-2,'09:00', -2.9,'Sample: Pat Quinn','Sample Homes', null),
  ('confirmed','S900007',2,'15:30', -0.5,'Sample: Morgan Hale','Sample Group', null),
  ('requested','S900007',2,'15:30', -0.6, null, null, null)
)
select ev, appt, record_showing_event(ev, appt, 'S22099', '42 SAMPLE ORCHARD WAY, HUNTSVILLE 35801',
  ((now() at time zone 'America/Chicago')::date + day + tm::time) at time zone 'America/Chicago',
  ((now() at time zone 'America/Chicago')::date + day + tm::time + interval '1 hour') at time zone 'America/Chicago',
  now() + sent * interval '1 day', agent, office, fb::jsonb, 'sample') from t;

-- Two already read and shared, one with Zack's own wording; the third waits for him.
select review_showing_feedback(id, 'shared', case appt_no when 'S900001' then 'They loved the backyard and the light in the kitchen. The primary bath felt dated to them at this price.' else 'Showed beautifully, and they want a second look before they decide.' end)
from listing_showings where appt_no in ('S900001','S900004');
