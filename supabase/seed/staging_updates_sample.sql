-- STAGING ONLY: a few earlier updates on the sample deals, so "Earlier updates" shows on the client's
-- Home. Safe to run again: it replaces its own rows (they carry "(Sample)") and nothing else.
delete from deal_updates where body like '%(Sample)' and deal_id in ('e14095ff-5319-41cb-949c-7ad92c8a2f8d', 'f077d4b5-2762-489c-af69-a3ca8fca21f6')
  and created_at < now() - interval '1 day';
insert into deal_updates (deal_id, body, posted_at, created_at)
select v.d::uuid, v.body || ' (Sample)', x.posted, x.posted
from (values
  ('e14095ff-5319-41cb-949c-7ad92c8a2f8d', 2, 'The buyers accepted our counter. Everyone has signed, so we''re under contract.'),
  ('e14095ff-5319-41cb-949c-7ad92c8a2f8d', 5, 'Two offers came in over the weekend. They''re side by side on your Offers tab, and I''ll call you tonight to go over both.'),
  ('e14095ff-5319-41cb-949c-7ad92c8a2f8d', 8, 'Your open house brought 14 groups through. A few asked about the roof, so I sent them the 2022 receipt.'),
  ('e14095ff-5319-41cb-949c-7ad92c8a2f8d', 12, 'Your listing went live this morning on ValleyMLS, Zillow and Realtor.com.'),
  ('f077d4b5-2762-489c-af69-a3ca8fca21f6', 4, 'Your inspection is booked for Tuesday at 9:00 AM. Plan on about three hours, and come for the last one if you can.'),
  ('f077d4b5-2762-489c-af69-a3ca8fca21f6', 7, 'The seller said yes. Your earnest money is due Friday, and I''ll walk you through it.')
) v(d, days, body)
join deals d on d.id = v.d::uuid
cross join lateral (select d.latest_update_at - v.days * interval '1 day' as posted) x
where x.posted is not null;
