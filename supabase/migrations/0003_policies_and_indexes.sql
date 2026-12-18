-- is_agent() is only needed by signed-in users (it backs the access rules)
revoke execute on function public.is_agent() from public, anon;
grant execute on function public.is_agent() to authenticated;

-- Rewrite access rules: signed-in users only, auth.uid() evaluated once per query
do $$ declare t text; begin
  foreach t in array array['contacts','touches','buyer_homes','properties','property_sellers',
    'property_activity','reports','deals','deal_clients','deal_steps','offers','messages','meta','profiles']
  loop
    execute format('drop policy if exists agent_all on public.%I', t);
    execute format('create policy agent_all on public.%I for all to authenticated using ((select public.is_agent())) with check ((select public.is_agent()))', t);
  end loop;
end $$;

drop policy if exists self_profile on public.profiles;
create policy self_profile on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists client_deal_link on public.deal_clients;
create policy client_deal_link on public.deal_clients for select to authenticated
  using (contact_id = (select contact_id from public.profiles where id = (select auth.uid())));
drop policy if exists client_deals on public.deals;
create policy client_deals on public.deals for select to authenticated
  using (exists (select 1 from public.deal_clients dc join public.profiles p on p.contact_id = dc.contact_id
                 where dc.deal_id = deals.id and p.id = (select auth.uid())));
drop policy if exists client_steps on public.deal_steps;
create policy client_steps on public.deal_steps for select to authenticated
  using (exists (select 1 from public.deal_clients dc join public.profiles p on p.contact_id = dc.contact_id
                 where dc.deal_id = deal_steps.deal_id and p.id = (select auth.uid())));
drop policy if exists client_offers on public.offers;
create policy client_offers on public.offers for select to authenticated
  using (exists (select 1 from public.deal_clients dc join public.profiles p on p.contact_id = dc.contact_id
                 where dc.deal_id = offers.deal_id and p.id = (select auth.uid())));

-- Indexes for foreign keys
create index if not exists buyer_homes_contact_id_idx on public.buyer_homes(contact_id);
create index if not exists deal_clients_contact_id_idx on public.deal_clients(contact_id);
create index if not exists deal_steps_deal_id_idx on public.deal_steps(deal_id);
create index if not exists deals_property_id_idx on public.deals(property_id);
create index if not exists offers_deal_id_idx on public.offers(deal_id);
create index if not exists property_activity_property_id_idx on public.property_activity(property_id);
create index if not exists property_sellers_contact_id_idx on public.property_sellers(contact_id);
create index if not exists reports_contact_id_idx on public.reports(contact_id);
create index if not exists reports_property_id_idx on public.reports(property_id);
