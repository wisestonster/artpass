import { NextResponse, type NextRequest } from "next/server";
import { keccak256, toBytes, getAddress } from "viem";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { withIdempotency } from "@/lib/idempotency";
import { assertArtworkTransition, InvalidTransitionError } from "@/lib/workflow/registration";
import { buildCertificatePayload, hashCertificatePayload, canonicalJsonBuffer, type CertificateImageRef } from "@/lib/certificate";
import { saveGeneratedDocument } from "@/lib/storage";
import { registerArtworkOnChain, getDeployment } from "@/lib/chain";
import { logAudit, notify } from "@/lib/audit";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  if (!isRegistrar(user)) return jsonError(403, "FORBIDDEN");
  const { id } = await params;

  const idempotencyKey = req.headers.get("idempotency-key");
  if (!idempotencyKey) return jsonError(400, "IDEMPOTENCY_KEY_REQUIRED");

  const result = await withIdempotency(idempotencyKey, "artworks.mint", { id }, async (): Promise<{
    status: number;
    body: Record<string, unknown>;
  }> => {
    const artwork = await db.artwork.findUnique({
      where: { id },
      include: {
        registrations: { orderBy: { version: "desc" }, take: 1 },
        nftToken: true,
        media: { include: { documentFile: { select: { id: true, sha256: true } } } },
      },
    });
    if (!artwork) return { status: 404, body: { error: "ARTWORK_NOT_FOUND" } };

    if (artwork.status === "REGISTERED" && artwork.nftToken) {
      return { status: 200, body: { artworkId: id, tokenId: artwork.nftToken.tokenId, alreadyMinted: true } };
    }
    if (artwork.status !== "APPROVED") {
      return { status: 409, body: { error: "ARTWORK_NOT_APPROVED", status: artwork.status } };
    }

    const registration = artwork.registrations[0];
    if (!registration) return { status: 409, body: { error: "NO_APPROVED_REGISTRATION" } };

    const submitterWallet = await db.walletConnection.findFirst({
      where: { userId: registration.submittedByUserId, disconnectedAt: null },
    });
    if (!submitterWallet) {
      return {
        status: 409,
        body: { error: "SUBMITTER_WALLET_NOT_CONNECTED", detail: "등록 신청자의 지갑이 연결되어 있지 않습니다." },
      };
    }

    try {
      assertArtworkTransition(artwork.status, "MINTING");
    } catch (err) {
      if (err instanceof InvalidTransitionError) return { status: 409, body: { error: "INVALID_TRANSITION" } };
      throw err;
    }
    await db.artwork.update({ where: { id }, data: { status: "MINTING" } });

    try {
      // 1. Build + hash the canonical certificate payload (v1, no tokenId yet — see certificate.ts).
      //    The stored file is the exact canonical JSON bytes that were hashed, so a verifier who
      //    downloads and rehashes it always gets a byte-for-byte match against documentHash.
      const issuedAt = new Date();
      const frontMedia = artwork.media.find((m) => m.kind === "FRONT");
      const frontImage: CertificateImageRef | null = frontMedia
        ? { documentFileId: frontMedia.documentFile.id, sha256: frontMedia.documentFile.sha256 }
        : null;
      const payload = buildCertificatePayload(artwork, 1, issuedAt, frontImage);
      const documentHash = hashCertificatePayload(payload);

      const documentFile = await saveGeneratedDocument({
        artworkId: id,
        documentVersion: 1,
        kind: "CERTIFICATE",
        ext: "json",
        mimeType: "application/json",
        buffer: canonicalJsonBuffer(payload),
        accessLevel: "PUBLIC",
        uploadedByUserId: user.id,
      });

      // 2. Commit the hash on-chain and mint to the submitter's connected wallet.
      const artworkIdHash = keccak256(toBytes(artwork.publicId));
      const mintResult = await registerArtworkOnChain({
        artworkIdHash,
        documentHash,
        cid: documentFile.cidLocal,
        to: getAddress(submitterWallet.address),
      });

      const deployment = getDeployment();

      await db.$transaction([
        db.nftToken.create({
          data: {
            artworkId: id,
            tokenId: mintResult.tokenId,
            contractAddress: deployment.address,
            chainId: deployment.chainId,
            mintTxHash: mintResult.txHash,
          },
        }),
        db.blockchainTransaction.create({
          data: {
            txHash: mintResult.txHash,
            kind: "MINT",
            status: "CONFIRMED",
            artworkId: id,
            blockNumber: mintResult.blockNumber,
            confirmedAt: new Date(),
          },
        }),
        db.chainEvent.create({
          data: {
            txHash: mintResult.txHash,
            logIndex: 0,
            eventName: "ArtworkRegistered",
            blockNumber: mintResult.blockNumber,
            blockTimestamp: new Date(),
            artworkId: id,
            payload: JSON.stringify({ tokenId: mintResult.tokenId, documentHash, cid: documentFile.cidLocal }),
          },
        }),
        db.certificate.create({
          data: {
            artworkId: id,
            currentVersion: 1,
            versions: {
              create: {
                version: 1,
                documentFileId: documentFile.id,
                documentHash,
                cidLocal: documentFile.cidLocal,
                issuedAt,
              },
            },
          },
        }),
        db.artwork.update({ where: { id }, data: { status: "REGISTERED" } }),
      ]);

      // Ownership ledger already has an entry from draft creation for the creator; if the
      // registering party differs from the artwork creator, close that entry and open one
      // for the actual minted-to owner.
      const openOwnership = await db.ownership.findFirst({ where: { artworkId: id, endedAt: null } });
      if (openOwnership && openOwnership.ownerUserId !== registration.submittedByUserId) {
        await db.ownership.update({ where: { id: openOwnership.id }, data: { endedAt: issuedAt } });
        await db.ownership.create({
          data: { artworkId: id, ownerUserId: registration.submittedByUserId, startedAt: issuedAt },
        });
      } else if (!openOwnership) {
        await db.ownership.create({ data: { artworkId: id, ownerUserId: registration.submittedByUserId } });
      }

      await logAudit({
        actorUserId: user.id,
        action: "ARTWORK_MINTED",
        targetType: "ARTWORK",
        targetId: id,
        metadata: { tokenId: mintResult.tokenId, txHash: mintResult.txHash },
      });
      await notify({
        userId: registration.submittedByUserId,
        type: "ARTWORK_MINTED",
        payload: { artworkId: id, tokenId: mintResult.tokenId },
      });

      return {
        status: 200,
        body: {
          artworkId: id,
          tokenId: mintResult.tokenId,
          txHash: mintResult.txHash,
          contractAddress: deployment.address,
          chainId: deployment.chainId,
          documentHash,
        },
      };
    } catch (err) {
      await db.artwork.update({ where: { id }, data: { status: "APPROVED" } });
      await db.blockchainTransaction.create({
        data: {
          kind: "MINT",
          status: "FAILED",
          artworkId: id,
          errorMessage: err instanceof Error ? err.message : String(err),
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: "ARTWORK_MINT_FAILED",
        targetType: "ARTWORK",
        targetId: id,
        metadata: { error: err instanceof Error ? err.message : String(err) },
      });
      return {
        status: 502,
        body: { error: "CHAIN_TX_FAILED", detail: err instanceof Error ? err.message : String(err) },
      };
    }
  });

  return NextResponse.json(result.body, { status: result.status });
}
