-- STAGING ONLY. About 80 clearly labeled sample listings around Huntsville and Madison (source = 'sample'),
-- with stock photos from Unsplash (free licence; not the homes described), so the home search can be
-- tried before the ValleyMLS feed. Same results every run (fixed random seed). Never run on the real database.
-- Keeps SAMPLE-1000..1015 keys (a sample tour list points at two) and SAMPLE-2000/2001 (sample deals).
-- Remove all with Console > MLS feed > Remove sample homes.
do $$
declare
  ext text[] := array['1568605114967-8130f3a36994','1570129477492-45c003edd2be','1564013799919-ab600027ffc6','1512917774080-9991f1c4c750','1600596542815-ffad4c1539a9','1600585154340-be6161a56a0c','1580587771525-78b9dba3b914','1513584684374-8bab748fbf90','1572120360610-d971b9d7767c','1576941089067-2de3c901e126','1583608205776-bfd35f0d9f83','1605276374104-dee2a0ed3cd6','1598228723793-52759bba239c','1600047509807-ba8f99d2cdde','1449844908441-8829872d2607','1518780664697-55e3ad937233','1523217582562-09d0def993a6','1600566753086-00f18fb6b3ea','1602343168117-bb8ffe3e2e9f','1558036117-15d82a90b9b1','1475855581690-80accde3ae2b','1592595896551-12b371d546d5','1599809275671-b5942cabc7a2'];
  living text[] := array['1600607687939-ce8a6c25118c','1600566753190-17f0baa2a6c3','1522708323590-d24dbb6b0267','1502672260266-1c1ef2d93688','1493809842364-78817add7ffb','1586023492125-27b2c045efd7','1600607687644-c7171b42498f'];
  kitchen text[] := array['1556909114-f6e7ad7d3136','1484154218962-a197022b5858','1556912173-3bb406ef7e77'];
  bed text[] := array['1505693416388-ac5ce068fe85','1540518614846-7eded433c457','1616594039964-ae9021a400a0','1615874959474-d609969a20ed'];
  bath text[] := array['1552321554-5fefe8c9ef14','1584622650111-993a426fbf0a'];
  land text[] := array['1500382017468-9049fed747ef','1472214103451-9374bd1c798e','1501785888041-af3ef285b470'];
  streets text[] := string_to_array('Magnolia Crest Dr|Cedar Bend Ln|Old Mill Ct|Willow Brook Way|Briar Hollow Rd|Stone Gate Dr|Laurel Ridge Ln|Summit View Ct|Autumn Glen Dr|Fox Run Trl|Copper Leaf Way|Dogwood Terrace|Holly Ridge Rd|Pecan Grove Ln|Quail Meadow Dr|Rolling Hills Ct|Shady Oak Ln|Spring Valley Rd|Timber Creek Dr|Whispering Pines Ct|Ashford Park Ln|Bluebird Way|Chestnut Hill Dr|Deer Trace Rd|Elm Crossing Ct|Hickory Knoll Ln|Ivy Gate Way|Juniper Point Dr|Maple Shade Ln|Orchard Bend Ct', '|');
  firsts text[] := array['Bright and move-in ready','Fresh paint, new flooring and a fully fenced backyard','Thoughtfully updated','Craftsman details throughout','Open floor plan with soaring ceilings','Tucked on a quiet cul-de-sac','Walkable to shops and restaurants','Rare find on a wooded lot','Energy-efficient new construction','Classic charm with modern updates'];
  mids text[] := array['The kitchen has quartz counters, a gas range and a big walk-in pantry.','Primary suite on the main level with a spa-like bath and two closets.','Screened porch overlooks a level backyard with mature trees.','Bonus room upstairs works as a media room, office or guest space.','Two-car garage with built-in storage and a workbench.','Hardwood floors, crown molding and a wood-burning fireplace.','Roof replaced in 2023 and HVAC in 2024.','Covered patio and an irrigation system in the front yard.'];
  lasts text[] := array['Minutes from Redstone Arsenal and Research Park.','Close to the Greenway, parks and top-rated schools.','Easy drive to downtown and the Orion Amphitheater.','Quick access to I-565 and Madison''s town center.'];
  -- name|city|zip|lat|lng|spread|price lo (K)|price hi|year lo|year hi|types|how many
  areas text[] := array[
    'Blossomwood|Huntsville|35801|34.7445|-86.5560|.006|340|760|1948|1972|house|4',
    'Twickenham|Huntsville|35801|34.7272|-86.5790|.004|520|1250|1890|1935|house|4',
    'Five Points|Huntsville|35801|34.7380|-86.5725|.004|245|465|1920|1950|house|4',
    'Downtown Huntsville|Huntsville|35801|34.7300|-86.5870|.003|160|520|2005|2022|condo|4',
    'Jones Valley|Huntsville|35802|34.6935|-86.5650|.007|380|720|1975|2008|house|4',
    'Bailey Cove|Huntsville|35802|34.6430|-86.5560|.008|290|540|1985|2010|house|4',
    'Hampton Cove|Owens Cross Roads|35763|34.6560|-86.4830|.012|360|850|1996|2025|house|5',
    'Monte Sano|Huntsville|35801|34.7430|-86.5110|.006|450|1150|1955|2018|house|4',
    'Village of Providence|Huntsville|35806|34.7590|-86.6850|.004|320|640|2004|2021|house townhouse|4',
    'Edgewater|Huntsville|35806|34.7480|-86.6990|.005|270|470|1990|2010|house|4',
    'Merrimack|Huntsville|35805|34.7160|-86.6150|.005|165|295|1925|1960|house|4',
    'Hays Farm|Huntsville|35802|34.6110|-86.5560|.006|400|760|2014|2025|house townhouse|4',
    'Town Madison|Madison|35758|34.6995|-86.7340|.004|310|560|2019|2025|townhouse condo house|4',
    'Clift Farm|Madison|35758|34.7050|-86.7220|.005|420|820|2019|2025|house|4',
    'Downtown Madison|Madison|35758|34.6990|-86.7480|.005|255|470|1950|2015|house|4',
    'Bradford Creek|Madison|35757|34.7180|-86.7660|.006|390|650|1998|2012|house|4',
    'Lake Forest|Madison|35756|34.6790|-86.7880|.006|410|720|1998|2016|house|3',
    'Harvest|Harvest|35749|34.8560|-86.7510|.015|255|520|1995|2025|house land|4',
    'Meridianville|Meridianville|35759|34.8550|-86.5720|.015|270|560|1990|2025|house land|3',
    'New Market|New Market|35761|34.9100|-86.4270|.02|190|430|1975|2024|house manufactured land|3',
    'Hazel Green|Hazel Green|35750|34.9320|-86.5720|.015|230|470|1985|2025|house|3',
    'Owens Cross Roads|Owens Cross Roads|35763|34.5880|-86.4590|.015|280|620|1980|2025|house land|3'];
  a text[]; types text[]; t text; i int := 0; n int; k text; st text; beds int; bf int; bh int; sqft int; price int; orig int;
  dom int; onm date; cdate date; cprice int; yr int; lot numeric; num int; street text; rem text; la numeric; ln numeric; r float;
  ph text[]; descs text[]; j int; today date := date '2026-12-19';
  img constant text := 'https://images.unsplash.com/photo-';
  pick text;
begin
  perform setseed(0.35801);
  delete from public.listing_media where listing_key like 'SAMPLE-%';
  delete from public.open_houses where listing_key like 'SAMPLE-%';
  foreach pick in array areas loop
    a := string_to_array(pick, '|');
    types := string_to_array(a[11], ' ');
    for n in 1..a[12]::int loop
      k := case when i < 16 then 'SAMPLE-' || (1000 + i) else 'SAMPLE-' || (3000 + i - 16) end;
      i := i + 1;
      t := case when random() < .55 then types[1] else types[1 + floor(random() * array_length(types, 1))::int] end;
      r := random();
      st := case when r < .70 then 'Active' when r < .78 then 'Coming Soon' when r < .84 then 'Pending' when r < .89 then 'Active Under Contract' else 'Closed' end;
      if t = 'land' then
        beds := null; bf := null; bh := null; sqft := null; yr := null;
        lot := round((1.2 + random() * 8)::numeric, 2);
        price := (40 + floor(random() * 140)::int) * 1000;
      else
        beds := case when t = 'condo' then 1 + floor(random() * 2)::int else (array[2,3,3,3,4,4,4,5])[1 + floor(random() * 8)::int] end;
        bf := greatest(1, least(beds - floor(random() * 2)::int, 4));
        bh := case when random() < .35 then 1 else 0 end;
        sqft := (round((beds * (430 + random() * 190) + case when t = 'house' then 300 else 0 end) / 10) * 10)::int;
        yr := a[9]::int + floor(random() * (a[10]::int - a[9]::int + 1))::int;
        lot := case when t in ('condo','townhouse') then round((.04 + random() * .05)::numeric, 2)
                    when a[2] in ('Huntsville','Madison') then round((.15 + random() * .4)::numeric, 2)
                    else round((.4 + random() * 1.8)::numeric, 2) end;
        price := (a[7]::int + floor(random() * (a[8]::int - a[7]::int))::int) * 1000;
        if price::numeric / sqft < 125 then price := (sqft * (125 + random() * 35) / 1000)::int * 1000; end if;
        if price::numeric / sqft > 380 then price := (sqft * (280 + random() * 80) / 1000)::int * 1000; end if;
      end if;
      if random() < .5 then price := price - 100; end if;
      orig := price;
      if st in ('Active','Pending','Active Under Contract') and random() < .22 then orig := price + (array[5000,10000,15000,20000])[1 + floor(random() * 4)::int]; end if;
      dom := case when st = 'Coming Soon' then 0 else (array[0,1,2,3,5,6,9,12,16,21,27,34,45,58,73])[1 + floor(random() * 15)::int] end;
      onm := case when st = 'Coming Soon' then today + (3 + floor(random() * 10)::int) else today - dom end;
      cdate := null; cprice := null;
      if st = 'Closed' then
        cdate := today - (3 + floor(random() * 58)::int);
        cprice := price - (array[0,0,2000,5000,8000])[1 + floor(random() * 5)::int];
        onm := cdate - (dom + 30);
      end if;
      num := (1 + floor(random() * 98)::int) * 10 + (array[0,1,3,5,7])[1 + floor(random() * 5)::int];
      street := streets[1 + floor(random() * array_length(streets, 1))::int];
      la := round((a[4]::numeric + (random()::numeric * 2 - 1) * a[6]::numeric), 5);
      ln := round((a[5]::numeric + (random()::numeric * 2 - 1) * a[6]::numeric), 5);
      if t = 'land' then
        rem := lot || ' acres in ' || a[1] || ' with gentle slope, road frontage and room to build your dream home. Utilities at the road. Bring your builder.';
        ph := array[land[1 + floor(random() * 3)::int]]; descs := array['Land'];
      else
        j := 1 + floor(random() * 8)::int;
        rem := firsts[1 + floor(random() * 10)::int] || ' in ' || a[1] || '. ' || mids[j] || ' ' || mids[1 + (j % 8)] || ' ' || lasts[1 + floor(random() * 4)::int];
        ph := array[ext[1 + floor(random() * 23)::int], living[1 + floor(random() * 7)::int], kitchen[1 + floor(random() * 3)::int], bed[1 + floor(random() * 4)::int], bath[1 + floor(random() * 2)::int]];
        descs := array['Front of home','Living room','Kitchen','Primary bedroom','Bathroom'];
        if random() < .5 then ph := ph || ext[1 + floor(random() * 23)::int]; descs := descs || 'Back yard'::text; end if;
      end if;
      rem := rem || ' (Sample listing for testing. Not a real home.)';
      insert into public.listings (listing_key, listing_id, source, standard_status, property_type, property_sub_type, list_price, original_list_price,
        close_price, unparsed_address, street_number, street_name, city, state_or_province, postal_code, county_or_parish, subdivision_name,
        latitude, longitude, bedrooms_total, bathrooms_total_integer, bathrooms_full, bathrooms_half, living_area, lot_size_acres, year_built,
        public_remarks, list_agent_full_name, list_office_name, list_office_phone, on_market_date, close_date, days_on_market,
        modification_timestamp, primary_photo_url, photos_count, internet_entire_listing_display_yn, internet_address_display_yn,
        internet_automated_valuation_display_yn)
      values (k, 'S' || split_part(k, '-', 2), 'sample', st, case when t = 'land' then 'Land' else 'Residential' end,
        case t when 'house' then 'Single Family Residence' when 'townhouse' then 'Townhouse' when 'condo' then 'Condominium' when 'manufactured' then 'Manufactured Home' else 'Unimproved Land' end,
        price, orig, cprice, num || ' ' || street, num::text, street, a[2], 'AL', a[3], 'Madison', a[1], la, ln, beds,
        case when bf is null then null else bf + bh end, bf, bh, sqft, lot, yr, rem, 'Sample Agent', 'Sample Realty Co.', '256-555-0199',
        onm, cdate, dom, today::timestamptz + (floor(random() * 24) || ' hours')::interval,
        img || ph[1] || '?auto=format&fit=crop&w=800&q=70', array_length(ph, 1), true, true, true)
      on conflict (listing_key) do update set listing_id = excluded.listing_id, source = excluded.source, standard_status = excluded.standard_status,
        property_type = excluded.property_type, property_sub_type = excluded.property_sub_type, list_price = excluded.list_price,
        original_list_price = excluded.original_list_price, close_price = excluded.close_price, unparsed_address = excluded.unparsed_address,
        street_number = excluded.street_number, street_name = excluded.street_name, city = excluded.city, postal_code = excluded.postal_code,
        county_or_parish = excluded.county_or_parish, subdivision_name = excluded.subdivision_name, latitude = excluded.latitude, longitude = excluded.longitude,
        bedrooms_total = excluded.bedrooms_total, bathrooms_total_integer = excluded.bathrooms_total_integer, bathrooms_full = excluded.bathrooms_full,
        bathrooms_half = excluded.bathrooms_half, living_area = excluded.living_area, lot_size_acres = excluded.lot_size_acres, year_built = excluded.year_built,
        public_remarks = excluded.public_remarks, list_agent_full_name = excluded.list_agent_full_name, list_office_name = excluded.list_office_name,
        on_market_date = excluded.on_market_date, close_date = excluded.close_date, days_on_market = excluded.days_on_market,
        modification_timestamp = excluded.modification_timestamp, primary_photo_url = excluded.primary_photo_url, photos_count = excluded.photos_count;
      for j in 1..array_length(ph, 1) loop
        insert into public.listing_media (media_key, listing_key, sort, media_url, short_description)
        values (k || '-M' || (j - 1), k, j - 1, img || ph[j] || '?auto=format&fit=crop&w=1400&q=70', descs[j]);
      end loop;
      if st = 'Active' and random() < .2 then
        insert into public.open_houses (open_house_key, listing_key, start_at, end_at, remarks)
        select k || '-OH', k, s, s + interval '2 hours', 'Sample open house'
          from (select (today + (array[1,2,7,8])[1 + floor(random() * 4)::int])::timestamp at time zone 'America/Chicago' + interval '13 hours' as s) x
        on conflict (open_house_key) do nothing;
      end if;
    end loop;
  end loop;
  -- The two homes tied to sample deals keep their addresses; give them photos too.
  update public.listings set primary_photo_url = img || ext[1] || '?auto=format&fit=crop&w=800&q=70', photos_count = 3 where listing_key = 'SAMPLE-2000';
  update public.listings set primary_photo_url = img || ext[6] || '?auto=format&fit=crop&w=800&q=70', photos_count = 3 where listing_key = 'SAMPLE-2001';
  insert into public.listing_media (media_key, listing_key, sort, media_url, short_description)
  select l || '-M' || (o - 1), l, o - 1, img || p || '?auto=format&fit=crop&w=1400&q=70', d
  from (values ('SAMPLE-2000', ext[1], kitchen[1], living[1]), ('SAMPLE-2001', ext[6], kitchen[2], living[2])) v(l, e, kk, lv),
       unnest(array[e, kk, lv], array['Front of home','Kitchen','Living room']) with ordinality u(p, d, o);
end $$;
