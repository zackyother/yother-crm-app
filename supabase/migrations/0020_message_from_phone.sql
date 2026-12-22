-- Keep the sender's number on each incoming text, so a text from a number that isn't on any
-- contact card still shows who it came from (Messages flags it as "Unknown number").
alter table public.messages add column if not exists from_phone text;
