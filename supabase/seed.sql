-- FAKE SAMPLE DATA FOR LOCAL DEVELOPMENT ONLY.
-- Every name, price, interval and phone number here is made up. Do not load this
-- into production. Real catalog, prices and the Honda service schedule must be
-- entered by the owner in Admin -> Settings.

insert into public.app_settings (key, value, description) values
  ('showroom_name', '"SAMPLE Honda Showroom"', 'Shown in bot greetings'),
  ('showroom_address', '"123 Sample Road, Sample City"', 'Sent when a customer asks for the location'),
  ('showroom_hours', '{"mon_sat": "09:30-19:00", "sun": "closed"}', 'Opening hours'),
  ('test_ride_time_slots', '["10:00", "12:00", "15:00", "17:00"]', 'Times offered for test rides'),
  ('reminder_days_before_due', '7', 'Send a service reminder this many days before the due date'),
  ('slot_generation_days', '14', 'How many days ahead service slots are created');

insert into public.bike_models (id, name, category, specs, sort_order) values
  ('00000000-0000-0000-0000-00000000a001', 'SAMPLE Scooter 110', 'scooter',    '{"engine_cc": 110}', 1),
  ('00000000-0000-0000-0000-00000000a002', 'SAMPLE Bike 125',    'motorcycle', '{"engine_cc": 125}', 2);

insert into public.bike_variants (id, model_id, variant_name, colors, ex_showroom_price_inr, approx_on_road_price_inr, price_updated_at) values
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a001', 'STD', '{Red,Black}', 11111, 22222, now()),
  ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-00000000a001', 'DLX', '{Blue,White}', 33333, 44444, now()),
  ('00000000-0000-0000-0000-00000000b003', '00000000-0000-0000-0000-00000000a002', 'Drum', '{Black}', 55555, 66666, now());

insert into public.faqs (question, answer, category, sort_order) values
  ('SAMPLE: What are your opening hours?', 'SAMPLE answer: see showroom_hours setting.', 'general', 1),
  ('SAMPLE: Do you offer finance?', 'SAMPLE answer: our sales executive will help with finance options.', 'sales', 2);

-- Fake schedule just so the due-date logic can be exercised locally.
insert into public.service_schedule_rules (service_number, label, is_free, due_days_from_purchase, due_km) values
  (1, 'SAMPLE 1st free service', true, 30, 1000),
  (2, 'SAMPLE 2nd free service', true, 120, 4000);
insert into public.service_schedule_rules (service_number, label, is_free, is_repeating, repeat_every_days, repeat_every_km) values
  (3, 'SAMPLE paid service', false, true, 120, 4000);

-- Mon-Sat (1-6), 4 slots a day, 3 bikes each.
insert into public.service_slot_templates (weekday, start_time, capacity)
select d, t::time, 3
from generate_series(1, 6) as d
cross join unnest(array['10:00', '11:00', '14:00', '15:00']) as t;

select public.generate_service_slots(14);

-- Fake customers (conversations are created automatically by trigger).
insert into public.customers (id, phone, name, preferred_language, source, opted_in) values
  ('00000000-0000-0000-0000-00000000c001', '919999900001', 'SAMPLE Customer One', 'hinglish', 'excel_import', false),
  ('00000000-0000-0000-0000-00000000c002', '919999900002', 'SAMPLE Customer Two', 'en', 'whatsapp', true);

insert into public.customer_vehicles (id, customer_id, variant_id, registration_no, purchase_date) values
  ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001',
   '00000000-0000-0000-0000-00000000b001', 'XX00SAMPLE1', current_date - 200);

insert into public.vehicle_service_records (vehicle_id, service_date, km, service_label, source) values
  ('00000000-0000-0000-0000-00000000d001', current_date - 170, 900, 'SAMPLE 1st free service', 'excel_import');

select public.recalc_vehicle_service_due('00000000-0000-0000-0000-00000000d001');

insert into public.leads (customer_id, status, source, interested_model_id, finance_needed) values
  ('00000000-0000-0000-0000-00000000c002', 'new', 'whatsapp', '00000000-0000-0000-0000-00000000a002', true);
-- Unregistered fake phone for inbound tests: 919999900003
-- Fake Excel test inputs only. Do not insert automatically.
-- Excel phone: 919999900004
-- Excel registrations: XX00TEST01 XX00TEST02
