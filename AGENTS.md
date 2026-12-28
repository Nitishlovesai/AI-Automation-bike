# AGENTS.md: Rules for AI coding agents

Project: **WhatsApp AI chatbot + admin panel for a single Honda two-wheeler showroom**
(new bike sales, bike service, spare parts).

Every AI coding agent working in this repo MUST read and follow this file.
If a rule here conflicts with a user request, ask the user before going ahead.

---

## 0. Default decisions (change here if the team decides otherwise)

| Topic | Decision |
|---|---|
| Language | **TypeScript** (strict mode), Node.js **20 LTS**, ES modules |
| Repo layout | One repo, **npm workspaces** (`apps/*`, `packages/*`) |
| Bot backend | **Express** |
| Admin frontend | **Next.js (App Router)** + **Tailwind** + **shadcn/ui** |
| Database / Auth | **Supabase** (Postgres + Supabase Auth). **No Redis, no separate vector DB in v1** |
| WhatsApp | **Meta WhatsApp Cloud API** (official only, no unofficial libraries) |
| LLM | Behind one wrapper (`apps/bot/src/ai/llm.ts`); provider chosen via env `LLM_PROVIDER` |
| Scheduled jobs | `node-cron` inside the bot (the bot host must stay always-on, not a sleeping free tier) |
| Tests | **Vitest** |
| Validation | **zod** for env, webhook payloads, LLM tool arguments, API input |
| Logging | **pino** |
| Timezone | Store `timestamptz` in UTC, display in **Asia/Kolkata** |

---

## 1. Golden rules

1. **Keep it simple.** One showroom, about 300–400 sales a month. No microservices, queues, Redis,
   Kubernetes or extra databases unless the user approves.
2. **Ask before you:** add a dependency, add or change a DB table, change a business rule (section 6),
   change the folder structure, or touch production data.
3. **Never invent business data** (prices, stock, slots, offers, service charges) in code, prompts or seeds.
   Real data comes from the database. Sample data must be clearly fake and only go in `supabase/seed.sql`.
4. **Never commit secrets.** Only `.env.example` is committed. Never read, print or edit real `.env` files.
5. Before you say a task is done, run: `npm run lint`, `npm run typecheck` and `npm test`. All must pass.
6. Make small, focused changes. Don't refactor unrelated code.
7. When behaviour changes, update this file or `docs/` in the same change.

---

## 2. Folder structure (follow exactly)

```
/
├── AGENTS.md
├── package.json                 # npm workspaces root
├── .env.example
├── apps/
│   ├── bot/                     # Node.js WhatsApp bot backend
│   │   └── src/
│   │       ├── index.ts         # app start (Express + cron)
│   │       ├── config/env.ts    # zod-validated env, the only place process.env is read
│   │       ├── routes/
│   │       │   ├── webhook.ts   # GET verify + POST receive from Meta
│   │       │   └── health.ts
│   │       ├── whatsapp/
│   │       │   ├── client.ts    # sendText, sendButtons, sendList, sendTemplate, markRead
│   │       │   ├── parse.ts     # raw webhook payload → InboundMessage
│   │       │   ├── signature.ts # X-Hub-Signature-256 check
│   │       │   └── types.ts
│   │       ├── handlers/
│   │       │   └── inbound.ts   # main pipeline (see section 4)
│   │       ├── flows/           # button/list based guided flows (no LLM)
│   │       │   ├── mainMenu.ts
│   │       │   ├── newBikeEnquiry.ts
│   │       │   ├── testRide.ts
│   │       │   ├── serviceBooking.ts
│   │       │   ├── serviceStatus.ts
│   │       │   ├── pickupDrop.ts
│   │       │   ├── spareParts.ts
│   │       │   └── handover.ts  # pass to staff (finance, exchange, complaints, "talk to human")
│   │       ├── ai/
│   │       │   ├── llm.ts       # provider wrapper: chat(messages, tools) with timeout
│   │       │   ├── agent.ts     # runs the LLM + tool-call loop
│   │       │   ├── prompts/
│   │       │   │   └── system.ts
│   │       │   └── tools/       # one file per tool, each with a zod schema
│   │       ├── services/        # business logic, the only layer that talks to the DB
│   │       │   ├── customers.ts
│   │       │   ├── leads.ts
│   │       │   ├── bikes.ts
│   │       │   ├── bookings.ts
│   │       │   ├── sessions.ts
│   │       │   ├── messages.ts
│   │       │   └── reminders.ts
│   │       ├── jobs/            # cron jobs
│   │       │   ├── serviceReminders.ts
│   │       │   └── leadFollowUps.ts
│   │       ├── i18n/            # fixed bot texts
│   │       │   ├── en.ts
│   │       │   ├── hi.ts        # Hindi (Devanagari)
│   │       │   └── hinglish.ts  # Hindi in Roman script
│   │       ├── db/supabase.ts   # service-role Supabase client (server only)
│   │       └── utils/           # phone.ts, dates.ts, logger.ts, language.ts
│   │   └── tests/
│   └── admin/                   # Next.js admin panel
│       └── src/
│           ├── app/
│           │   ├── login/
│           │   └── (dashboard)/
│           │       ├── page.tsx           # dashboard numbers
│           │       ├── leads/
│           │       ├── conversations/
│           │       ├── bookings/
│           │       ├── customers/
│           │       ├── reminders/
│           │       ├── parts-enquiries/
│           │       └── settings/          # bikes, prices, FAQs, service schedule, staff
│           ├── components/
│           │   ├── ui/                    # shadcn components only
│           │   └── <feature>/             # e.g. leads/LeadTable.tsx
│           └── lib/
│               ├── supabase/              # browser + server clients (anon key only)
│               └── queries/               # data fetching per feature
├── packages/
│   └── shared/                  # code used by both apps
│       └── src/
│           ├── db.types.ts      # generated by `supabase gen types`, never hand-edit
│           ├── phone.ts         # normalizePhone()
│           ├── constants.ts     # statuses, enums, roles
│           └── schemas.ts       # shared zod schemas
├── supabase/
│   ├── migrations/              # the ONLY way to change the schema
│   └── seed.sql                 # fake sample data only
├── scripts/
│   └── import-excel/            # one-time client Excel import (see section 9)
└── docs/
    ├── flows.md                 # chat flow diagrams
    ├── schema.md                # database design (keep in sync with migrations)
    └── whatsapp-templates.md    # list of Meta templates + their variables
```

**Layering (dependencies only go downward):**
```
routes → handlers → flows / ai → services → db
                         ↘ whatsapp/client (sending)
```
- Only `services/` talks to the database.
- Only `whatsapp/client.ts` calls the WhatsApp API.
- Only `ai/llm.ts` calls the LLM provider.
- Only `config/env.ts` reads `process.env`.

---

## 3. Coding conventions

- TypeScript `strict: true`. No `any` (use `unknown` + zod). No `// @ts-ignore`.
- Named exports only. One main thing per file.
- Naming: files and variables `camelCase`, React components and types `PascalCase`,
  DB tables and columns `snake_case`, constants `UPPER_SNAKE_CASE`.
- Use `async/await`, never bare promise chains. Always handle errors; never swallow them silently.
- Functions should be short and do one job. Prefer plain functions over classes.
- No hard-coded magic values: statuses and enums go in `packages/shared/src/constants.ts`,
  business numbers (service intervals, slot capacity, reminder days) go in the DB settings tables.
- Comments explain **why**, not what.
- Formatting: Prettier + ESLint (run `npm run lint`).

---

## 4. Inbound message pipeline (bot)

Every incoming WhatsApp message MUST go through these steps in order:

1. **Verify the signature** (`X-Hub-Signature-256`) and reject anything invalid.
2. **Reply 200 to Meta right away**, then process the message asynchronously. Never let the LLM delay the HTTP response.
3. **De-duplicate:** insert into `messages` with `wa_message_id` UNIQUE using `ON CONFLICT DO NOTHING`.
   If no row was inserted, stop (it's a duplicate).
4. **Find or create the customer** by normalized phone. If the customer is new, also create a lead (`source = 'whatsapp'`).
5. **Opt-out check:** if the text is `STOP`, `band karo`, `बंद करो` or similar, mark the customer opted out, confirm and stop.
6. **Human takeover check:** if the conversation has `bot_paused = true`, don't reply. Just save the message
   and notify staff in the admin panel.
7. **Load the session** (`chat_sessions`: current flow + step + data). If it was last updated more than 30 minutes ago, reset it.
8. **Route the message:**
   - Button or list reply, or an active flow → the matching `flows/*` handler (no LLM).
   - Free text → `ai/agent.ts`.
9. **Send the reply** with `whatsapp/client.ts`, save the outbound message, update the session.
10. If anything fails, send a bilingual fallback message and offer to connect to staff. Log the error.

---

## 5. AI agent (LLM) rules for the chatbot code

- The LLM handles **free-text questions** (FAQs, bike features, comparisons, "EMI milega?").
  Structured actions (booking, choosing dates/models) use **WhatsApp buttons/lists** in `flows/`.
- **The LLM must never make up** prices, stock, slot availability, service status, offers or discounts.
  It must get them by calling tools, and tools read from the DB.
- Every tool lives in `ai/tools/<name>.ts`, has a **zod schema**, validates arguments, and returns plain JSON.
  Planned tools: `getBikeModels`, `getBikePrice`, `getFreeServiceSlots`, `getServiceStatus`,
  `getCustomerVehicles`, `createLead`, `startFlow` (hand off to a button flow), `requestHandover`.
- The LLM can't write to the DB directly. Writes only happen through tools that call `services/`.
- FAQs come from the `faqs` table (editable in admin), loaded into the system prompt and cached in memory for 10 minutes.
- Context: system prompt + FAQs + customer profile + **last 10 messages** only.
- Settings: low temperature (≤ 0.3), **15-second timeout**, at most 3 tool-call rounds per message.
- If the LLM fails, times out or is unsure, send the fallback message and offer a handover.
- Prompts live only in `ai/prompts/`. Never build prompts inline elsewhere.
- Log model, tokens and latency for each call (no full phone numbers in logs).

### Language rule
- Reply in the **same style the customer used**: English → English, Hindi (Devanagari) → Hindi,
  Hinglish (Roman Hindi) → Hinglish. Detect this in `utils/language.ts` and save it on the customer.
- Fixed bot texts (menus, buttons, errors) come from `i18n/` in all 3 variants. Never hard-code customer-facing strings in logic files.
- WhatsApp button titles can be at most 20 characters. Keep all 3 language versions within that limit.

---

## 6. Business rules (the code must enforce these)

| Area | Rule |
|---|---|
| **Bike prices** | The bot shows the **ex-showroom price from the DB** plus an **approximate on-road price**, always labelled "approx." It always adds: "Final on-road quote will be shared by our sales executive." |
| **Offers / discounts** | The bot never promises a discount or offer unless it's in the active `offers` table. |
| **Spare parts** | The bot collects **part name + bike model (+ photo if sent)** and creates a `parts_enquiry`, which notifies the parts counter. **No price or stock from the bot.** |
| **Finance / EMI** | Collect basic interest (yes/no, down payment idea), flag the lead `finance_needed = true` and hand over to staff. No EMI calculations by the bot. |
| **Exchange old bike** | Collect old bike model, year and km, flag the lead and hand over to staff. No valuation by the bot. |
| **Test ride** | Book date + time slot, save it to `test_rides`, notify sales. |
| **Service booking** | **Fixed time slots** (weekly pattern in `service_slot_templates`, each slot has a capacity). Book from free slots only. Slot booking MUST use a Postgres function (RPC) with a row lock (`SELECT ... FOR UPDATE`) so the same slot can't be double-booked. |
| **Service status** | Job cards live in the showroom's **other software**. The bot reads only `service_bookings.status`, which the service advisor updates in the admin panel. Store the outside job card number in `external_job_card_no`. Never guess a status. |
| **Pickup & drop** | Collect address + preferred time and create a request for the service advisor. The bot doesn't confirm it; staff does. |
| **Service reminders** | Due when the **date OR the km limit comes first**. Intervals (Honda schedule) are stored in a DB settings table, not hard-coded. Km is estimated from average km/day between past services, or from the km the customer reports. |
| **Human handover** | Triggered by "talk to human / staff se baat", complaints, finance, exchange, or bot failure. Sets `bot_paused = true` on the conversation until staff click "Resume bot". |
| **Lead lifecycle** | `new → contacted → test_ride → negotiation → won / lost`. `lost` requires a `lost_reason`. `won` must be linked to a sale, and the sold bike becomes a `customer_vehicle` (this feeds reminders). |

---

## 7. WhatsApp Cloud API rules

- **24-hour window:** free-form messages only if the customer's last inbound message was less than 24 hours ago
  (check `customers.last_inbound_at`). Otherwise send **approved templates only**.
  `client.ts` must enforce this, not the caller.
- Reminders, follow-ups and broadcasts always use templates. List every template in `docs/whatsapp-templates.md`.
- Never message opted-out customers. Templates and marketing require `opted_in = true`.
- WhatsApp limits: max 3 reply buttons, button title ≤ 20 chars, list max 10 rows, row title ≤ 24 chars.
- Retry sending at most 3 times with backoff on 5xx/429 errors. Never retry on 4xx.
- Store every inbound and outbound message in `messages`.

---

## 8. Database rules (Supabase)

- Schema changes **only through new files in `supabase/migrations/`** (`YYYYMMDDHHMMSS_short_name.sql`).
  Never edit a migration that has already been applied. Fix it with a new migration.
- After every schema change, regenerate types into `packages/shared/src/db.types.ts`.
- Every table: `id uuid primary key default gen_random_uuid()`, `created_at timestamptz default now()`,
  `updated_at timestamptz` (with trigger) where rows change.
- **Phone numbers**: always stored as `91XXXXXXXXXX` (digits only, with country code), always passed
  through `normalizePhone()`. `customers.phone` is UNIQUE.
- **Money**: integer rupees (`price_inr integer`). No floats.
- Use Postgres `enum`s or `check` constraints for statuses, matching `constants.ts`.
- Add indexes for every foreign key and every common filter (phone, status, dates).
- **Row Level Security ON for every table.** Roles: `owner` (everything), `sales` (leads, test rides,
  conversations), `service` (bookings, job cards, reminders, parts enquiries).
- **Service-role key is used only in `apps/bot`** (server). The admin frontend uses the anon key + user login + RLS.
- Use soft delete (`is_active` / `deleted_at`) for customers, bikes and leads. Don't hard-delete business records.

---

## 9. Excel import (`scripts/import-excel/`)

- Use the `xlsx` package. Read → **clean** → **validate (zod)** → **dry-run report** → insert.
- Normalize phones, trim names, parse dates (DD-MM-YYYY by default), uppercase registration numbers.
- De-duplicate by phone. If the phone already exists, merge instead of creating a duplicate.
- Split each row into `customers` and `customer_vehicles`.
- Write rejected rows to `rejected_rows.csv` with the reason. Never silently drop data.
- Imported customers get `opted_in = false` unless the client confirms consent.
- Always run `--dry-run` first and show the summary to the user before the real import.

---

## 10. Admin panel rules

- Pages: Dashboard, Leads, Conversations (with staff reply + pause/resume bot), Service bookings,
  Customers & vehicles, Reminders, Parts enquiries, Settings (bikes/prices, offers, FAQs, service schedule, staff users).
- Use Server Components for data fetching and Server Actions for mutations, validated with zod.
- Hide menu items by role, but **real protection comes from RLS**, not the UI.
- Show dates in Asia/Kolkata, money as `₹1,23,456` (Indian format).
- Tables need search, filter by status/date and pagination (25 rows).
- Mobile-friendly: the owner will check it on a phone.

---

## 11. Security and privacy

- Customer data (phone, name, address) is personal. Mask phones in logs (`91XXXXXX3210`).
- Validate all external input (webhook, admin forms, LLM tool args) with zod.
- Rate-limit the webhook by phone (simple in-memory counter) to stop spam loops.
- Never send customer data to the LLM beyond what's needed (name, their bikes, current request).

---

## 12. Testing

- Unit tests are required for: `normalizePhone`, language detection, reminder due-date/km calculation,
  slot booking (no double booking), 24-hour window check, every `flows/*` step and every AI tool.
- Mock WhatsApp and the LLM in tests. Never call real APIs in tests.
- Test end-to-end with the **Meta test phone number** before using the real business number.

---

## 13. Environment variables (`.env.example`)

```
# WhatsApp Cloud API
WHATSAPP_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_VERIFY_TOKEN=
WHATSAPP_APP_SECRET=

# Supabase
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=        # bot only
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=    # admin only

# LLM
LLM_PROVIDER=                     # e.g. gemini | openai
LLM_API_KEY=
LLM_MODEL=

# App
PORT=3000
TZ=Asia/Kolkata
SHOWROOM_STAFF_ALERT_PHONE=
```

---

## 14. Build phases (don't jump ahead without approval)

1. **Phase 1 (MVP):** schema + Excel import, webhook pipeline, main menu, new bike enquiry,
   test ride, service booking, service status, spare parts enquiry, handover, FAQ via LLM,
   admin: login, leads, conversations, bookings.
2. **Phase 2:** service reminders (cron + templates), pickup & drop, lead follow-up reminders,
   dashboard numbers, customers & vehicles pages.
3. **Phase 3:** reports (conversion, lost reasons, staff performance), broadcast campaigns.
