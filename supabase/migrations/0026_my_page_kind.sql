-- Pages for people with no deal yet (Dec 23). The client page grows with the person: the same
-- dashboard for a prospect, an active client and a past client, with tools unlocking by stage.
-- Clients can't read the contacts table, so this returns only a coarse kind for the signed-in
-- person's own contact (never the type, tags or notes themselves):
--   kind:   'past' (Past client / Client), 'prospect' (Buyer, Seller, Investor, Lead), else 'sphere'
--   intent: 'buy', 'sell', 'both' or null, from the contact's type and tags
create or replace function public.my_page_kind()
returns table (kind text, intent text)
language sql
stable
security definer
set search_path = public
as $$
  with c as (
    select lower(coalesce(c.type, '')) as t,
           array(select lower(x) from unnest(coalesce(c.tags, '{}')) x) as tg
    from profiles p join contacts c on c.id = p.contact_id
    where p.id = (select auth.uid())
  ), f as (
    select t, tg,
      (t in ('buyer', 'investor') or 'buying' = any(tg) or 'buyer' = any(tg)) as b,
      (t = 'seller' or 'selling' = any(tg) or 'seller' = any(tg)) as s
    from c
  )
  select
    case when t in ('past client', 'client') or 'past client' = any(tg) then 'past'
         when t in ('buyer', 'seller', 'investor', 'lead') or 'lead' = any(tg) then 'prospect'
         else 'sphere' end,
    case when b and s then 'both' when s then 'sell' when b then 'buy' end
  from f;
$$;

revoke all on function public.my_page_kind() from public, anon;
grant execute on function public.my_page_kind() to authenticated;
