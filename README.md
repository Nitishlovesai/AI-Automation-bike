# AI-Automation-bike

Honda Showroom WhatsApp assistant and staff panel. The Express bot and Next.js panel share TypeScript code and use Supabase for authentication and storage.

## Workspace

- `apps/bot` handles WhatsApp webhooks, guided flows and Gemini questions.
- `apps/admin` provides staff login, leads, conversations and service bookings.
- `packages/shared` contains shared types, validation and phone normalization.
- `supabase/migrations` tracks the database schema.

Run `npm ci` from the repository root. Use [.env.example](.env.example) as a reference and supply settings separately to each app. Keep privileged credentials on the bot server.

## Build and verify

Run `npm run build:bot` from the root and start the configured server with `node .build/apps/bot/src/index.js`. The health endpoint is `/health`.

Run `npm run dev:admin` for the [local staff panel](http://127.0.0.1:3101) or `npm run build:admin` for a production build.

Before publishing changes, run `npm run lint`, `npm run typecheck` and `npm test`.

## Guides

[Staff setup](docs/admin.md) · [Chat flows](docs/flows.md) · [Database](docs/schema.md) · [Excel import](docs/excel-import.md)
