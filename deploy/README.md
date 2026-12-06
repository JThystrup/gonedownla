# Self-hosting gonedownla

Runs the site, its Postgres database, a poller that calls `/api/cron` every 5 minutes,
and a Cloudflare Tunnel that serves the site on gonedownla.com. Only Docker and
`cloudflared` are needed on the host.

## One-time setup

```sh
git clone https://github.com/jthystrup/gonedownla.git && cd gonedownla

# Cloudflare Tunnel (login opens a link: pick gonedownla.com and Authorize)
cloudflared tunnel login
cloudflared tunnel create gonedownla
cloudflared tunnel route dns gonedownla gonedownla.com
cloudflared tunnel route dns gonedownla www.gonedownla.com

# Secrets
cp deploy/.env.example deploy/.env
sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" deploy/.env
sed -i "s/^CRON_SECRET=.*/CRON_SECRET=$(openssl rand -hex 32)/" deploy/.env
sed -i "s/^TUNNEL_TOKEN=.*/TUNNEL_TOKEN=$(cloudflared tunnel token gonedownla)/" deploy/.env
chmod 600 deploy/.env

docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
```

The app builds when it starts (about a minute), because the home page is rendered
from the database at build time. The table is created on the database's first start.

## Updating

```sh
git pull
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
```

## Checking

```sh
docker compose -f deploy/docker-compose.yml logs -f app cron tunnel
curl -s localhost:8082 | head
```
