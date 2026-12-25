-- STAGING ONLY (yother-crm-staging). A description waiting for the sample sellers' okay on
-- 88 Sample Prep Way (Dec 25 nightly catch-up). Never run on the real database.
update deals set listing_copy = jsonb_build_object('agent', jsonb_build_object(
  'at', to_jsonb(now()),
  'text', 'SAMPLE: Four bedrooms, two and a half baths and about 2,380 square feet on a 0.35-acre lot in Sample Oaks. The kitchen counters are from 2022 and the roof is from 2023. Out back there''s a big yard and a deck. Upstairs, all the bedrooms sit together.',
  'tips', '[{"note":"Say the yard is fenced. Buyers search for it.","words":"a fenced yard","swap":"a big yard"},{"note":"Mention the 2-car garage","words":"The garage fits two cars.","swap":""},{"note":"Add the fireplace","words":"There''s a fireplace in the living room.","swap":""}]'::jsonb))
where id = '7c1e2b55-0a1d-4c3e-9f20-5b6a7c8d9e01' and address = '88 Sample Prep Way, Madison';
