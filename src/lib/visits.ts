import { createHash } from "node:crypto";

// User agents that are not a person reading the page: crawlers, link
// previews, uptime checks, Railway's health check and scripts.
const BOT_UA =
  /bot|crawl|spider|slurp|preview|monitor|uptime|health|check|curl|wget|python|httpx|axios|node-fetch|undici|go-http|java\/|okhttp|libwww|headless|lighthouse|pagespeed|facebookexternalhit|embedly|whatsapp|vercel|railway|scan|fetch/i;

export interface VisitHeaders {
  userAgent: string | null;
  ip: string | null;
  // Set on Next.js link prefetches and Chrome speculative loads
  prefetch: boolean;
}

// Whether a request looks like a real person in a browser
export function isHumanVisit({ userAgent, ip, prefetch }: VisitHeaders) {
  if (prefetch || !ip || !userAgent) return false;
  if (!/^Mozilla\//.test(userAgent)) return false;
  return !BOT_UA.test(userAgent);
}

// The same person on the same browser gets the same id, so they count once.
// It is a keyed hash: without the secret salt the IP can't be recovered.
export function visitorId(salt: string, ip: string, userAgent: string) {
  return createHash("sha256")
    .update(`${salt}\n${ip}\n${userAgent}`)
    .digest("hex")
    .slice(0, 32);
}

// The referring site's host name, or null for direct visits and the site's
// own pages
export function referrerHost(
  referrer: string | null,
  ownHost: string | null,
): string | null {
  if (!referrer) return null;
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    const own = ownHost?.split(":")[0].replace(/^www\./, "");
    if (!host || host === own) return null;
    return host.slice(0, 255);
  } catch {
    return null;
  }
}

// The first address in X-Forwarded-For, used when Cloudflare's header is
// missing
export function clientIp(
  cfConnectingIp: string | null,
  forwardedFor: string | null,
): string | null {
  const ip = cfConnectingIp ?? forwardedFor?.split(",")[0];
  return ip?.trim() || null;
}
