-- =====================================================================
-- WB BusTime — SAMPLE data (demo only — verify & replace with real timings!)
-- Run AFTER schema.sql in the Supabase SQL Editor.
-- =====================================================================

do $$
declare
  r_bm uuid; r_kd uuid; r_db uuid; t uuid;
  s record;
begin
  -- ---- Stops ----
  insert into public.stops (name, name_bn, district, is_popular) values
    ('Bankura',        'বাঁকুড়া',        'Bankura',            true),
    ('Taldangra',      'তালডাংরা',       'Bankura',            false),
    ('Simlapal',       'সিমলাপাল',       'Bankura',            false),
    ('Pi More',        'পি মোড়',         'Bankura',            false),
    ('Sarenga',        'সারেঙ্গা',        'Bankura',            false),
    ('Goaltore',       'গোয়ালতোড়',      'Paschim Medinipur',  false),
    ('Pirakata',       'পিড়াকাটা',       'Paschim Medinipur',  false),
    ('Medinipur',      'মেদিনীপুর',       'Paschim Medinipur',  true),
    ('Kolkata (Esplanade)', 'কলকাতা (ধর্মতলা)', 'Kolkata',     true),
    ('Kolaghat',       'কোলাঘাট',        'Purba Medinipur',    false),
    ('Nandakumar',     'নন্দকুমার',       'Purba Medinipur',    false),
    ('Contai',         'কাঁথি',           'Purba Medinipur',    false),
    ('Digha',          'দীঘা',            'Purba Medinipur',    true),
    ('Durgapur',       'দুর্গাপুর',        'Paschim Bardhaman',  true),
    ('Beliatore',      'বেলিয়াতোড়',      'Bankura',            false)
  on conflict do nothing;

  -- ---- Routes ----
  insert into public.routes (code, name, name_bn, is_featured)
    values ('BNK-MDN', 'Bankura – Medinipur', 'বাঁকুড়া – মেদিনীপুর', true) returning id into r_bm;
  insert into public.routes (code, name, name_bn, is_featured)
    values ('KOL-DGH', 'Kolkata – Digha', 'কলকাতা – দীঘা', true) returning id into r_kd;
  insert into public.routes (code, name, name_bn, is_featured)
    values ('DGP-BNK', 'Durgapur – Bankura', 'দুর্গাপুর – বাঁকুড়া', false) returning id into r_db;

  -- ---- Route stops (seq, typical minutes from origin, km) ----
  insert into public.route_stops (route_id, stop_id, seq, offset_min, distance_km)
  select r_bm, st.id, v.seq, v.off, v.km
  from (values ('Bankura',1,0,0),('Taldangra',2,45,33),('Simlapal',3,65,45),('Pi More',4,80,53),
               ('Sarenga',5,100,64),('Goaltore',6,135,86),('Pirakata',7,155,98),('Medinipur',8,190,120))
       as v(name, seq, off, km)
  join public.stops st on st.name = v.name;

  insert into public.route_stops (route_id, stop_id, seq, offset_min, distance_km)
  select r_kd, st.id, v.seq, v.off, v.km
  from (values ('Kolkata (Esplanade)',1,0,0),('Kolaghat',2,90,70),('Nandakumar',3,140,110),
               ('Contai',4,200,150),('Digha',5,250,185)) as v(name, seq, off, km)
  join public.stops st on st.name = v.name;

  insert into public.route_stops (route_id, stop_id, seq, offset_min, distance_km)
  select r_db, st.id, v.seq, v.off, v.km
  from (values ('Durgapur',1,0,0),('Beliatore',2,40,25),('Bankura',3,80,50)) as v(name, seq, off, km)
  join public.stops st on st.name = v.name;

  -- ---- Trips: (route, bus name, type, start "HH:MI", reverse?) ----
  for s in
    select * from (values
      (r_bm, 'Maa Tara',        'ordinary',  '05:30', false),
      (r_bm, 'Joy Baba Loknath','express',   '07:15', false),
      (r_bm, 'SBSTC',           'govt',      '09:00', false),
      (r_bm, 'Shyam Sundar',    'ordinary',  '11:40', false),
      (r_bm, 'Bhai Bhai',       'express',   '14:20', false),
      (r_bm, 'Maa Manasa',      'ordinary',  '17:00', false),
      (r_bm, 'Maa Tara',        'ordinary',  '06:00', true),
      (r_bm, 'SBSTC',           'govt',      '10:30', true),
      (r_bm, 'Bhai Bhai',       'express',   '13:00', true),
      (r_bm, 'Joy Baba Loknath','express',   '16:45', true),
      (r_kd, 'SBSTC Volvo',     'ac',        '06:30', false),
      (r_kd, 'CSTC',            'govt',      '08:00', false),
      (r_kd, 'Digha Express',   'express',   '10:15', false),
      (r_kd, 'SBSTC Volvo',     'ac',        '15:30', true),
      (r_kd, 'Digha Express',   'express',   '17:00', true),
      (r_db, 'Durgapur Express','express',   '07:00', false),
      (r_db, 'SBSTC',           'govt',      '12:00', false),
      (r_db, 'Durgapur Express','express',   '09:30', true),
      (r_db, 'SBSTC',           'govt',      '15:00', true)
    ) as x(route_id, bus_name, bus_type, start_time, rev)
  loop
    insert into public.trips (route_id, bus_name, bus_type, direction)
      values (s.route_id, s.bus_name, s.bus_type, case when s.rev then 'down' else 'up' end)
      returning id into t;
    perform public.generate_trip_stops(
      t,
      split_part(s.start_time,':',1)::int * 60 + split_part(s.start_time,':',2)::int,
      s.rev);
  end loop;

  update public.app_config set
    announcement_active = true,
    announcement    = 'Sample timings shown. Report wrong timings from the bus page.',
    announcement_bn = 'নমুনা সময়সূচি দেখানো হচ্ছে। ভুল সময় দেখলে বাসের পেজ থেকে জানান।',
    share_text      = 'West Bengal-এর সব বাসের সময়সূচি এক অ্যাপে! Download WB BusTime:'
  where id = 1;
end $$;
