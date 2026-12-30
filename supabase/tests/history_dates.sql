-- Proves an offer and a ticked step get their dates by themselves (0040), and that nothing older gets a
-- made-up one. Run on a test database only. Everything is rolled back.
-- Success: the statement finishes with no error. A failed check raises 'HISTORY DATES CHECK FAILED: ...'.
begin;
do $$
declare d uuid; s uuid; o uuid; t timestamptz;
begin
  insert into deals (kind, address, stage) values ('sell', '9 History Test Ln, Nowhere', 2) returning id into d;
  insert into offers (deal_id, price) values (d, 100000) returning id into o;
  if (select added_at from offers where id = o) is distinct from now() then raise exception 'HISTORY DATES CHECK FAILED: a new offer has no date'; end if;
  update offers set status = 'countered' where id = o;
  if (select added_at from offers where id = o) is distinct from now() then raise exception 'HISTORY DATES CHECK FAILED: a change moved the offer''s date'; end if;

  insert into deal_steps (deal_id, label, done) values (d, 'Already done when it came in', true) returning id into s;
  if (select checked_at from deal_steps where id = s) is not null then raise exception 'HISTORY DATES CHECK FAILED: a step that came in done got a date'; end if;
  update deal_steps set done = true where id = s;
  if (select checked_at from deal_steps where id = s) is not null then raise exception 'HISTORY DATES CHECK FAILED: ticking a ticked step gave it a date'; end if;

  insert into deal_steps (deal_id, label) values (d, 'Inspection') returning id into s;
  update deal_steps set done = true where id = s;
  if (select checked_at from deal_steps where id = s) is distinct from now() then raise exception 'HISTORY DATES CHECK FAILED: a ticked step has no date'; end if;
  t := now() - interval '3 days'; update deal_steps set checked_at = t where id = s;
  update deal_steps set label = 'Home inspection' where id = s; update deal_steps set done = true where id = s;
  if (select checked_at from deal_steps where id = s) is distinct from t then raise exception 'HISTORY DATES CHECK FAILED: the date moved'; end if;
  if (select done_at from deal_steps where id = s) is not null then raise exception 'HISTORY DATES CHECK FAILED: it claimed to know the day it happened'; end if;
  update deal_steps set done = false where id = s;
  if (select checked_at from deal_steps where id = s) is not null then raise exception 'HISTORY DATES CHECK FAILED: an unticked step kept its date'; end if;
end $$;
rollback;
