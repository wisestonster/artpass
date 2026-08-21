import { NextResponse, type NextRequest } from "next/server";
import { verifyCsrf } from "@/lib/csrf";

export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, ...extra }, { status });
}

/** Returns a 403 NextResponse if the CSRF double-submit check fails, otherwise null. */
export function checkCsrf(req: NextRequest): NextResponse | null {
  if (!verifyCsrf(req)) return jsonError(403, "CSRF_CHECK_FAILED");
  return null;
}
