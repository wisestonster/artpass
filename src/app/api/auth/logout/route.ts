import { NextResponse, type NextRequest } from "next/server";
import { destroySession } from "@/lib/auth";
import { checkCsrf } from "@/lib/api-route";

export async function POST(req: NextRequest) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  await destroySession();
  return NextResponse.json({ ok: true });
}
