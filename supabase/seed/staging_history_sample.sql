-- STAGING ONLY: days on the sample offers and finished steps, so "Everything that's happened" has a story
-- to tell, and two more hearts for Jordan, so there's a choice of homes to compare. Only fills what's empty.
update offers o set added_at = date_trunc('day', now()) - v.days * interval '1 day' + interval '16 hours'
from (values ('Sample offer A', 6), ('Sample offer B', 4), ('520 Old Mill Ct, Huntsville', 11), ('117 Laurel Ridge Ln, Huntsville', 5), ('Accepted offer', 14), ('Offer A', 9), ('Offer B', 10)) v(label, days)
where o.label = v.label and o.added_at is null;
update offers set accepted_on = current_date - 8 where label = 'Offer A' and status = 'approved' and accepted_on is null and deal_id = 'e14095ff-5319-41cb-949c-7ad92c8a2f8d';
update deal_steps set checked_at = date_trunc('day', now()) - (30 - 6 * sort) * interval '1 day' + interval '15 hours'
where done and checked_at is null and done_at is null and sort between 0 and 4;
insert into listing_reactions (contact_id, listing_key, reaction)
select c.id, l.listing_key, 'like' from contacts c join listings l on l.listing_key in ('SAMPLE-1008', 'SAMPLE-1014') and l.source = 'sample'
where c.name = 'Sample: Jordan Ellis' on conflict do nothing;
