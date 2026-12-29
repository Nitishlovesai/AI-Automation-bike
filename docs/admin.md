# Honda Showroom staff panel

In a paused conversation, **Check connection** makes a server-side GET to
`BOT_URL/health` without sending a staff token or a customer message.
“Bot reachable” confirms only the admin-to-bot connection. Check Railway logs
separately for WhatsApp errors. Use the production runtime environment for
`BOT_URL` and provide the trusted HTTPS origin without a path.
For the showroom deployment, use `https://ai-automation-bike-production.up.railway.app`.
Only that exact host supports automatic HTTPS correction for a pasted HTTP
address, bare domain, or known endpoint (/health, /webhook, /staff/reply).
Missing configuration still blocks sending. No credentials go over public HTTP.

## Set up the test environment

Run from the workspace root with the dependencies in package-lock.json.
The panel uses the same Supabase project as the bot. For local integration
testing use a separate test project with the showroom migrations.

1. Supply `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to
   the admin environment before building. Only use the public anon key here.
   Keep the service-role key, WhatsApp token and Gemini key on the bot server.
2. Set server-only `BOT_URL` to the trusted bot origin. Use
   the trusted local bot port for local development or HTTPS for hosting.
   If port 3000 is occupied, set the bot's `PORT=3100` and the panel's
   `BOT_URL=http://127.0.0.1:3100` together. Check the destination first.
   The server forwards a signed-in staff session token only to this endpoint.
3. Create a user in Supabase Auth. An authorized database administrator must
   create a matching active `staff_profiles` row with the same Auth UUID,
   full name and the intended role. A login alone does not grant staff access.
   Do not share passwords in chat or commit real credentials.
4. Start the [bot](flows.md) with `npm run start:bot`. In a second terminal
   run `npm run dev:admin` and open http://127.0.0.1:3101/login. For a
   production build use `npm run build:admin` then `npm run start:admin`.
   Both scripts bind only to loopback. Use the hosting platform's Next.js
   runtime when deploying. The form can render without Supabase configuration.

## Access

| Role | Leads | Conversations | Service bookings |
| --- | --- | --- | --- |
| Owner | Manage | Reply and manage bot | Manage |
| Sales | Manage | Reply and manage bot | View |
| Service | Hidden and denied | Reply and manage bot | Manage |

Each protected request checks the Supabase user and active staff profile.
Server Actions validate form fields and check roles. Admin queries use the
user session and Postgres RLS. The bot independently verifies access tokens
and looks up the active staff member and paused conversation before sending.

## Operations

- Search by customer name or phone. Filters use lead creation date, last
  conversation activity or the booking slot date in Asia/Kolkata. Pages show
  25 records. Refresh manually after changes made by another staff member.
- Expand a lead to update its stage. Lost requires a reason. Record sale
  requires an active variant, chassis number and sale date. The record_sale
  procedure links the sale, vehicle and lead. Closed leads are read-only.
- Open a thread and mark it read. Pause the bot to type a reply. The inbox
  refreshes every 20 seconds while visible unless a draft is present.
  Opt-out and the 24-hour window apply to staff. A successful send logs the
  staff author. If delivery is uncertain, refresh before retrying. Resume bot
  restores automation for the next inbound message.
- Expand a booking to save the external job card number and change status.
  Save the job card before completing delivery. Delivery requires the odometer
  reading and calls record_service_delivery. Cancellation uses
  cancel_service_booking for booked and confirmed appointments only.

## Before going live

Verify all three roles and an inactive profile against test Supabase Auth.
Use the Meta test number for a full pause, reply, delivery receipt and resume
journey. Check that an opted-out customer and a closed window block sending.
Use only test data to verify sale, cancellation and service delivery. Never
replay the original migrations on the existing hosted project.
