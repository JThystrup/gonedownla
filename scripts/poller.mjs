// Calls this app's own /api/cron every POLL_INTERVAL_SECONDS (default 300),
// so a single container both serves the site and records the lift statuses.
// Started alongside `next start` by the Dockerfile; does nothing unless ENABLE_POLLER=1.

if (process.env.ENABLE_POLLER !== "1") process.exit(0);

const port = process.env.PORT || 3000;
const url = `http://127.0.0.1:${port}/api/cron`;
const intervalMs = Number(process.env.POLL_INTERVAL_SECONDS || 300) * 1000;
const secret = process.env.CRON_SECRET;

if (!secret) {
  console.error("[poller] CRON_SECRET is not set; not polling");
  process.exit(0);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function poll() {
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(60_000),
    });
    const body = await res.text();
    console.log(
      `[poller] ${new Date().toISOString()} ${res.status} ${body.slice(0, 200)}`,
    );
  } catch (error) {
    console.error(
      `[poller] ${new Date().toISOString()} failed:`,
      error.message,
    );
  }
}

// Give `next start` a moment to come up before the first poll.
await sleep(15_000);
for (;;) {
  const started = Date.now();
  await poll();
  await sleep(Math.max(0, intervalMs - (Date.now() - started)));
}
