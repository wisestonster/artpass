import { NextResponse, type NextRequest } from "next/server";
import { CSRF_COOKIE_NAME } from "@/lib/csrf";

export function proxy(req: NextRequest) {
  const res = NextResponse.next();
  if (!req.cookies.get(CSRF_COOKIE_NAME)) {
    const token = crypto.randomUUID().replace(/-/g, "");
    res.cookies.set(CSRF_COOKIE_NAME, token, {
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  }
  return res;
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico).*)",
};
