import "server-only";
import type { NextRequest } from "next/server";

export const CSRF_COOKIE_NAME = process.env.CSRF_COOKIE_NAME ?? "artpass_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

/**
 * Double-submit cookie check: the csrf cookie is readable JS-side (not HttpOnly) and must be
 * echoed back on the mutating request header by our own fetch wrapper (src/lib/api-client.ts).
 * A cross-site form/script can trigger the request but cannot read our cookie to produce a
 * matching header, so mismatched/missing pairs are rejected.
 */
export function verifyCsrf(req: NextRequest): boolean {
  const cookieValue = req.cookies.get(CSRF_COOKIE_NAME)?.value;
  const headerValue = req.headers.get(CSRF_HEADER_NAME);
  return !!cookieValue && !!headerValue && cookieValue === headerValue;
}
