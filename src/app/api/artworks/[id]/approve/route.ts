import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { assertArtworkTransition, InvalidTransitionError } from "@/lib/workflow/registration";
import { logAudit, notify } from "@/lib/audit";

const schema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  comment: z.string().trim().max(1000).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  if (!isRegistrar(user)) return jsonError(403, "FORBIDDEN");
  const { id } = await params;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });
  const { decision, comment } = parsed.data;
  if (decision === "REJECTED" && !comment) return jsonError(400, "REJECTION_COMMENT_REQUIRED");

  const artwork = await db.artwork.findUnique({
    where: { id },
    include: { registrations: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (!artwork) return jsonError(404, "ARTWORK_NOT_FOUND");
  const registration = artwork.registrations[0];
  if (!registration) return jsonError(409, "NO_REGISTRATION_TO_REVIEW");

  try {
    assertArtworkTransition(artwork.status, decision);
  } catch (err) {
    if (err instanceof InvalidTransitionError) {
      return jsonError(409, "INVALID_TRANSITION", { status: artwork.status });
    }
    throw err;
  }

  await db.$transaction([
    db.registrationReview.create({
      data: { registrationId: registration.id, reviewerUserId: user.id, decision, comment },
    }),
    db.artworkRegistration.update({ where: { id: registration.id }, data: { status: decision } }),
    db.artwork.update({ where: { id }, data: { status: decision } }),
  ]);

  await logAudit({
    actorUserId: user.id,
    action: decision === "APPROVED" ? "ARTWORK_APPROVED" : "ARTWORK_REJECTED",
    targetType: "ARTWORK",
    targetId: id,
    metadata: { comment },
  });

  await notify({
    userId: registration.submittedByUserId,
    type: decision === "APPROVED" ? "ARTWORK_APPROVED" : "ARTWORK_REJECTED",
    payload: { artworkId: id, comment },
  });

  return NextResponse.json({ artworkId: id, status: decision });
}
