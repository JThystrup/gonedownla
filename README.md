# GoneDownLa

An unofficial tracker for the Palisades Tahoe Base to Base gondola: its planned hours from the resort's public lift feed, next to what it actually did.

## How it works

- `GET /api/cron` (with `Authorization: Bearer $CRON_SECRET`) fetches the lift feed, works out whether it's within the gondola's planned hours, and saves one row to the `statuses` table. Something calls it every 5 minutes.
- The home page (`src/app/page.tsx`) shows the live status, uptime during planned hours (today, this season, all time), today's planned vs actual timeline, the last 30 days and each season.
- Uptime = checks that found it open ÷ checks during planned hours. Checks that still say "scheduled" after opening time are skipped, since the feed lags a few minutes.

## Running it

Needs Node 24 (see `.nvmrc`), pnpm and Postgres.

```bash
pnpm install
# put DATABASE_URL and CRON_SECRET in .env.local
psql "$DATABASE_URL" -f drizzle/0000_loving_bishop.sql
pnpm dev
```

In development `/api/cron` skips the secret check, so you can open it in a browser to record a poll.

## Checks

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
```

CI runs all four on every pull request.
