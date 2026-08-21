import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { logAudit } from "@/lib/audit";

const schema = z.object({
  displayName: z.string().trim().min(1).max(80),
  artistBio: z.string().trim().max(1000).optional(),
});

export async function PATCH(req: NextRequest) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });
  const { displayName, artistBio } = parsed.data;

  await db.user.update({ where: { id: user.id }, data: { displayName } });

  if (hasRole(user, "ARTIST")) {
    await db.artist.upsert({
      where: { userId: user.id },
      update: { name: displayName, ...(artistBio !== undefined ? { bio: artistBio } : {}) },
      create: { userId: user.id, name: displayName, bio: artistBio },
    });
  }

  await logAudit({ actorUserId: user.id, action: "PROFILE_UPDATED", targetType: "USER", targetId: user.id });

  return NextResponse.json({ ok: true, displayName });
}
