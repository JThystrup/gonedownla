// The per-lift pages (/lifts) stay hidden until next season. Set
// SHOW_LIFT_PAGES=true to turn them on; anything else leaves the site as the
// gondola page only. Read per request, so no rebuild is needed to flip it.
export function liftPagesEnabled(): boolean {
  return process.env.SHOW_LIFT_PAGES === "true";
}
