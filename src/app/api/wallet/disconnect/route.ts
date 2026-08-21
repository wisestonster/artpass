import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser, verifyPassword } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { logAudit } from "@/lib/audit";

// Disconnecting requires re-confirming the account password (email re-authentication per §5.2);
// reconnecting a (possibly different) wallet afterwards separately requires a fresh wallet
// signature via /api/wallet/connect — together this satisfies "재인증 + 새 서명 모두 필요".
const schema = z.object({ password: z.string().min(1) });

export async function POST(req: NextRequest) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });

  const record = await db.user.findUnique({ where: { id: user.id } });
  if (!record || !(await verifyPassword(parsed.data.password, record.passwordHash))) {
    return jsonError(401, "PASSWORD_INCORRECT");
  }

  const active = await db.walletConnection.findFirst({ where: { userId: user.id, disconnectedAt: null } });
  if (!active) return jsonError(404, "NO_ACTIVE_WALLET");

  await db.walletConnection.update({ where: { id: active.id }, data: { disconnectedAt: new Date() } });

  await logAudit({
    actorUserId: user.id,
    action: "WALLET_DISCONNECTED",
    targetType: "USER",
    targetId: user.id,
    metadata: { address: active.address },
  });

  return NextResponse.json({ ok: true });
}
