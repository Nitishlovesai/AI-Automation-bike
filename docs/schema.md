# Database schema

All five migrations were applied together through the hosted SQL Editor on
2026-12-28. The public schema has 24 RLS-enabled tables, 75 policies and
14 functions. The sample data was rolled back. Reconcile CLI migration
history before pushing future changes (see implementation-plan.md).
Use the SQL as the source of truth for exact columns, defaults and constraints.

Decisions this draft is based on:
- One Honda showroom. Bot speaks English, Hindi and Hinglish.
- **Service slots are fixed times** (e.g. 10:00, 11:00), and each slot takes a set number of bikes.
- **Job cards are kept in the showroom's other software.** Our system only keeps the booking status,
  which the service advisor updates in the admin panel, plus the outside job card number for reference.
- Money is stored as integer rupees, phones as `91XXXXXXXXXX`, times as `timestamptz` (UTC).
- All tables have UUID IDs, creation timestamps and RLS. Mutable rows have updated_at triggers.
  Lead activities have only a creation timestamp.

---

## 1. Overview (22 MVP tables and 2 Phase 2 tables in 6 groups)

| Group | Tables | Phase |
|---|---|---|
| Staff | `staff_profiles` | 1 |
| Customers | `customers`, `customer_vehicles`, `vehicle_service_records` | 1 |
| Catalog & settings | `bike_models`, `bike_variants`, `offers`, `faqs`, `app_settings`, `service_schedule_rules` | 1 |
| Sales | `leads`, `lead_activities`, `test_rides`, `sales` | 1 |
| Service | `service_slot_templates`, `showroom_holidays`, `service_slots`, `service_bookings`, `parts_enquiries`, `pickup_drop_requests`, `service_reminders` | 1 (pickup/reminders: 2) |
| Chat | `conversations`, `messages`, `chat_sessions` | 1 |

```mermaid
erDiagram
    customers ||--o{ customer_vehicles : owns
    customers ||--o{ leads : has
    customers ||--|| conversations : has
    customers ||--o| chat_sessions : has
    conversations ||--o{ messages : contains
    customer_vehicles ||--o{ vehicle_service_records : history
    customer_vehicles ||--o{ service_bookings : booked_for
    customer_vehicles ||--o{ service_reminders : reminded
    service_slots ||--o{ service_bookings : holds
    service_bookings ||--o| pickup_drop_requests : may_have
    leads ||--o{ lead_activities : log
    leads ||--o{ test_rides : books
    leads ||--o| sales : becomes
    sales ||--|| customer_vehicles : creates
    bike_models ||--o{ bike_variants : has
    bike_variants ||--o{ leads : interested_in
    customers ||--o{ parts_enquiries : asks
    staff_profiles ||--o{ leads : assigned
```

---

## 2. Tables

### Staff
**`staff_profiles`**: one row per login (`id` = `auth.users.id`)
- `full_name`, `phone`, `role` (`owner` | `sales` | `service`), `is_active`

### Customers
**`customers`**
- `phone` (UNIQUE, normalized), `name`, `preferred_language` (`en` | `hi` | `hinglish`)
- `area` / `city`, `address` (needed for pickup & drop)
- `source` (`whatsapp` | `excel_import` | `walk_in` | `referral` | `social` | `other`)
- `opted_in` (bool), `opted_in_at`, `opted_out_at`: WhatsApp consent
- `last_inbound_at`: used for the WhatsApp 24-hour window
- `notes`, `is_active`, `deleted_at`

**`customer_vehicles`**: bikes the customer owns (from Excel, from sales, or added by the bot)
- `customer_id`, `variant_id` (nullable), `model_name_text` (for messy imported names)
- `registration_no` (UNIQUE, uppercase, nullable), `chassis_no` (UNIQUE, nullable)
- `purchase_date`
- `last_service_date`, `last_service_km`, `services_done_count`
- `reported_km`, `reported_km_at`: when the customer tells us their current km
- `avg_km_per_day` (numeric, calculated)
- `next_service_due_date`, `next_service_due_km`: recalculated after each service or km update
- `is_active`

**`vehicle_service_records`**: past services (since job cards live in the other software)
- `vehicle_id`, `service_date`, `km`, `service_label` (e.g. "2nd free service")
- `source` (`booking` | `excel_import` | `manual`), `booking_id` (nullable), `external_job_card_no`
- Used to work out average km/day and the next due service.

### Catalog & settings (owner edits these in Admin → Settings)
**`bike_models`**: `name` (e.g. "Activa"), `category` (`scooter` | `motorcycle`), `specs` (jsonb: cc, mileage, etc.), `image_url`, `is_active`

**`bike_variants`**: `model_id`, `variant_name`, `colors` (text[]), `ex_showroom_price_inr`,
`approx_on_road_price_inr`, `price_updated_at`, `is_active`

**`offers`**: `title`, `description`, `variant_id` / `model_id` (nullable = all bikes), `valid_from`, `valid_to`, `is_active`

**`faqs`**: `question`, `answer`, `category`, `sort_order`, `is_active` (the LLM translates the answer into the customer's language)

**`service_schedule_rules`**: the Honda service schedule, **entered by the owner, not hard-coded**
- `service_number`, `label`, `is_free`
- `due_days_from_purchase`, `due_km`: for the fixed early services
- `is_repeating`, `repeat_every_days`, `repeat_every_km`: for regular paid services after that

**`app_settings`**: key/value (`id` UUID PK, `key` unique text, `value` jsonb): showroom name, address, hours, map link,
reminder lead days, test ride time slots, staff alert phone.

### Sales
**`leads`**
- `customer_id`, `status` (`new` | `contacted` | `test_ride` | `negotiation` | `won` | `lost`)
- `source`, `interested_model_id`, `interested_variant_id`, `preferred_color`, `budget_inr`
- `finance_needed` (bool), `finance_notes`
- `exchange_needed` (bool), `exchange_details` (jsonb: model, year, km)
- `assigned_to` (staff), `next_follow_up_at`
- `lost_reason` (`price` | `bought_other_brand` | `bought_elsewhere` | `finance_rejected` | `no_response` | `postponed` | `other`) + `lost_note`
- CHECK: `status = 'lost'` requires `lost_reason`
- `is_active`, `deleted_at`

**`lead_activities`**: timeline: `lead_id`, `staff_id` (null = bot), `type` (`note` | `call` | `status_change` | `whatsapp`), `note`

**`test_rides`**: `lead_id`, `customer_id`, `variant_id`, `ride_date`, `time_slot`,
`status` (`requested` | `confirmed` | `completed` | `cancelled` | `no_show`), `assigned_to`, `notes`

**`sales`**: entered by staff when a lead is won
- `lead_id` (nullable for walk-ins), `customer_id`, `variant_id`, `color`, `chassis_no`, `engine_no`,
  `registration_no`, `sale_date`, `delivery_date`, `sold_by`, `vehicle_id`
- Saving a sale **creates the `customer_vehicle`**, which then feeds service reminders.

### Service
**`service_slot_templates`**: the weekly pattern: `weekday` (0–6), `start_time`, `capacity`, `is_active`

**`showroom_holidays`**: `holiday_date`, `reason` (no slots on these days)

**`service_slots`**: actual bookable slots, generated from templates for the next 14 days (daily job)
- `slot_date`, `start_time`, `capacity`, `booked_count`
- UNIQUE (`slot_date`, `start_time`), CHECK `booked_count <= capacity`

**`service_bookings`**
- `customer_id`, `vehicle_id`, `slot_id`
- `service_type` (`free` | `paid` | `repair` | `other`), `customer_complaint`
- `status` (`booked` | `confirmed` | `in_progress` | `ready` | `delivered` | `cancelled` | `no_show`):
  **updated by the service advisor in admin** (the bot reads this for "service status")
- `external_job_card_no` (from the other software), `km_at_service`, `delivered_at`
- `created_by` (`bot` | `staff`), `pickup_drop` (bool)
- When marked `delivered`, the advisor enters km, which creates a `vehicle_service_record`
  and recalculates the next due date/km.

**`parts_enquiries`**: `customer_id`, `vehicle_id` (nullable), `bike_model_text`, `part_name`,
`photo_media_id`, `status` (`new` | `checking` | `available` | `not_available` | `ordered` | `closed`),
`staff_reply`, `handled_by`

**`pickup_drop_requests`** *(phase 2)*: `booking_id`, `customer_id`, `address`, `preferred_time`,
`status` (`requested` | `confirmed` | `picked_up` | `dropped` | `cancelled`), `handled_by`

**`service_reminders`** *(phase 2)*: `vehicle_id`, `customer_id`, `due_date`, `due_km`,
`reason` (`date` | `km`), `template_name`, `status` (`pending` | `sent` | `failed` | `booked` | `skipped`),
`sent_at`, `wa_message_id`, `booking_id`

### Chat
**`conversations`**: one per customer
- `customer_id` (UNIQUE), `bot_paused`, `paused_reason` (`customer_request` | `complaint` | `finance` | `exchange` | `bot_failure` | `staff`),
  `paused_by`, `paused_at`, `assigned_to`, `last_message_at`, `unread_count`

**`messages`**: every inbound and outbound message
- `conversation_id`, `customer_id`, `direction` (`in` | `out`), `sender` (`customer` | `bot` | `staff`), `staff_id`
- `type` (`text` | `button` | `list` | `image` | `template` | `other`), `body`, `payload` (jsonb)
- `wa_message_id` (UNIQUE, for de-duplication), `wa_status` (`sent` | `delivered` | `read` | `failed`), `error`

**`chat_sessions`**: where the customer is in a button flow
- `customer_id` (UNIQUE), `flow`, `step`, `data` (jsonb), `updated_at` (reset after 30 minutes)

---

## 3. Database functions (RPC)

| Function | Why |
|---|---|
| `accept_inbound_message(wa_message_id, phone, type, received_at, body, payload)` | Bot only. Insert the unique message first, resolve customer and conversation, create a lead for a new customer and increment unread count atomically. Return the message UUID or null on duplicate. Use the original inbound timestamp. |
| `record_sale` | Check the lead and customer, create the vehicle, link the sale, mark a linked lead won and recalculate service dates. |
| `report_vehicle_km` | Record a customer reading and refresh due data. |
| `recalc_vehicle_service_due` | Update the scheduled service count, average distance and next due date and km. |
| `book_service_slot(customer_id, vehicle_id, slot_id, service_type, complaint)` | Locks the slot row (`SELECT ... FOR UPDATE`), checks `booked_count < capacity`, inserts the booking and increments the count, all in one transaction. No double booking. |
| `cancel_service_booking(booking_id)` | Cancels and decrements `booked_count` in one transaction. |
| `generate_service_slots(days int)` | Creates the next N days of slots from templates, skipping holidays. Safe to run repeatedly. |
| `record_service_delivery(booking_id, km)` | Marks delivered, adds a service record, recalculates the next due date/km. |

---

## 4. Who can see what (RLS)

| Data | Owner | Sales | Service |
|---|---|---|---|
| Customers | all | read + edit | read + edit |
| Vehicles, service records | all | read | all |
| Leads, activities, test rides, sales | all | all | — |
| Service slots, bookings, pickup, reminders, parts | all | read | all |
| Conversations & messages | all | all | all |
| Catalog, offers, FAQs, schedule, settings | all | read | read |
| Staff profiles | all | own row | own row |

The bot bypasses RLS but still needs table privileges. Staff must be active.
Only the bot uses chat_sessions. The matrix describes feature access.
Use RPCs for booking, cancellation, delivery, slot generation and sale creation.
Direct edits cannot reassign a booking, change capacity, unlink a sale or reopen
a closed booking. Advisors can update job card details and progress. Bike models
and variants must be archived. Message ownership is checked at transaction commit.

## Local verification

Run `npm ci`, `npm run lint`, `npm run typecheck` and `npm test`.
The Vitest suite starts temporary PostgreSQL with simulated Auth functions,
applies all migrations in order, loads fake seed data and stops the instance.
Hosted Auth and API integration still need a separate check. Never load the
development seed into a production project.

---

## 5. Main indexes
`customers(phone)`, `customers(last_inbound_at)`, `customer_vehicles(customer_id)`,
`customer_vehicles(next_service_due_date)`, `leads(status, next_follow_up_at)`, `leads(assigned_to)`,
`service_slots(slot_date)`, `service_bookings(status, slot_id)`, `messages(conversation_id, created_at)`,
`messages(wa_message_id)`, `parts_enquiries(status)`, `service_reminders(status, due_date)`, plus every foreign key.
