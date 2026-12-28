-- Core tables. See docs/schema.md for the reasoning behind each table.
-- Business records use soft delete (is_active / deleted_at); there are no cascading deletes on them.

-- ---------------------------------------------------------------------------
-- Staff
-- ---------------------------------------------------------------------------

-- id is the Supabase Auth user id (the one exception to gen_random_uuid()).
create table public.staff_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  phone text check (phone ~ '^91[6-9][0-9]{9}$'),
  role public.staff_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Catalog & settings (edited by the owner in Admin -> Settings)
-- ---------------------------------------------------------------------------

create table public.bike_models (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category public.bike_category not null,
  specs jsonb not null default '{}'::jsonb,
  image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Prices are nullable so a variant can be listed before its price is entered;
-- the bot must then say "price on request" instead of guessing.
create table public.bike_variants (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references public.bike_models (id),
  variant_name text not null,
  colors text[] not null default '{}',
  ex_showroom_price_inr integer check (ex_showroom_price_inr > 0),
  approx_on_road_price_inr integer check (approx_on_road_price_inr > 0),
  price_updated_at timestamptz,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (model_id, variant_name),
  check (approx_on_road_price_inr is null or ex_showroom_price_inr is null
         or approx_on_road_price_inr >= ex_showroom_price_inr)
);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  model_id uuid references public.bike_models (id),     -- null = applies to all models
  variant_id uuid references public.bike_variants (id), -- null = all variants of the model
  valid_from date not null,
  valid_to date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (valid_to >= valid_from)
);

create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  category text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Honda service schedule, entered by the owner. Fixed early services use the
-- due_* columns (counted from purchase); the repeating paid service uses repeat_*.
-- category null = applies to all bikes.
create table public.service_schedule_rules (
  id uuid primary key default gen_random_uuid(),
  category public.bike_category,
  service_number integer not null check (service_number > 0),
  label text not null,
  is_free boolean not null default false,
  due_days_from_purchase integer check (due_days_from_purchase > 0),
  due_km integer check (due_km > 0),
  is_repeating boolean not null default false,
  repeat_every_days integer check (repeat_every_days > 0),
  repeat_every_km integer check (repeat_every_km > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (category, service_number),
  check (
    (is_repeating and repeat_every_days is not null and repeat_every_km is not null)
    or (not is_repeating and (due_days_from_purchase is not null or due_km is not null))
  )
);

create table public.app_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^91[6-9][0-9]{9}$'),
  name text,
  preferred_language public.language_code not null default 'en',
  area text,
  city text,
  address text,
  source public.customer_source not null,
  opted_in boolean not null default false,
  opted_in_at timestamptz,
  opted_out_at timestamptz,
  last_inbound_at timestamptz,
  notes text,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.customer_vehicles (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id),
  variant_id uuid references public.bike_variants (id),
  model_name_text text, -- raw model name from Excel or chat when no variant match
  registration_no text unique check (registration_no = upper(registration_no)),
  chassis_no text unique check (chassis_no = upper(chassis_no)),
  purchase_date date,
  last_service_date date,
  last_service_km integer check (last_service_km >= 0),
  services_done_count integer not null default 0 check (services_done_count >= 0),
  reported_km integer check (reported_km >= 0),
  reported_km_at timestamptz,
  avg_km_per_day numeric(6, 1) check (avg_km_per_day >= 0),
  next_service_due_date date,
  next_service_due_km integer check (next_service_due_km >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (variant_id is not null or model_name_text is not null)
);

-- ---------------------------------------------------------------------------
-- Sales
-- ---------------------------------------------------------------------------

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id),
  status public.lead_status not null default 'new',
  source public.lead_source not null,
  interested_model_id uuid references public.bike_models (id),
  interested_variant_id uuid references public.bike_variants (id),
  preferred_color text,
  budget_inr integer check (budget_inr > 0),
  finance_needed boolean not null default false,
  finance_notes text,
  exchange_needed boolean not null default false,
  exchange_details jsonb, -- { "model": text, "year": int, "km": int }
  assigned_to uuid references public.staff_profiles (id),
  next_follow_up_at timestamptz,
  lost_reason public.lost_reason,
  lost_note text,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'lost' or lost_reason is not null)
);

create table public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id),
  staff_id uuid references public.staff_profiles (id), -- null = done by the bot
  type public.lead_activity_type not null,
  note text,
  created_at timestamptz not null default now()
);

create table public.test_rides (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id),
  customer_id uuid not null references public.customers (id),
  model_id uuid not null references public.bike_models (id),
  variant_id uuid references public.bike_variants (id),
  ride_date date not null,
  time_slot time not null,
  status public.test_ride_status not null default 'requested',
  assigned_to uuid references public.staff_profiles (id),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Billing happens in the showroom's other software; staff only type these few details.
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid unique references public.leads (id), -- null for walk-in sales without a lead
  customer_id uuid not null references public.customers (id),
  variant_id uuid not null references public.bike_variants (id),
  vehicle_id uuid not null unique references public.customer_vehicles (id),
  color text,
  chassis_no text not null unique check (chassis_no = upper(chassis_no)),
  engine_no text,
  registration_no text check (registration_no = upper(registration_no)),
  sale_date date not null,
  delivery_date date,
  sold_by uuid references public.staff_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Service
-- ---------------------------------------------------------------------------

create table public.service_slot_templates (
  id uuid primary key default gen_random_uuid(),
  weekday smallint not null check (weekday between 0 and 6), -- 0 = Sunday
  start_time time not null,
  capacity integer not null check (capacity > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (weekday, start_time)
);

create table public.showroom_holidays (
  id uuid primary key default gen_random_uuid(),
  holiday_date date not null unique,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Generated from templates by generate_service_slots(); booked_count is only
-- changed by book_service_slot() / cancel_service_booking().
create table public.service_slots (
  id uuid primary key default gen_random_uuid(),
  slot_date date not null,
  start_time time not null,
  capacity integer not null check (capacity >= 0),
  booked_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slot_date, start_time),
  check (booked_count between 0 and capacity)
);

create table public.service_bookings (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id),
  vehicle_id uuid not null references public.customer_vehicles (id),
  slot_id uuid not null references public.service_slots (id),
  service_type public.service_type not null,
  customer_complaint text,
  status public.booking_status not null default 'booked',
  external_job_card_no text, -- job card number from the showroom's other software
  km_at_service integer check (km_at_service >= 0),
  delivered_at timestamptz,
  cancelled_at timestamptz,
  created_by public.created_by_type not null,
  pickup_drop boolean not null default false,
  handled_by uuid references public.staff_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A bike can only have one open booking at a time.
create unique index service_bookings_one_open_per_vehicle
  on public.service_bookings (vehicle_id)
  where status in ('booked', 'confirmed', 'in_progress', 'ready');

-- Past services. Job cards live in the other software, so this holds only what
-- reminders need: date and km (entered by the advisor or imported from Excel).
create table public.vehicle_service_records (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.customer_vehicles (id),
  service_date date not null,
  km integer check (km >= 0),
  service_label text,
  is_scheduled_service boolean not null default true, -- false for repairs, so they don't count in the schedule
  source public.service_record_source not null,
  booking_id uuid unique references public.service_bookings (id),
  external_job_card_no text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.parts_enquiries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id),
  vehicle_id uuid references public.customer_vehicles (id),
  bike_model_text text,
  part_name text not null,
  photo_media_id text,
  status public.parts_enquiry_status not null default 'new',
  staff_reply text,
  handled_by uuid references public.staff_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pickup_drop_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.service_bookings (id),
  customer_id uuid not null references public.customers (id),
  address text not null,
  preferred_time text, -- free text from the customer, e.g. "morning 9-10"
  status public.pickup_status not null default 'requested',
  handled_by uuid references public.staff_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.service_reminders (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.customer_vehicles (id),
  customer_id uuid not null references public.customers (id),
  due_date date not null,
  due_km integer check (due_km >= 0),
  reason public.reminder_reason not null,
  template_name text,
  status public.reminder_status not null default 'pending',
  sent_at timestamptz,
  wa_message_id text,
  error text,
  booking_id uuid references public.service_bookings (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vehicle_id, due_date)
);

-- ---------------------------------------------------------------------------
-- Chat
-- ---------------------------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null unique references public.customers (id),
  bot_paused boolean not null default false,
  paused_reason public.pause_reason,
  paused_by uuid references public.staff_profiles (id),
  paused_at timestamptz,
  assigned_to uuid references public.staff_profiles (id),
  last_message_at timestamptz,
  unread_count integer not null default 0 check (unread_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not bot_paused or paused_reason is not null)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id),
  customer_id uuid not null references public.customers (id),
  direction public.message_direction not null,
  sender public.message_sender not null,
  staff_id uuid references public.staff_profiles (id),
  type public.message_type not null,
  body text,
  payload jsonb,
  wa_message_id text unique, -- de-duplication key for inbound webhooks
  wa_status public.wa_status,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender <> 'staff' or staff_id is not null)
);

create table public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null unique references public.customers (id),
  flow text,
  step text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'staff_profiles', 'bike_models', 'bike_variants', 'offers', 'faqs', 'service_schedule_rules',
    'app_settings', 'customers', 'customer_vehicles', 'leads', 'test_rides', 'sales',
    'service_slot_templates', 'showroom_holidays', 'service_slots', 'service_bookings',
    'vehicle_service_records', 'parts_enquiries', 'pickup_drop_requests', 'service_reminders',
    'conversations', 'messages', 'chat_sessions'
  ]
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Indexes (foreign keys + common filters)
-- ---------------------------------------------------------------------------

create index customers_last_inbound_at_idx on public.customers (last_inbound_at);
create index customers_is_active_idx on public.customers (is_active);

create index bike_variants_model_id_idx on public.bike_variants (model_id);
create index offers_model_id_idx on public.offers (model_id);
create index offers_variant_id_idx on public.offers (variant_id);
create index offers_valid_idx on public.offers (is_active, valid_from, valid_to);

create index customer_vehicles_customer_id_idx on public.customer_vehicles (customer_id);
create index customer_vehicles_variant_id_idx on public.customer_vehicles (variant_id);
create index customer_vehicles_next_due_date_idx on public.customer_vehicles (next_service_due_date)
  where is_active;

create index leads_customer_id_idx on public.leads (customer_id);
create index leads_status_follow_up_idx on public.leads (status, next_follow_up_at);
create index leads_assigned_to_idx on public.leads (assigned_to);
create index leads_created_at_idx on public.leads (created_at);
create index leads_interested_model_id_idx on public.leads (interested_model_id);
create index leads_interested_variant_id_idx on public.leads (interested_variant_id);
-- The bot attaches new enquiries to the customer's single open lead.
create unique index leads_one_open_per_customer on public.leads (customer_id)
  where status not in ('won', 'lost') and deleted_at is null;

create index lead_activities_lead_id_idx on public.lead_activities (lead_id, created_at);
create index lead_activities_staff_id_idx on public.lead_activities (staff_id);

create index test_rides_lead_id_idx on public.test_rides (lead_id);
create index test_rides_customer_id_idx on public.test_rides (customer_id);
create index test_rides_model_id_idx on public.test_rides (model_id);
create index test_rides_variant_id_idx on public.test_rides (variant_id);
create index test_rides_date_status_idx on public.test_rides (ride_date, status);
create index test_rides_assigned_to_idx on public.test_rides (assigned_to);

create index sales_customer_id_idx on public.sales (customer_id);
create index sales_variant_id_idx on public.sales (variant_id);
create index sales_sale_date_idx on public.sales (sale_date);
create index sales_sold_by_idx on public.sales (sold_by);

create index service_slots_date_idx on public.service_slots (slot_date);

create index service_bookings_customer_id_idx on public.service_bookings (customer_id);
create index service_bookings_vehicle_id_idx on public.service_bookings (vehicle_id);
create index service_bookings_slot_id_idx on public.service_bookings (slot_id);
create index service_bookings_status_idx on public.service_bookings (status);
create index service_bookings_handled_by_idx on public.service_bookings (handled_by);

create index vehicle_service_records_vehicle_idx on public.vehicle_service_records (vehicle_id, service_date);

create index parts_enquiries_customer_id_idx on public.parts_enquiries (customer_id);
create index parts_enquiries_vehicle_id_idx on public.parts_enquiries (vehicle_id);
create index parts_enquiries_status_idx on public.parts_enquiries (status, created_at);
create index parts_enquiries_handled_by_idx on public.parts_enquiries (handled_by);

create index pickup_drop_requests_customer_id_idx on public.pickup_drop_requests (customer_id);
create index pickup_drop_requests_status_idx on public.pickup_drop_requests (status);
create index pickup_drop_requests_handled_by_idx on public.pickup_drop_requests (handled_by);

create index service_reminders_customer_id_idx on public.service_reminders (customer_id);
create index service_reminders_booking_id_idx on public.service_reminders (booking_id);
create index service_reminders_status_due_idx on public.service_reminders (status, due_date);

create index conversations_bot_paused_idx on public.conversations (bot_paused) where bot_paused;
create index conversations_assigned_to_idx on public.conversations (assigned_to);
create index conversations_paused_by_idx on public.conversations (paused_by);
create index conversations_last_message_at_idx on public.conversations (last_message_at desc);

create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index messages_customer_id_idx on public.messages (customer_id);
create index messages_staff_id_idx on public.messages (staff_id);
