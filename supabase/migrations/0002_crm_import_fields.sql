-- Shapes the Claude CRM data actually uses: drafts are {channel,date,text} objects,
-- weekly report drafts are {d,text}, cadence is a number of days.
alter table public.contacts alter column draft type jsonb using case when draft is null then null else to_jsonb(draft) end;
alter table public.contacts alter column report_draft type jsonb using case when report_draft is null then null else to_jsonb(report_draft) end;
alter table public.contacts alter column cadence type int using nullif(cadence,'')::int;
alter table public.contacts add column not_dup_ids text[] not null default '{}';
alter table public.contacts add column created_on date;
