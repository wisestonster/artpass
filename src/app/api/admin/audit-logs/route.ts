import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { jsonError } from "@/lib/api-route";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  if (!isRegistrar(user)) return jsonError(403, "FORBIDDEN");

  const targetType = req.nextUrl.searchParams.get("targetType") ?? undefined;
  const targetId = req.nextUrl.searchParams.get("targetId") ?? undefined;

  const logs = await db.auditLog.findMany({
    where: { ...(targetType ? { targetType } : {}), ...(targetId ? { targetId } : {}) },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { actor: { select: { id: true, displayName: true, email: true } } },
  });

  return NextResponse.json(logs);
}
