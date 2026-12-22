-- STAGING ONLY (yother-crm-staging). A closed sample purchase for the sample client Jordan Ellis,
-- so the RE Dashboard (the closed-deal Home tab) can be checked on the test site. Safe to run twice.
-- Remove: delete from deals where id = '5a3e0c11-4b2d-4f6a-9c7e-1d2a3b4c5d6e';
insert into public.deals (id, kind, status, address, price, stage, stage_names, closing_on, market_area, latest_update, latest_update_at)
values ('5a3e0c11-4b2d-4f6a-9c7e-1d2a3b4c5d6e', 'buy', 'closed', '214 Sample Creek Ln, Madison', 389000, 6,
        array['Pre-approval','Touring','Offer','Inspection','Appraisal','Closing'], '2026-12-17', 'Madison',
        'Congratulations, Jordan! The keys are yours. Your closing papers are in Documents, and I''ll be here for anything the house throws at you. (Sample)', '2026-12-17 20:00:00+00')
on conflict (id) do nothing;
insert into public.deal_clients (deal_id, contact_id)
select '5a3e0c11-4b2d-4f6a-9c7e-1d2a3b4c5d6e', c.id from public.contacts c
where c.name = 'Sample: Jordan Ellis'
  and not exists (select 1 from public.deal_clients x where x.deal_id = '5a3e0c11-4b2d-4f6a-9c7e-1d2a3b4c5d6e' and x.contact_id = c.id);
-- Dec 22: a shared sample file on that closed home ("SAMPLE Closing statement", document
-- e0c3595c-da55-4c67-aef8-0e5e407b5371) so the Documents tab shows files broken out by home.
-- Filed with scripts/document-sql.mjs (deal-docs worker), not by this file.
