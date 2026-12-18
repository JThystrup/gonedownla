// Calls this app's own /api/cron every POLL_INTERVAL_SECONDS (default 300), on the clock,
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

async function poll(attempt = 1) {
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
    // Right after a (re)start `next start` may not be listening yet: try again shortly.
    // Only when the app refused the connection; a timed-out request may still have recorded the poll.
    if (error.cause?.code === "ECONNREFUSED" && attempt < 4) {
      await sleep(5_000);
      await poll(attempt + 1);
    }
  }
}

// Poll on the clock (every 5 minutes at :00, :05, ... by default), not relative to when the
// container started, so a redeploy keeps the same schedule. A slot is only recorded twice
// if the old and new containers are both running when it comes up.
const msUntilNextSlot = () => intervalMs - (Date.now() % intervalMs);

for (;;) {
  await sleep(msUntilNextSlot());
  await poll();
}
