import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { generatePublicId } from "@/lib/ids";
import { logAudit } from "@/lib/audit";

const createSchema = z.object({
  title: z.string().trim().min(1).max(200),
  artistName: z.string().trim().min(1).max(120),
  creationYear: z.number().int().min(1000).max(3000).nullable().optional(),
  medium: z.string().trim().max(200).nullable().optional(),
  styleCategory: z.string().trim().max(80).nullable().optional(),
  widthCm: z.number().positive().nullable().optional(),
  heightCm: z.number().positive().nullable().optional(),
  depthCm: z.number().positive().nullable().optional(),
  dimensionUnit: z.string().trim().max(10).nullable().optional(),
  editionInfo: z.string().trim().max(120).nullable().optional(),
  storageLocationNote: z.string().trim().max(300).nullable().optional(),
});

export async function POST(req: NextRequest) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });

  const artwork = await db.artwork.create({
    data: {
      publicId: generatePublicId(),
      status: "DRAFT",
      createdByUserId: user.id,
      ...parsed.data,
    },
  });

  await db.ownership.create({ data: { artworkId: artwork.id, ownerUserId: user.id } }).catch(() => undefined);

  await logAudit({ actorUserId: user.id, action: "ARTWORK_DRAFT_CREATED", targetType: "ARTWORK", targetId: artwork.id });

  return NextResponse.json(artwork, { status: 201 });
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");

  const scope = req.nextUrl.searchParams.get("scope") ?? "mine";

  if (scope === "review-queue") {
    if (!isRegistrar(user)) return jsonError(403, "FORBIDDEN");
    const artworks = await db.artwork.findMany({
      where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } },
      orderBy: { updatedAt: "asc" },
    });
    return NextResponse.json(artworks);
  }

  if (scope === "mint-queue") {
    if (!isRegistrar(user)) return jsonError(403, "FORBIDDEN");
    const artworks = await db.artwork.findMany({ where: { status: "APPROVED" }, orderBy: { updatedAt: "asc" } });
    return NextResponse.json(artworks);
  }

  if (scope === "all") {
    if (!isRegistrar(user)) return jsonError(403, "FORBIDDEN");
    const artworks = await db.artwork.findMany({ orderBy: { updatedAt: "desc" }, take: 200 });
    return NextResponse.json(artworks);
  }

  // scope === "mine": created by me, or I currently own them
  const owned = await db.ownership.findMany({ where: { ownerUserId: user.id, endedAt: null }, select: { artworkId: true } });
  const artworks = await db.artwork.findMany({
    where: { OR: [{ createdByUserId: user.id }, { id: { in: owned.map((o) => o.artworkId) } }] },
    orderBy: { updatedAt: "desc" },
  });
  return NextResponse.json(artworks);
}
