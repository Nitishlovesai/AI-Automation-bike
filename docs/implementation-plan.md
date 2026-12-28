# Showroom implementation plan

## Current status (2026-12-28)

Phase 1B passed local verification on PostgreSQL 17 with simulated Supabase Auth.
The fifth migration is 20261228171000_protect_workflows.sql. All seven tests,
lint and typecheck passed. The shared types were generated with Supabase
postgres-meta against the migrated local database. The workspace now includes
the test toolchain.

The hosted project started with no public tables, functions or enums. The SQL
Editor applied all five migrations in one transaction. A savepoint isolated
the seed, customer conversation, booking and cancellation checks. The sample
writes were rolled back before commit. Verification found 24 protected tables,
75 policies, 14 functions and zero retained customers or models. Anonymous
customer reads, direct authenticated booking inserts and authenticated use
of the inbound RPC were denied by the checked grants.

**Do not replay these migrations.** The SQL Editor left CLI history absent.
After linking the CLI to the verified project, check migration history first.
If still absent, mark the following versions applied with
`supabase migration repair --status applied` and verify with `supabase migration list`
and `supabase db push --dry-run` before any future push.

    20261228163000 20261228163100 20261228163200 20261228163300 20261228171000

Phase 1C includes a [reviewed Excel import](excel-import.md), generated enum
constants and Indian phone normalization. No real data has been imported.
Accept local ten-digit mobile numbers and common Indian prefixes. Reject
ambiguous inputs without including customer phone numbers in error messages.
The original audit findings and four-version baseline below are historical.

Phase 1D now includes [Express webhook intake and WhatsApp delivery](flows.md).
Local checks use signed HTTP requests, mock providers and temporary PostgreSQL.
Meta test-number verification, hosting and live credentials remain separate.
Phase 1E adds guided showroom flows and Gemini-only tool routing. See
[conversation steps and test prerequisites](flows.md). Integration with a
live Meta test phone and Gemini remains unverified.

Phase 1F adds the [Honda Showroom staff panel](admin.md) and authenticated
staff replies through the bot. The local build uses existing SQL policies
and requires no new migration. Hosted login, role and end-to-end WhatsApp
tests are still needed for MVP sign-off. Dashboard totals remain Phase 2.

## 1A. Local schema review (2026-12-28)

The four migrations define 24 tables across six groups. All 24 appear in
the RLS migration, including bot-only chat_sessions. The schema draft counts
22, which matches the MVP subset after excluding pickup_drop_requests and
service_reminders. Leave those features inactive until Phase 2.

The workspace contains SQL, a development seed and documentation. It has no
application source, generated types or root package.json. The three required
npm checks reported missing scripts. No migrations or seed were executed.

### First verification step

Run this read-only inventory in the intended Supabase project's SQL Editor.
It returns object names and counts only. Compare with the local files before
applying SQL. A matching count alone cannot establish matching definitions.

```sql
select c.relname as table_name, c.relrowsecurity as rls_enabled,
       (select count(*) from pg_policy p where p.polrelid = c.oid) as policies
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','p')
order by c.relname;

select proname, pg_get_function_identity_arguments(oid) as arguments
from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f'
order by proname;

select to_regclass('supabase_migrations.schema_migrations') as history_table;
```

If the history table exists and is readable, check recorded versions separately.

```sql
select version from supabase_migrations.schema_migrations order by version;
```

Expected local versions are 20261228163000, 20261228163100, 20261228163200
and 20261228163300. SQL pasted manually may leave no migration history.
For partial or untracked installs, compare schema definitions, grants, policies,
triggers and indexes before preparing a forward migration. Never replay all
four against an existing schema. Use seed.sql only in disposable development.

## 1B. Verify and repair the database

Obtain approval for schema changes, tooling and workspace setup first.
Rehearse on an isolated Supabase database. Preserve existing migration files.

| Priority | Local finding | Acceptance test |
|---|---|---|
| 1 | messages requires customer_id and conversation_id before the specified first-contact deduplication step can run. | Agree on an atomic intake design. Concurrent retries of a new message produce one message, customer, conversation and lead, with only one reply. |
| 2 | Booking RPCs lock slots, but policies allow direct booking and slot writes where table privileges permit. | Two customers competing for the last place yield one booking. Direct writes cannot bypass capacity. Cancellation restores exactly one place. |
| 3 | Staff profile policies allow all active staff to read all profiles, including phones. The draft specifies own row for non-owners. Bike catalog policies also allow owner deletes despite soft deletion rules. | Verify owner, sales, service, inactive and anonymous access. Restrict profile reads and prevent hard deletion of bikes. |
| 4 | record_sale links the vehicle and lead, but direct sale updates can detach a won lead where grants permit. | Reject mismatched customers and detaching a won sale. Verify vehicle creation and lost reason validation. |
| 5 | The draft omits additional RPCs and describes app_settings.key as the primary key. SQL uses a UUID primary key and a unique key. | Sync docs/schema.md with verified SQL, generate shared types and check enums. |

## Remaining checkpoints

Pause after each checkpoint for review. Phase 1 is the full MVP.

| Checkpoint | Scope | Completion evidence |
|---|---|---|
| 1C | npm workspaces, shared validation, phone normalization, Excel dry run | Lint, typecheck and tests pass. Review import counts and rejected rows before any real import. |
| 1D | Signed webhook, deduplication, consent, takeover, sessions, WhatsApp client | Mock tests cover duplicates, paused chats, opt-out and 24-hour window. |
| 1E | Multilingual menu, enquiries, test rides, booking, status, parts, handover and FAQ tools | Test every flow step and tool with mocked providers and verify fallback behavior. |
| 1F | Admin login, leads, conversations and bookings | Check role boundaries, staff replies and resume behavior. Pass all npm checks and Meta test-number journey before MVP sign-off. |
| 2 | Reminders, pickup and drop, follow-ups, dashboard, customers and vehicles | Verify schedules, consent, approved templates and staff confirmation. |
| 3 | Reports and broadcasts | Reconcile metrics and test audience exclusions before sending. |
