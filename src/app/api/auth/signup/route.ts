import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, createSession } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";

const schema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, "비밀번호는 8자 이상이어야 합니다."),
  displayName: z.string().trim().min(1).max(80),
  roles: z.array(z.enum(["ARTIST", "GALLERY"])).max(2).optional().default([]),
  agreeTerms: z.literal(true, "이용약관에 동의해야 합니다."),
  agreePrivacy: z.literal(true, "개인정보처리방침에 동의해야 합니다."),
});

export async function POST(req: NextRequest) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });
  const { email, password, displayName, roles } = parsed.data;

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return jsonError(409, "EMAIL_ALREADY_REGISTERED");

  const passwordHash = await hashPassword(password);
  const agreedAt = new Date();
  const user = await db.user.create({
    data: {
      email,
      passwordHash,
      displayName,
      termsAgreedAt: agreedAt,
      privacyAgreedAt: agreedAt,
      roles: { create: roles.map((role) => ({ role })) },
    },
  });

  if (roles.includes("ARTIST")) {
    await db.artist.create({ data: { userId: user.id, name: displayName } }).catch(() => undefined);
  }

  await createSession(user.id, req.headers.get("user-agent"));

  return NextResponse.json({ id: user.id, email: user.email, displayName: user.displayName }, { status: 201 });
}
