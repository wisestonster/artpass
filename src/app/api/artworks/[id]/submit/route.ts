import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { withIdempotency } from "@/lib/idempotency";
import { assertArtworkTransition, InvalidTransitionError } from "@/lib/workflow/registration";
import { logAudit } from "@/lib/audit";

const REQUIRED_MEDIA_KINDS = ["FRONT"];

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  const { id } = await params;

  const idempotencyKey = req.headers.get("idempotency-key");
  if (!idempotencyKey) return jsonError(400, "IDEMPOTENCY_KEY_REQUIRED");

  const artwork = await db.artwork.findUnique({ where: { id }, include: { media: true } });
  if (!artwork) return jsonError(404, "ARTWORK_NOT_FOUND");
  if (artwork.createdByUserId !== user.id) return jsonError(403, "FORBIDDEN");

  const result = await withIdempotency(idempotencyKey, "artworks.submit", { id }, async (): Promise<{
    status: number;
    body: Record<string, unknown>;
  }> => {
    if (!["DRAFT"].includes(artwork.status)) {
      return { status: 409, body: { error: "ARTWORK_NOT_IN_DRAFT", status: artwork.status } };
    }

    const missingFields: string[] = [];
    if (!artwork.title) missingFields.push("title");
    if (!artwork.artistName) missingFields.push("artistName");
    if (!artwork.creationYear) missingFields.push("creationYear");
    if (!artwork.medium) missingFields.push("medium");
    if (!artwork.widthCm || !artwork.heightCm) missingFields.push("dimensions");
    const mediaKinds = new Set(artwork.media.map((m) => m.kind));
    const missingMedia = REQUIRED_MEDIA_KINDS.filter((k) => !mediaKinds.has(k));

    if (missingFields.length > 0 || missingMedia.length > 0) {
      return { status: 422, body: { error: "REGISTRATION_INCOMPLETE", missingFields, missingMedia } };
    }

    try {
      assertArtworkTransition(artwork.status, "SUBMITTED");
    } catch (err) {
      if (err instanceof InvalidTransitionError) return { status: 409, body: { error: "INVALID_TRANSITION" } };
      throw err;
    }

    const version = (await db.artworkRegistration.count({ where: { artworkId: id } })) + 1;

    const [registration] = await db.$transaction([
      db.artworkRegistration.create({
        data: {
          artworkId: id,
          version,
          status: "SUBMITTED",
          submittedByUserId: user.id,
          submittedAt: new Date(),
        },
      }),
      db.artwork.update({ where: { id }, data: { status: "SUBMITTED" } }),
    ]);

    await logAudit({
      actorUserId: user.id,
      action: "ARTWORK_SUBMITTED",
      targetType: "ARTWORK",
      targetId: id,
      metadata: { version },
    });

    return { status: 200, body: { artworkId: id, registrationId: registration.id, version, status: "SUBMITTED" } };
  });

  return NextResponse.json(result.body, { status: result.status });
}
