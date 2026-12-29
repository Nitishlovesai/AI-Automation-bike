# WhatsApp intake and replies

At startup the bot checks HTTPS connectivity to the Meta Graph root with an
anonymous GET. A 400 response is normal for this probe. It does not validate
the access token or send a WhatsApp message. If the default transport fails,
the bot tests IPv4 over HTTPS and uses it only if that probe receives a response.
If neither responds, both failures are logged and the default transport remains
available. A failed send is never replayed over the other route.

## Tracing a test message

Check application logs for `WhatsApp webhook summary` after a signed POST.
`inbound` counts valid incoming messages and `statuses` counts delivery updates.
`numberMismatch` counts changes skipped because the destination differs from
`WHATSAPP_PHONE_NUMBER_ID`. Check the test number ID in Meta if this is positive.
`invalid` counts malformed or unsupported items, including invalid sender numbers.
Look for `Inbound saved` and `Bot reply result` or the failing stage and optional
database error code. HTTP 200 precedes processing. Never paste request bodies,
credentials or customer information into diagnostic reports.

For a failure at `reply`, check `Outbound send failed` for the step. A failed
`pending` insert precedes the API request. For `request`, check the HTTP status
and numeric Meta code or the transport warning. A response parsing or status
save failure may follow a successful send. Check WhatsApp before retrying.
After correcting the issue, resume the test conversation in the staff panel
and send a new inbound message from the test recipient.

If Meta accepts a send and later reports a failed status, look for
`WhatsApp delivery failed` with the numeric `metaCode` when supplied.
The delivery receipt does not pause or retry the conversation.

## Server setup

The bot runs as a single Express process. From the repository root run
`npm ci`, then `npm run start:bot` with the following server environment
settings supplied privately by the host.

| Setting | Purpose |
| --- | --- |
| WHATSAPP_PHONE_NUMBER_ID | Meta test phone number ID. This is different from the human-readable phone number. |
| WHATSAPP_TOKEN | Server token for the WhatsApp Cloud API |
| WHATSAPP_VERIFY_TOKEN | Private value also entered during webhook verification |
| WHATSAPP_APP_SECRET | Meta app secret for signing checks |
| WHATSAPP_GRAPH_VERSION | Supported Graph API version configured for the app, including the v prefix |
| SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY | Isolated test project with the five migrations. Keep credentials server-side. |
| LLM_PROVIDER | Set to `gemini`. No other provider is configured. |
| LLM_API_KEY, LLM_MODEL | Private Gemini API key and a function-calling model name beginning with `gemini-` |
| PORT | Listening port, defaults to 3000 |

The process reads environment variables at startup. No credentials are needed for
`npm test`. The server exits if required settings are absent. The health check
reports that the process is listening. It does not contact Meta or Supabase.

## Message flow

1. `GET /webhook` checks the subscription mode and verification token and returns
   the exact challenge. `POST /webhook` verifies the signature over the raw
   request body, replies 200, then parses the signed payload. Only events for the
   configured phone ID are processed. Invalid signatures receive 401.
2. Events for the same phone are processed in order in this process. The bot
   calls `accept_inbound_message` with the original inbound time and WhatsApp
   message ID. The RPC ignores duplicates, links the customer, creates a lead
   for a new customer, and increments the conversation unread count.
3. A STOP command takes priority over pauses and rate limiting. A conditional
   update sets opted_in false and records opted_out_at only on the first opt-out.
   The owner approved one confirmation inside the open 24-hour window, including
   during staff takeover. Further outbound messages are blocked. Repeated STOP
   does not re-enable confirmation. No automatic re-subscription is implemented.
4. Other messages from opted-out, inactive or paused contacts remain in the
   inbox without replies. The staff notification is the unread count. The inbox
   interface and staff resume action are in the [admin panel](admin.md).
5. Detect language, limit automated replies to 20 per phone per minute and
   reset sessions idle for more than 30 minutes. Staff requests and complaints
   pause automation directly. Finance and exchange pause after intake.
6. Before each send attempt the client checks current consent, pause and
   last inbound time. Free-form messages stop at exactly 24 hours. Registered
   templates also require opt-in. Outbound attempts are stored before sending
   and updated with Meta's ID or failure. Delivery callbacks update existing
   outbound rows. HTTP 429 and 5xx can receive three retries with backoff.
7. Processing errors trigger a bilingual fallback and staff pause when the
   customer is known and sending is permitted. If a send may already have
   reached Meta the bot avoids a second reply. Errors before intake completes
   are logged without raw messages or credentials.

## Phase 1E conversations

Send **MENU** to start or return to the menu. Greetings also open the menu
outside an active flow. Reply buttons, lists and active flows bypass Gemini.
The bot retains the selected language during structured answers. The lists
show up to nine choices plus a More option, which cycles back to page one.

| Selection | Steps and result |
|---|---|
| New bike | Choose model and variant. Save interest on the open lead. Display DB prices, approximate on-road label, final quote disclaimer, colours and active applicable offers. Unknown prices show as on request. |
| Test ride | Choose model, date and IST time. The next seven days use `app_settings.test_ride_time_slots` as an array of HH:mm strings. Exclude past times and showroom holidays. Store a request for sales confirmation. This is not a capacity guarantee. |
| Book service | Select an owned active vehicle, service type and free slot. Use the locking `book_service_slot` RPC. Recheck availability and report success only with a booking ID. |
| Service status | Select an owned vehicle. Read the latest booking status scoped to both customer and vehicle. |
| Spare parts | Collect part name, model and optional WhatsApp photo media ID. An initial image can start intake. No stock or price promises. |
| Finance | Ask about interest and down payment. A yes and an amount or Skip set the finance flag and pass to staff. A no exits. |
| Exchange | Collect model, year and kilometres, save the exchange flag and details, and pass to staff without estimating value. |
| Ask a question | Type free text for Gemini tool selection. |
| Talk to staff | Pause automation until a staff member resumes it. |

The test ride and parts records are the work items for staff. There is no
separate outbound staff alert or dedicated ride or parts screen yet. Empty catalog, vehicle or
schedule results offer a staff contact. Before live testing, populate real
models, variants, FAQs, ride times and service slot templates in the intended
environment. A configured integer `slot_generation_days` runs the idempotent
generator during availability lookup. Otherwise existing slots are used.
Use the development seed only in an isolated local database.

### Gemini

Only the LLM wrapper contacts [Gemini](https://ai.google.dev/gemini-api/docs/function-calling).
It validates function calls, times out after 15 seconds per call and uses at
most three rounds. Active FAQs are cached for ten minutes. Context includes
bike models and up to ten recent message bodies with common phone, email and
registration formats masked. Free text may still contain personal details.
Do not send keys or personal documents as messages.

For catalog questions Gemini can request model and variant IDs, then select
verified price or comparison tools. A general FAQ response uses an active
FAQ index. Hindi and Hinglish translations are checked for changed numbers
and sensitive commercial terms. Translations still require live review.
Booking and enquiry tools transfer control to the guided steps. Unknown
calls, invalid arguments, missing provider credentials and timeouts trigger
the bilingual fallback and staff takeover. The core guided menu works
without Gemini credentials.

## Live verification still required

Use an always-on test deployment with a public HTTPS callback ending in
`/webhook`. Set the same verification token in Meta and subscribe to
`messages`. Start with the Meta test phone and a test Supabase database.
Check a first message, duplicate delivery, staff request, paused follow-up,
STOP and a second STOP. Exercise the menu, a Gemini FAQ in all three languages,
a test ride request, a service booking and a parts photo. Verify the inbox count, lead, stored replies and
delivery status before enabling any business number.

HTTP acknowledgement precedes database storage. A crash or database outage
after acknowledgement can lose an event. Per-phone ordering and rate limits
are in memory and reset on restart. There is no background queue or replay
service. Monitor application errors and keep one bot instance running.

See [Meta webhook setup](https://developers.facebook.com/docs/graph-api/webhooks/getting-started)
and [interactive messages](https://developers.facebook.com/docs/whatsapp/guides/interactive-messages).
