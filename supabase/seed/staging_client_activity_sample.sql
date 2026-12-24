-- STAGING ONLY: made-up page activity on the "Sample:" clients, so Client activity has something to show.
insert into client_activity (contact_id, deal_id, action, ref, at)
select c.id, d.id, x.action, x.ref, date_trunc('minute', now()) - x.ago::interval
from (values
  ('Sample: Morgan Talbot','7 Cotton Gin%','sell','home',null,'2 hours 14 minutes'),
  ('Sample: Morgan Talbot','7 Cotton Gin%','sell','offers',null,'2 hours 12 minutes'),
  ('Sample: Morgan Talbot',null,null,'answer','earnest-money','2 hours 9 minutes'),
  ('Sample: Morgan Talbot','7 Cotton Gin%','sell','text_zack',null,'2 hours 7 minutes'),
  ('Sample: Morgan Talbot','7 Cotton Gin%','sell','home',null,'1 day 5 hours'),
  ('Sample: Morgan Talbot','7 Cotton Gin%','sell','docs',null,'1 day 4 hours 58 minutes'),
  ('Sample: Morgan Talbot','7 Cotton Gin%','sell','home',null,'3 days 8 hours'),
  ('Sample: Morgan Talbot','7 Cotton Gin%','sell','market',null,'3 days 7 hours 57 minutes'),
  ('Sample: Morgan Talbot','7 Cotton Gin%','sell','home',null,'6 days 3 hours'),
  ('Sample: Morgan Talbot','7 Cotton Gin%','sell','home',null,'9 days 6 hours'),
  ('Sample: Drew Rayburn','7 Cotton Gin%','buy','home',null,'2 days 1 hour'),
  ('Sample: Drew Rayburn','7 Cotton Gin%','buy','vendors',null,'2 days 58 minutes'),
  ('Sample: Drew Rayburn','7 Cotton Gin%','buy','home',null,'8 days 2 hours'),
  ('Sample: Drew Rayburn',null,null,'homes',null,'8 days 1 hour 56 minutes'),
  ('Sample: Priya Natarajan','48 Hughes%','buy','home',null,'11 days 4 hours'),
  ('Sample: Priya Natarajan','48 Hughes%','buy','docs',null,'11 days 3 hours 58 minutes')
) x(who, addr, kind, action, ref, ago)
join contacts c on c.name = x.who
left join deals d on d.address like x.addr and d.kind = x.kind;
insert into client_invites (deal_id, contact_id, channel, status, detail)
select dc.deal_id, c.id, 'text', 'test', 'Test site: no login made and nothing sent.' from contacts c join deal_clients dc on dc.contact_id = c.id where c.name = 'Sample: Riley Brooks';
update contacts set signup_token = 'SAMPLEsampleSAMPLEsample' where name = 'Sample: Harper Rayburn' and signup_token is null;
