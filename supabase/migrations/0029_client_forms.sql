-- Client questionnaires (Dec 24 nightly catch-up): the prototype's "Property questionnaire" for
-- sellers getting ready to list, and "Your home wish list" for buyers still searching.
--   * One form per deal. Answers save as the client goes, so they can stop and come back.
--   * Clients read their own deal's form and write only through save_client_form(), which checks
--     they're on the deal, the deal is active and the form fits the deal (sell or buy).
--   * Sending it puts one line on Zack's Today list (home_questions). Nothing is texted or emailed.
create table if not exists public.client_forms (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  kind text not null check (kind in ('sell', 'buy')),
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  step smallint not null default 0,
  submitted_at timestamptz,
  submitted_by uuid references public.contacts(id) on delete set null,
  saved_search_id uuid references public.saved_searches(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (deal_id, kind)
);
create index if not exists client_forms_submitted_by_idx on public.client_forms (submitted_by);
create index if not exists client_forms_saved_search_idx on public.client_forms (saved_search_id);
alter table public.client_forms enable row level security;
drop policy if exists agent_all on public.client_forms;
create policy agent_all on public.client_forms for all to authenticated
  using ((select public.is_agent())) with check ((select public.is_agent()));
drop policy if exists client_read on public.client_forms;
create policy client_read on public.client_forms for select to authenticated
  using (exists (select 1 from public.deal_clients dc join public.profiles p on p.contact_id = dc.contact_id
                 where dc.deal_id = client_forms.deal_id and p.id = (select auth.uid())));

-- Saves one page of answers (merged into what's there, so two people on the same deal don't wipe
-- each other's pages). p_submit sends it to Zack.
create or replace function public.save_client_form(
  p_deal uuid, p_kind text, p_answers jsonb, p_step int default 0, p_submit boolean default false, p_search uuid default null)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_contact uuid; v_deal record; v_form client_forms; v_first boolean; v_body text; v_place text;
begin
  select contact_id into v_contact from profiles where id = auth.uid();
  if v_contact is null then raise exception 'not allowed'; end if;
  select d.id, d.kind, d.status, d.address into v_deal
    from deals d join deal_clients dc on dc.deal_id = d.id and dc.contact_id = v_contact where d.id = p_deal;
  if v_deal.id is null or v_deal.status <> 'active' or v_deal.kind <> p_kind then raise exception 'not allowed'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 20000 then raise exception 'too long'; end if;
  if p_search is not null and not exists (select 1 from saved_searches where id = p_search and contact_id = v_contact) then
    p_search := null;
  end if;

  select submitted_at is null into v_first from client_forms where deal_id = p_deal and kind = p_kind;
  insert into client_forms as f (deal_id, kind, answers, step, submitted_at, submitted_by, saved_search_id)
  values (p_deal, p_kind, p_answers, least(greatest(coalesce(p_step, 0), 0), 20),
          case when p_submit then now() end, case when p_submit then v_contact end, p_search)
  on conflict (deal_id, kind) do update set
    answers = f.answers || excluded.answers,
    step = excluded.step,
    submitted_at = coalesce(excluded.submitted_at, f.submitted_at),
    submitted_by = coalesce(excluded.submitted_by, f.submitted_by),
    saved_search_id = coalesce(excluded.saved_search_id, f.saved_search_id),
    updated_at = now()
  returning * into v_form;
  if length(v_form.answers::text) > 40000 then raise exception 'too long'; end if;

  if p_submit then
    v_place := case when v_deal.address ~ '\d' then ' for ' || split_part(v_deal.address, ',', 1) else '' end;
    v_body := (case when coalesce(v_first, true) then 'Sent you their ' else 'Updated their ' end)
      || (case p_kind when 'sell' then 'property questionnaire' else 'home wish list' end) || v_place
      || '. Answers are on the deal, under Deals.';
    -- One open line at a time, and a full Today list never blocks sending the form.
    if not exists (select 1 from home_questions where contact_id = v_contact and handled_at is null and body = v_body) then
      begin
        insert into home_questions (contact_id, kind, body) values (v_contact, 'question', v_body);
      exception when others then null;
      end;
    end if;
  end if;
  return v_form.submitted_at;
end $$;
revoke all on function public.save_client_form(uuid, text, jsonb, int, boolean, uuid) from public, anon;
grant execute on function public.save_client_form(uuid, text, jsonb, int, boolean, uuid) to authenticated;
