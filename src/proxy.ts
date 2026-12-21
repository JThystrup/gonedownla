import { NextResponse, type NextRequest } from "next/server";

import { checkBasicAuth } from "@/lib/basicAuth";

// The private pages under /internal ask for a password (STATS_PASSWORD).
// Without that variable they don't exist at all.
export function proxy(request: NextRequest) {
  const password = process.env.STATS_PASSWORD;
  if (!password) {
    return new NextResponse("Not found", { status: 404 });
  }
  if (checkBasicAuth(request.headers.get("authorization"), password)) {
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  return new NextResponse("Password required", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="gonedownla stats", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  });
}

export const config = {
  matcher: ["/internal", "/internal/:path*"],
};
