import { clockToMinutes, tahoeMinutes } from "@/lib/tahoeTime";

// The feed switched from sentence case to snake_case in Nov 2024
export const OPEN_STATUSES = [
  "Open",
  "No Offload at KT-22",
  "open",
  "no_offload_at_kt22",
];

// For per-lift opening times. Treeline Cirque often runs to its mid station
// only, which still counts as the lift opening that day.
export const RUNNING_STATUSES = [...OPEN_STATUSES, "open_to_mid_station_only"];

export type StatusKind = "open" | "hold" | "closed" | "scheduled";

export function statusKind(status: string | null | undefined): StatusKind {
  if (!status) return "closed";
  if (OPEN_STATUSES.includes(status)) return "open";
  const s = status.toLowerCase();
  if (s === "scheduled") return "scheduled";
  if (s.includes("hold")) return "hold";
  return "closed";
}

// "wind_hold" -> "Wind hold"; "Open" stays "Open"; KT-22 keeps its name
export function prettyStatus(status: string): string {
  if (status === "no_offload_at_kt22") return "No offload at KT-22";
  const s = status.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Big status word for each kind
export const STATUS_HEADLINES: Record<StatusKind, string> = {
  open: "Open",
  hold: "On hold",
  closed: "Closed",
  scheduled: "Not open yet",
};

export type Tone = "good" | "warning" | "critical" | "neutral";

// Like statusKind, but a lift running to its mid station counts as open
export function liftKind(status: string | null | undefined): StatusKind {
  return status && RUNNING_STATUSES.includes(status)
    ? "open"
    : statusKind(status);
}

// A lift's status as of a poll, in words. The feed says "scheduled" whenever
// a lift is due to run next (overnight too), so say when instead.
export function liftStatusLabel(poll: {
  status: string;
  within_hours: boolean | null;
  planned_open: string | null;
  created_at: Date | string | null;
}): string {
  if (poll.status.toLowerCase() === "scheduled") {
    if (poll.within_hours) return "Not open yet";
    // Before today's opening we know the time; after closing it's tomorrow's
    const open = poll.planned_open ? clockToMinutes(poll.planned_open) : null;
    if (
      open !== null &&
      poll.created_at &&
      tahoeMinutes(poll.created_at) < open
    ) {
      return `Opens ${poll.planned_open}`;
    }
    return "Scheduled to open";
  }
  return prettyStatus(poll.status);
}
