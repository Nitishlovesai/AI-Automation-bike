-- Database functions: role helpers, integrity triggers and the RPCs the bot/admin call.
-- All functions use search_path = '' and fully-qualified names so they can't be hijacked.

-- ---------------------------------------------------------------------------
-- Role helpers (used by RLS policies and RPCs)
-- ---------------------------------------------------------------------------

-- security definer so policies on staff_profiles don't recurse into themselves.
create or replace function public.has_any_role(p_roles public.staff_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_profiles sp
    where sp.id = auth.uid()
      and sp.is_active
      and sp.role = any (p_roles)
  );
$$;

-- True when the call comes from the bot (service-role key).
create or replace function public.is_service_role()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role';
$$;

-- ---------------------------------------------------------------------------
-- Integrity triggers
-- ---------------------------------------------------------------------------

-- Every customer gets exactly one conversation, so the inbox never misses anyone.
create or replace function public.create_conversation_for_customer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.conversations (customer_id) values (new.id)
  on conflict (customer_id) do nothing;
  return new;
end;
$$;

create trigger customers_create_conversation
after insert on public.customers
for each row execute function public.create_conversation_for_customer();

-- Business rule: a lead can only be "won" when a sale is linked to it.
create or replace function public.enforce_lead_won_has_sale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'won' and not exists (select 1 from public.sales s where s.lead_id = new.id) then
    raise exception 'LEAD_WON_REQUIRES_SALE' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger leads_enforce_won_has_sale
before insert or update of status on public.leads
for each row execute function public.enforce_lead_won_has_sale();

-- ---------------------------------------------------------------------------
-- Service slots
-- ---------------------------------------------------------------------------

-- Creates bookable slots for the next p_days days from the weekly templates,
-- skipping holidays. Safe to run many times (existing slots are left alone).
create or replace function public.generate_service_slots(p_days integer default 14)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_count integer;
begin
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

-- Books a slot without double booking: the slot row is locked for the whole
-- transaction, so two customers can't both take the last place.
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
set search_path = ''
as $$
declare
  v_slot public.service_slots%rowtype;
  v_booking_id uuid;
begin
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
set search_path = ''
as $$
declare
  v_booking public.service_bookings%rowtype;
begin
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

-- ---------------------------------------------------------------------------
-- Service due date / km
-- ---------------------------------------------------------------------------

-- Recalculates last service, average km/day and the next due date + km for one bike.
-- Rule: the service is due when the date OR the km limit comes first, so the stored
-- next_service_due_date is the earlier of the schedule date and the date the bike
-- is expected to reach the km limit (from its average km/day).
create or replace function public.recalc_vehicle_service_due(p_vehicle_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_vehicle public.customer_vehicles%rowtype;
  v_category public.bike_category;
  v_done integer;
  v_last_date date;
  v_last_km integer;
  v_first_date date;
  v_first_km integer;
  v_latest_date date;
  v_latest_km integer;
  v_avg numeric;
  v_rule public.service_schedule_rules%rowtype;
  v_due_date date;
  v_due_km integer;
  v_km_date date;
begin
  select * into v_vehicle from public.customer_vehicles where id = p_vehicle_id for update;
  if not found then
    raise exception 'VEHICLE_NOT_FOUND' using errcode = 'P0002';
  end if;

  select m.category into v_category
  from public.bike_variants bv
  join public.bike_models m on m.id = bv.model_id
  where bv.id = v_vehicle.variant_id;

  -- Last scheduled service (repairs don't reset the service schedule).
  select count(*) into v_done
  from public.vehicle_service_records r
  where r.vehicle_id = p_vehicle_id and r.is_scheduled_service;

  select r.service_date, r.km into v_last_date, v_last_km
  from public.vehicle_service_records r
  where r.vehicle_id = p_vehicle_id and r.is_scheduled_service
  order by r.service_date desc, r.created_at desc
  limit 1;

  -- All known odometer readings: purchase (0 km), every service/repair, customer-reported km.
  with pts (d, km) as (
    select v_vehicle.purchase_date, 0
    where v_vehicle.purchase_date is not null
    union all
    select r.service_date, r.km
    from public.vehicle_service_records r
    where r.vehicle_id = p_vehicle_id and r.km is not null
    union all
    select (v_vehicle.reported_km_at at time zone 'Asia/Kolkata')::date, v_vehicle.reported_km
    where v_vehicle.reported_km is not null and v_vehicle.reported_km_at is not null
  )
  select
    (array_agg(d order by d, km))[1],
    (array_agg(km order by d, km))[1],
    (array_agg(d order by d desc, km desc))[1],
    (array_agg(km order by d desc, km desc))[1]
  into v_first_date, v_first_km, v_latest_date, v_latest_km
  from pts;

  -- Need at least a week of data for a meaningful average.
  if v_latest_date - v_first_date >= 7 and v_latest_km > v_first_km then
    v_avg := least(round((v_latest_km - v_first_km)::numeric / (v_latest_date - v_first_date), 1), 9999.9);
  else
    v_avg := null;
  end if;

  -- Next fixed service in the schedule. Imported bikes may have missing history, so
  -- fixed services that fall before the last known service are treated as done.
  select * into v_rule
  from public.service_schedule_rules sr
  where sr.is_active
    and not sr.is_repeating
    and sr.service_number > v_done
    and (sr.category = v_category or sr.category is null)
    and (
      v_last_date is null
      or v_vehicle.purchase_date is null
      or sr.due_days_from_purchase is null
      or v_vehicle.purchase_date + sr.due_days_from_purchase > v_last_date
    )
  order by sr.service_number, (sr.category is null)
  limit 1;

  if found then
    v_due_date := v_vehicle.purchase_date + v_rule.due_days_from_purchase;
    v_due_km := v_rule.due_km;
  else
    select * into v_rule
    from public.service_schedule_rules sr
    where sr.is_active
      and sr.is_repeating
      and (sr.category = v_category or sr.category is null)
    order by (sr.category is null)
    limit 1;

    if found then
      v_due_date := coalesce(v_last_date, v_vehicle.purchase_date) + v_rule.repeat_every_days;
      v_due_km := v_last_km + v_rule.repeat_every_km;
    else
      v_due_date := null;
      v_due_km := null;
    end if;
  end if;

  -- Date on which the bike is expected to hit the km limit.
  v_km_date := null;
  if v_due_km is not null and v_latest_km is not null then
    if v_latest_km >= v_due_km then
      v_km_date := v_latest_date;
    elsif v_avg is not null and v_avg > 0 then
      v_km_date := v_latest_date + ceil((v_due_km - v_latest_km) / v_avg)::integer;
    end if;
  end if;

  update public.customer_vehicles
  set last_service_date = v_last_date,
      last_service_km = v_last_km,
      services_done_count = v_done,
      avg_km_per_day = v_avg,
      next_service_due_date = least(v_due_date, v_km_date),
      next_service_due_km = v_due_km
  where id = p_vehicle_id;
end;
$$;

-- Called from admin when the advisor marks a bike delivered and types the km reading.
create or replace function public.record_service_delivery(
  p_booking_id uuid,
  p_km integer,
  p_service_label text default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_booking public.service_bookings%rowtype;
begin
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

-- Called by the bot when a customer tells us their current km.
create or replace function public.report_vehicle_km(p_vehicle_id uuid, p_km integer)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_km is null or p_km < 0 then
    raise exception 'INVALID_KM' using errcode = '22023';
  end if;

  update public.customer_vehicles
  set reported_km = p_km, reported_km_at = now()
  where id = p_vehicle_id;

  if not found then
    raise exception 'VEHICLE_NOT_FOUND' using errcode = 'P0002';
  end if;

  perform public.recalc_vehicle_service_due(p_vehicle_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Sales
-- ---------------------------------------------------------------------------

-- Records a sale in one transaction: creates the customer's vehicle (which feeds
-- service reminders), links the sale and marks the lead won.
-- security definer because sales staff can't write customer_vehicles directly;
-- the role check below keeps it limited to owner/sales and the bot.
create or replace function public.record_sale(
  p_customer_id uuid,
  p_variant_id uuid,
  p_chassis_no text,
  p_sale_date date,
  p_lead_id uuid default null,
  p_color text default null,
  p_engine_no text default null,
  p_registration_no text default null,
  p_delivery_date date default null,
  p_sold_by uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads%rowtype;
  v_vehicle_id uuid;
  v_sale_id uuid;
  v_reg text := upper(nullif(regexp_replace(coalesce(p_registration_no, ''), '\s', '', 'g'), ''));
  v_chassis text := upper(nullif(regexp_replace(coalesce(p_chassis_no, ''), '\s', '', 'g'), ''));
begin
  if not (public.is_service_role() or public.has_any_role(array['owner', 'sales']::public.staff_role[])) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if v_chassis is null then
    raise exception 'CHASSIS_REQUIRED' using errcode = '22023';
  end if;

  if p_lead_id is not null then
    select * into v_lead from public.leads where id = p_lead_id for update;
    if not found then
      raise exception 'LEAD_NOT_FOUND' using errcode = 'P0002';
    end if;
    if v_lead.customer_id <> p_customer_id then
      raise exception 'LEAD_CUSTOMER_MISMATCH' using errcode = 'P0001';
    end if;
    if v_lead.status = 'won' then
      raise exception 'LEAD_ALREADY_WON' using errcode = 'P0001';
    end if;
  end if;

  insert into public.customer_vehicles (customer_id, variant_id, registration_no, chassis_no, purchase_date)
  values (p_customer_id, p_variant_id, v_reg, v_chassis, coalesce(p_delivery_date, p_sale_date))
  returning id into v_vehicle_id;

  insert into public.sales (
    lead_id, customer_id, variant_id, vehicle_id, color, chassis_no, engine_no,
    registration_no, sale_date, delivery_date, sold_by
  )
  values (
    p_lead_id, p_customer_id, p_variant_id, v_vehicle_id, p_color, v_chassis, p_engine_no,
    v_reg, p_sale_date, p_delivery_date, coalesce(p_sold_by, auth.uid())
  )
  returning id into v_sale_id;

  if p_lead_id is not null then
    update public.leads
    set status = 'won', lost_reason = null, lost_note = null
    where id = p_lead_id;

    insert into public.lead_activities (lead_id, staff_id, type, note)
    values (p_lead_id, auth.uid(), 'status_change', 'Lead won: sale recorded');
  end if;

  perform public.recalc_vehicle_service_due(v_vehicle_id);

  return v_sale_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Execute permissions: never callable by anonymous users.
-- ---------------------------------------------------------------------------

revoke execute on function public.has_any_role(public.staff_role[]) from public, anon;
revoke execute on function public.is_service_role() from public, anon;
revoke execute on function public.generate_service_slots(integer) from public, anon;
revoke execute on function public.book_service_slot(uuid, uuid, uuid, public.service_type, text, public.created_by_type, boolean) from public, anon;
revoke execute on function public.cancel_service_booking(uuid) from public, anon;
revoke execute on function public.recalc_vehicle_service_due(uuid) from public, anon;
revoke execute on function public.record_service_delivery(uuid, integer, text) from public, anon;
revoke execute on function public.report_vehicle_km(uuid, integer) from public, anon;
revoke execute on function public.record_sale(uuid, uuid, text, date, uuid, text, text, text, date, uuid) from public, anon;

grant execute on function public.has_any_role(public.staff_role[]) to authenticated, service_role;
grant execute on function public.is_service_role() to authenticated, service_role;
grant execute on function public.generate_service_slots(integer) to authenticated, service_role;
grant execute on function public.book_service_slot(uuid, uuid, uuid, public.service_type, text, public.created_by_type, boolean) to authenticated, service_role;
grant execute on function public.cancel_service_booking(uuid) to authenticated, service_role;
grant execute on function public.recalc_vehicle_service_due(uuid) to authenticated, service_role;
grant execute on function public.record_service_delivery(uuid, integer, text) to authenticated, service_role;
grant execute on function public.report_vehicle_km(uuid, integer) to authenticated, service_role;
grant execute on function public.record_sale(uuid, uuid, text, date, uuid, text, text, text, date, uuid) to authenticated, service_role;
