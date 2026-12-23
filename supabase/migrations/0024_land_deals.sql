-- Land deals (Dec 23): a deal on a lot or acreage shows a land picture and land wording on the
-- client's page instead of a house. Set per deal; houses stay the default.
alter table public.deals add column if not exists is_land boolean not null default false;
