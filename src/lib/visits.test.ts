import { describe, expect, it } from "vitest";

import { checkBasicAuth } from "./basicAuth";
import { clientIp, isHumanVisit, referrerHost, visitorId } from "./visits";

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";

describe("isHumanVisit", () => {
  const visit = (userAgent: string | null, extra = {}) =>
    isHumanVisit({ userAgent, ip: "203.0.113.5", prefetch: false, ...extra });

  it("counts real browsers", () => {
    expect(visit(CHROME)).toBe(true);
    expect(visit(IPHONE)).toBe(true);
  });

  it("leaves out bots, scripts and health checks", () => {
    expect(
      visit(
        "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      ),
    ).toBe(false);
    expect(visit("curl/8.5.0")).toBe(false);
    expect(visit("RailwayHealthCheck/1.0")).toBe(false);
    expect(
      visit(
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
      ),
    ).toBe(false);
    expect(
      visit(
        "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      ),
    ).toBe(false);
    expect(visit(null)).toBe(false);
  });

  it("leaves out prefetches and requests with no address", () => {
    expect(visit(CHROME, { prefetch: true })).toBe(false);
    expect(visit(CHROME, { ip: null })).toBe(false);
  });
});

describe("visitorId", () => {
  it("is stable for one person and differs across people and salts", () => {
    const a = visitorId("salt", "203.0.113.5", CHROME);
    expect(a).toHaveLength(32);
    expect(visitorId("salt", "203.0.113.5", CHROME)).toBe(a);
    expect(visitorId("salt", "203.0.113.6", CHROME)).not.toBe(a);
    expect(visitorId("salt", "203.0.113.5", IPHONE)).not.toBe(a);
    expect(visitorId("other", "203.0.113.5", CHROME)).not.toBe(a);
    expect(a).not.toContain("203");
  });
});

describe("referrerHost", () => {
  it("keeps only other sites' host names", () => {
    expect(
      referrerHost("https://www.reddit.com/r/tahoe/abc?x=1", "gonedownla.com"),
    ).toBe("reddit.com");
    expect(referrerHost("https://gonedownla.com/lifts", "gonedownla.com")).toBe(
      null,
    );
    expect(
      referrerHost("https://www.gonedownla.com/", "gonedownla.com:443"),
    ).toBe(null);
    expect(referrerHost(null, "gonedownla.com")).toBe(null);
    expect(referrerHost("not a url", "gonedownla.com")).toBe(null);
  });
});

describe("clientIp", () => {
  it("prefers Cloudflare's header, then the first forwarded address", () => {
    expect(clientIp("198.51.100.1", "10.0.0.1")).toBe("198.51.100.1");
    expect(clientIp(null, " 198.51.100.2 , 10.0.0.1")).toBe("198.51.100.2");
    expect(clientIp(null, null)).toBe(null);
  });
});

describe("checkBasicAuth", () => {
  const header = (s: string) => `Basic ${Buffer.from(s).toString("base64")}`;

  it("accepts the right password with any user name", () => {
    expect(checkBasicAuth(header("jake:hunter2"), "hunter2")).toBe(true);
    expect(checkBasicAuth(header(":hunter2"), "hunter2")).toBe(true);
    expect(checkBasicAuth(header("x:pa:ss"), "pa:ss")).toBe(true);
  });

  it("rejects wrong or missing passwords", () => {
    expect(checkBasicAuth(header("jake:nope"), "hunter2")).toBe(false);
    expect(checkBasicAuth(header("hunter2"), "hunter2")).toBe(false);
    expect(checkBasicAuth(null, "hunter2")).toBe(false);
    expect(checkBasicAuth("Bearer hunter2", "hunter2")).toBe(false);
  });
});
