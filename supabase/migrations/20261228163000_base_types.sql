-- Shared helpers and enum types. Enum values must match packages/shared/src/constants.ts.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create type public.staff_role as enum ('owner', 'sales', 'service');
create type public.language_code as enum ('en', 'hi', 'hinglish');
create type public.customer_source as enum ('whatsapp', 'excel_import', 'walk_in', 'referral', 'social', 'other');
create type public.lead_source as enum ('whatsapp', 'walk_in', 'phone', 'referral', 'social', 'other');
create type public.bike_category as enum ('scooter', 'motorcycle');

create type public.lead_status as enum ('new', 'contacted', 'test_ride', 'negotiation', 'won', 'lost');
create type public.lost_reason as enum (
  'price', 'bought_other_brand', 'bought_elsewhere', 'finance_rejected', 'no_response', 'postponed', 'other'
);
create type public.lead_activity_type as enum ('note', 'call', 'status_change', 'whatsapp');
create type public.test_ride_status as enum ('requested', 'confirmed', 'completed', 'cancelled', 'no_show');

create type public.service_type as enum ('free', 'paid', 'repair', 'other');
create type public.booking_status as enum (
  'booked', 'confirmed', 'in_progress', 'ready', 'delivered', 'cancelled', 'no_show'
);
create type public.created_by_type as enum ('bot', 'staff');
create type public.service_record_source as enum ('booking', 'excel_import', 'manual');
create type public.parts_enquiry_status as enum ('new', 'checking', 'available', 'not_available', 'ordered', 'closed');
create type public.pickup_status as enum ('requested', 'confirmed', 'picked_up', 'dropped', 'cancelled');
create type public.reminder_reason as enum ('date', 'km');
create type public.reminder_status as enum ('pending', 'sent', 'failed', 'booked', 'skipped');

create type public.pause_reason as enum (
  'customer_request', 'complaint', 'finance', 'exchange', 'bot_failure', 'staff'
);
create type public.message_direction as enum ('in', 'out');
create type public.message_sender as enum ('customer', 'bot', 'staff');
create type public.message_type as enum ('text', 'button', 'list', 'image', 'template', 'other');
create type public.wa_status as enum ('sent', 'delivered', 'read', 'failed');
