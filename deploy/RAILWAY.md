# Hosting gonedownla on Railway

One Railway project with two services:

- **Postgres** (Railway's PostgreSQL template).
- **gonedownla**: this repo, built from the `Dockerfile` (settings in `railway.json`).
  The same container also runs `scripts/poller.mjs`, which calls `/api/cron` every
  5 minutes when `ENABLE_POLLER=1`. No separate cron service is needed.
  Before each deploy, Railway runs `drizzle-kit migrate` (`preDeployCommand` in `railway.json`).
  Both migrations use `IF NOT EXISTS`, so this is safe on the copied database.

Expected cost: the Hobby plan, $5/month, which includes $5 of usage; this app should fit in it.

## Variables on the gonedownla service

| Variable          | Value                                                      |
| ----------------- | ---------------------------------------------------------- |
| `DATABASE_URL`    | `${{Postgres.DATABASE_URL}}`                               |
| `CRON_SECRET`     | a long random string (`openssl rand -hex 32`)              |
| `ENABLE_POLLER`   | `0` until the old database is copied, then `1`             |
| `SHOW_LIFT_PAGES` | leave unset (per-lift pages stay hidden until next season) |
| `STATS_PASSWORD`  | password for the private visitor stats at `/internal`      |
| `VISITOR_SALT`    | optional; a long random string for the visitor hash        |

## Private visitor stats

`/internal` shows unique visitors per day, new vs returning, pages, referring sites and
countries. The browser asks for a password: any user name, and `STATS_PASSWORD` as the
password. Without `STATS_PASSWORD` the page doesn't exist (404). It is never linked from
the site and asks search engines not to index it.

Each page view by a real browser (bots, link previews, health checks and prefetches are
left out) is stored in `page_views` with a 32-character keyed hash of IP + browser
(`VISITOR_SALT`, or `CRON_SECRET` if that isn't set), never the IP itself. Changing the
salt makes everyone count as new from then on.

## Moving from the old server without losing polls

1. Create the project with only Postgres first, and copy its `DATABASE_PUBLIC_URL`.
2. On the old server, in `~/gonedownla`:
   `sh railway-copy.sh copy "<DATABASE_PUBLIC_URL>"` (copies both tables and notes where the copy ends).
3. Add the gonedownla service from GitHub, set the variables, with `ENABLE_POLLER=1`.
   Check its `*.up.railway.app` address and the `[poller]` lines in its logs.
4. Point gonedownla.com at Railway (below).
5. On the old server: `sh railway-copy.sh sync "<DATABASE_PUBLIC_URL>"`. It copies the polls
   the old server made after step 2 and before Railway's first poll. Running it twice is safe.
6. Stop the old stack: `docker compose -f deploy/docker-compose.yml --env-file deploy/.env down`
   (keeps its database volume, in case).

## Pointing gonedownla.com at Railway (DNS on Cloudflare)

1. gonedownla service → Settings → Networking → Custom Domain → `gonedownla.com` (port 3000 is
   not needed; Railway sets `PORT`). Railway shows a CNAME target and a TXT record.
2. In Cloudflare DNS, delete the tunnel's CNAME records for `gonedownla.com` and `www`, then add:
   CNAME `@` → the Railway target (proxied), the TXT record, and CNAME `www` → `@` (proxied).
3. Cloudflare SSL/TLS mode must be **Full** (not Full (strict)).
4. Optional: a Cloudflare redirect rule from `www.gonedownla.com/*` to `https://gonedownla.com/$1`.
