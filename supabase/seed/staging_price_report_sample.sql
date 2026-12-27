-- STAGING ONLY (yother-crm-staging). A price report waiting for the sample sellers on
-- 88 Sample Prep Way (Dec 27 nightly catch-up). Never run on the real database.
update deals set price_report = jsonb_build_object('report', jsonb_build_object(
  'at', to_jsonb(now()), 'low', 389000, 'high', 409000,
  'note', 'SAMPLE: The updated kitchen and newer roof put you near the top of what sold. The home at 0.7 miles is bigger, so I''d stay under it.',
  'sold', '[{"place":"0.4 miles away","details":"4 bd · 2.5 ba · 2,380 sq ft","price":396500,"on":"2026-11"},{"place":"0.7 miles away","details":"4 bd · 3 ba · 2,510 sq ft","price":405000,"on":"2026-10"},{"place":"1.1 miles away","details":"3 bd · 2 ba · 2,290 sq ft","price":384900,"on":"2026-10"}]'::jsonb,
  'options', '[{"price":389000,"costs":27200},{"price":399000,"costs":27900},{"price":409000,"costs":28600}]'::jsonb))
where id = '7c1e2b55-0a1d-4c3e-9f20-5b6a7c8d9e01' and address = '88 Sample Prep Way, Madison';
