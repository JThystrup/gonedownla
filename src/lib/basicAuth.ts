import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

// Checks an "Authorization: Basic ..." header against the password. Any user
// name is accepted; only the password matters.
export function checkBasicAuth(
  header: string | null,
  password: string,
): boolean {
  if (!header?.startsWith("Basic ")) return false;
  let decoded: string;
  try {
    decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  } catch {
    return false;
  }
  const colon = decoded.indexOf(":");
  if (colon < 0) return false;
  // Comparing fixed-length digests keeps the check constant-time
  return timingSafeEqual(digest(decoded.slice(colon + 1)), digest(password));
}
