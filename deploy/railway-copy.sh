#!/bin/sh
# Copies the live database from this server's Docker Compose stack into Railway's Postgres.
# Run on the old server, from the repo folder that holds deploy/docker-compose.yml:
#
#   sh railway-copy.sh copy "$RAILWAY_DB_URL"   # once, before turning the Railway poller on
#   sh railway-copy.sh sync "$RAILWAY_DB_URL"   # after Railway has polled a few times:
#                                               # fills the rows this server polled in between
#
# RAILWAY_DB_URL is the Railway Postgres service's DATABASE_PUBLIC_URL.
set -eu

mode=${1:?usage: railway-copy.sh copy|sync RAILWAY_DB_URL}
url=${2:?usage: railway-copy.sh copy|sync RAILWAY_DB_URL}

compose="docker compose -f deploy/docker-compose.yml --env-file deploy/.env"
local_psql() { $compose exec -T db psql -U gonedownla -d gonedownla -v ON_ERROR_STOP=1 "$@"; }
remote_psql() { $compose exec -T db psql "$url" -v ON_ERROR_STOP=1 "$@"; }

case $mode in
copy)
  existing=$(remote_psql -tAc "select count(*) from information_schema.tables where table_name in ('statuses','lift_statuses')")
  if [ "$existing" != 0 ]; then
    echo "Railway database already has the tables; not copying over them." >&2
    exit 1
  fi
  # Dump to a file first: plain sh has no pipefail, so a failed pg_dump in a pipe would go unnoticed.
  dump=$(mktemp)
  trap 'rm -f "$dump"' EXIT
  $compose exec -T db pg_dump -U gonedownla --no-owner --no-acl gonedownla >"$dump"
  # Remember where the copied rows end, so `sync` knows which rows to fill in later.
  cat >>"$dump" <<'SQL'
create table public.railway_copy_marker as select
  now() as copied_at,
  coalesce((select max(created_at) from public.statuses), '-infinity') as statuses_max,
  coalesce((select max(created_at) from public.lift_statuses), '-infinity') as lift_statuses_max;
SQL
  # Restore and marker in one transaction: if anything fails, Railway stays empty
  # and `copy` can simply be run again.
  remote_psql -q -1 -f - <"$dump"
  remote_psql -c "select (select count(*) from statuses) as statuses, (select count(*) from lift_statuses) as lift_statuses, * from railway_copy_marker"
  ;;
sync)
  rows=$(mktemp)
  trap 'rm -f "$rows"' EXIT
  for table in statuses lift_statuses; do
    if [ $table = statuses ]; then
      cols="status, within_hours, created_at"
    else
      cols="lift_id, lift_name, mountain_area_id, mountain_area_name, lift_type, status, within_hours, planned_open, planned_close, wait_time, created_at"
    fi
    # The gap: after the last copied row, before Railway's own first poll.
    # Safe to run again: a second run finds nothing left in the gap.
    from=$(remote_psql -tAc "select ${table}_max from railway_copy_marker")
    to=$(remote_psql -tAc "select coalesce(min(created_at), now()) from $table where created_at > '$from'")
    echo "$table: filling rows after $from and before $to"
    local_psql -c "\\copy (select $cols from $table where created_at > '$from' and created_at < '$to' order by created_at) to stdout" >"$rows"
    remote_psql -c "\\copy $table ($cols) from stdin" <"$rows"
  done
  remote_psql -c "select (select count(*) from statuses) as statuses, (select count(*) from lift_statuses) as lift_statuses"
  ;;
*)
  echo "usage: railway-copy.sh copy|sync RAILWAY_DB_URL" >&2
  exit 1
  ;;
esac
