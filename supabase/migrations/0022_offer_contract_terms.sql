-- The accepted offer, shown on a seller's Offers tab once they're under contract (Dec 22).
-- Extra terms from the signed contract that the offer card didn't have. All optional.
alter table public.offers
  add column if not exists accepted_on date,
  add column if not exists closing_agent text,
  add column if not exists earnest_held_by text,
  add column if not exists inspection_working_days boolean not null default false,
  add column if not exists contingencies text[];
