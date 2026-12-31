-- STAGING ONLY: a home the sample client sold on Dec 21, for the seller's wrap-up ("Sold!"). No closing
-- statement on it, so the "Not in yet" side shows. Safe to run twice.
insert into deals (id, kind, address, price, stage, status, market_area, closing_on)
values ('5a3e0c11-4b2d-4f6a-9c7e-1d2a3b4c5d70', 'sell', '31 Sample Meadow Ln, Huntsville, AL 35803', 352000, 6, 'closed', 'Huntsville', '2026-12-21')
on conflict (id) do nothing;
insert into deal_clients (deal_id, contact_id)
select '5a3e0c11-4b2d-4f6a-9c7e-1d2a3b4c5d70', c.id from contacts c where c.name = 'Sample: Jordan Ellis'
on conflict do nothing;
insert into offers (deal_id, label, price, financing, status, closing_agent, accepted_on)
select '5a3e0c11-4b2d-4f6a-9c7e-1d2a3b4c5d70', 'Accepted offer', 349500, 'Conventional', 'approved', 'Sample Title Company', '2026-11-14'
where not exists (select 1 from offers where deal_id = '5a3e0c11-4b2d-4f6a-9c7e-1d2a3b4c5d70');
