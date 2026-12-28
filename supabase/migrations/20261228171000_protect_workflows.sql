-- Set explicit privileges even on projects without automatic Data API grants.
do $$
declare t text;
begin
  foreach t in array array[
    'staff_profiles','bike_models','bike_variants','offers','faqs','service_schedule_rules',
    'app_settings','customers','customer_vehicles','leads','lead_activities','test_rides',
    'sales','service_slot_templates','showroom_holidays','service_slots','service_bookings',
    'vehicle_service_records','parts_enquiries','pickup_drop_requests','service_reminders',
    'conversations','messages','chat_sessions'
  ] loop
    execute format('revoke all on public.%I from public, anon, authenticated, service_role',t);
    execute format('grant select, insert, update on public.%I to authenticated, service_role',t);
  end loop;
end;
$$;
grant delete on public.offers, public.faqs, public.service_schedule_rules,
  public.app_settings, public.service_slot_templates, public.showroom_holidays
  to authenticated, service_role;
grant delete on public.chat_sessions to service_role;
-- Restrict staff details and retain catalog history.
alter policy staff_profiles_select on public.staff_profiles
using (public.has_any_role('{owner}') or
       (id = auth.uid() and public.has_any_role('{sales,service}')));
drop policy bike_models_delete on public.bike_models;
drop policy bike_variants_delete on public.bike_variants;
revoke delete on public.bike_models, public.bike_variants from authenticated, service_role;

-- Claim a message before creating a customer. Temporary IDs cannot survive
-- commit unless both foreign keys resolve to the same customer's conversation.
alter table public.conversations add unique (id, customer_id);
alter table public.messages
  alter constraint messages_customer_id_fkey deferrable initially deferred,
  drop constraint messages_conversation_id_fkey,
  add foreign key (conversation_id, customer_id)
    references public.conversations(id, customer_id) deferrable initially deferred,
  add constraint inbound_id_required check
    (direction <> 'in' or nullif(btrim(wa_message_id), '') is not null);

create function public.accept_inbound_message(
  p_wa_message_id text, p_phone text, p_type public.message_type,
  p_received_at timestamptz, p_body text default null, p_payload jsonb default null
) returns uuid language plpgsql set search_path = '' as $$
declare
  v_message uuid;
  v_customer uuid;
  v_conversation uuid;
begin
  if p_received_at is null or p_received_at > clock_timestamp() then
    raise exception 'INVALID_INBOUND_TIME';
  end if;
  insert into public.messages
    (wa_message_id, customer_id, conversation_id, direction, sender, type, body, payload)
  values (p_wa_message_id, gen_random_uuid(), gen_random_uuid(), 'in', 'customer',
          p_type, p_body, p_payload)
  on conflict (wa_message_id) do nothing returning id into v_message;
  if not found then return null; end if;

  insert into public.customers(phone, source, last_inbound_at)
    values (p_phone, 'whatsapp', p_received_at)
    on conflict (phone) do nothing returning id into v_customer;
  if found then
    insert into public.leads(customer_id, source) values (v_customer, 'whatsapp');
  else
    update public.customers set last_inbound_at = greatest(last_inbound_at, p_received_at)
      where phone = p_phone returning id into strict v_customer;
  end if;
  update public.conversations set last_message_at = greatest(last_message_at, p_received_at),
    unread_count = unread_count + 1
    where customer_id = v_customer returning id into strict v_conversation;
  update public.messages set customer_id = v_customer, conversation_id = v_conversation
    where id = v_message;
  return v_message;
end;
$$;
revoke execute on function public.accept_inbound_message from public, anon, authenticated;
grant execute on function public.accept_inbound_message to service_role;

-- Keep sale ownership consistent even if the linked lead or vehicle is edited.
alter table public.leads add unique (id, customer_id);
alter table public.customer_vehicles add unique (id, customer_id);
alter table public.sales
  drop constraint sales_lead_id_fkey,
  drop constraint sales_vehicle_id_fkey,
  add foreign key (lead_id, customer_id) references public.leads(id, customer_id),
  add foreign key (vehicle_id, customer_id) references public.customer_vehicles(id, customer_id);
alter table public.service_bookings
  drop constraint service_bookings_vehicle_id_fkey,
  add foreign key (vehicle_id, customer_id) references public.customer_vehicles(id, customer_id);

-- Protected operations run through checked RPCs. Preserve ordinary advisor edits.
revoke insert, update, delete on public.sales, public.service_slots, public.service_bookings
  from public, anon, authenticated, service_role;
grant update (color, engine_no, registration_no, delivery_date, sold_by)
  on public.sales to authenticated, service_role;
grant update (customer_complaint, external_job_card_no, handled_by, pickup_drop, status)
  on public.service_bookings to authenticated, service_role;

create function public.guard_booking_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status and
     (old.status in ('cancelled','delivered','no_show') or
      (new.status in ('booked','cancelled','delivered') and
       current_user <> pg_get_userbyid((select relowner from pg_class where oid = tg_relid)))) then
    raise exception 'USE_BOOKING_RPC';
  end if;
  return new;
end;
$$;
create trigger protect_booking_status before update of status on public.service_bookings
for each row execute function public.guard_booking_status();

create or replace function public.generate_service_slots(p_days integer default 14)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_count integer;
begin
  if not (public.is_service_role() or public.has_any_role('{owner,service}')
          or (session_user = 'postgres' and current_setting('role') = 'none')) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_days is null or p_days < 1 or p_days > 60 then
    raise exception 'INVALID_DAYS' using errcode = '22023';
  end if;

  insert into public.service_slots (slot_date, start_time, capacity)
  select v_today + g.n, t.start_time, t.capacity
  from generate_series(0, p_days - 1) as g (n)
  join public.service_slot_templates t
    on t.weekday = extract(dow from v_today + g.n)::smallint
   and t.is_active
  where not exists (
    select 1 from public.showroom_holidays h where h.holiday_date = v_today + g.n
  )
  on conflict (slot_date, start_time) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.book_service_slot(
  p_customer_id uuid,
  p_vehicle_id uuid,
  p_slot_id uuid,
  p_service_type public.service_type,
  p_complaint text default null,
  p_created_by public.created_by_type default 'bot',
  p_pickup_drop boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slot public.service_slots%rowtype;
  v_booking_id uuid;
begin
  if not (public.is_service_role() or public.has_any_role('{owner,service}')
          or (session_user = 'postgres' and current_setting('role') = 'none')) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  select * into v_slot from public.service_slots where id = p_slot_id for update;

  if not found then
    raise exception 'SLOT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if ((v_slot.slot_date + v_slot.start_time) at time zone 'Asia/Kolkata') < now() then
    raise exception 'SLOT_IN_PAST' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.showroom_holidays h where h.holiday_date = v_slot.slot_date) then
    raise exception 'SLOT_ON_HOLIDAY' using errcode = 'P0001';
  end if;
  if v_slot.booked_count >= v_slot.capacity then
    raise exception 'SLOT_FULL' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.customer_vehicles cv
    where cv.id = p_vehicle_id and cv.customer_id = p_customer_id and cv.is_active
  ) then
    raise exception 'VEHICLE_NOT_OWNED' using errcode = 'P0001';
  end if;

  -- The partial unique index raises unique_violation if this bike already has an open booking.
  insert into public.service_bookings (
    customer_id, vehicle_id, slot_id, service_type, customer_complaint, created_by, pickup_drop
  )
  values (
    p_customer_id, p_vehicle_id, p_slot_id, p_service_type, p_complaint, p_created_by, p_pickup_drop
  )
  returning id into v_booking_id;

  update public.service_slots set booked_count = booked_count + 1 where id = p_slot_id;

  return v_booking_id;
end;
$$;

create or replace function public.cancel_service_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.service_bookings%rowtype;
begin
  if not (public.is_service_role() or public.has_any_role('{owner,service}')
          or (session_user = 'postgres' and current_setting('role') = 'none')) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  select * into v_booking from public.service_bookings where id = p_booking_id for update;

  if not found then
    raise exception 'BOOKING_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_booking.status not in ('booked', 'confirmed') then
    raise exception 'BOOKING_NOT_CANCELLABLE' using errcode = 'P0001';
  end if;

  perform 1 from public.service_slots where id = v_booking.slot_id for update;

  update public.service_bookings
  set status = 'cancelled', cancelled_at = now()
  where id = p_booking_id;

  update public.service_slots
  set booked_count = booked_count - 1
  where id = v_booking.slot_id;
end;
$$;

create or replace function public.record_service_delivery(
  p_booking_id uuid,
  p_km integer,
  p_service_label text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.service_bookings%rowtype;
begin
  if not (public.is_service_role() or public.has_any_role('{owner,service}')
          or (session_user = 'postgres' and current_setting('role') = 'none')) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_km is null or p_km < 0 then
    raise exception 'INVALID_KM' using errcode = '22023';
  end if;

  select * into v_booking from public.service_bookings where id = p_booking_id for update;
  if not found then
    raise exception 'BOOKING_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_booking.status in ('delivered', 'cancelled', 'no_show') then
    raise exception 'BOOKING_CLOSED' using errcode = 'P0001';
  end if;

  update public.service_bookings
  set status = 'delivered', km_at_service = p_km, delivered_at = now()
  where id = p_booking_id;

  insert into public.vehicle_service_records (
    vehicle_id, service_date, km, service_label, is_scheduled_service, source, booking_id, external_job_card_no
  )
  values (
    v_booking.vehicle_id,
    (now() at time zone 'Asia/Kolkata')::date,
    p_km,
    p_service_label,
    v_booking.service_type in ('free', 'paid'),
    'booking',
    p_booking_id,
    v_booking.external_job_card_no
  );

  perform public.recalc_vehicle_service_due(v_booking.vehicle_id);
end;
$$;


