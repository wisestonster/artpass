import "server-only";
import { mkdir, writeFile, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { CID } from "multiformats/cid";
import * as raw from "multiformats/codecs/raw";
import { sha256 as mfSha256 } from "multiformats/hashes/sha2";
import { db } from "@/lib/db";

const STORAGE_ROOT = path.join(process.cwd(), "storage");
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

export class InvalidFileError extends Error {}

const ALLOWED_IMAGE_MIME: Record<string, { ext: string; magic: (buf: Buffer) => boolean }> = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": {
    ext: "png",
    magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  "image/webp": {
    ext: "webp",
    magic: (b) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP",
  },
};

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

async function computeLocalCid(bytes: Uint8Array): Promise<string> {
  const hash = await mfSha256.digest(bytes);
  return CID.createV1(raw.code, hash).toString();
}

async function persist(params: {
  artworkId: string;
  documentVersion: number;
  kind: string;
  ext: string;
  mimeType: string;
  buffer: Buffer;
  accessLevel: "PUBLIC" | "INTERNAL" | "SENSITIVE";
  uploadedByUserId: string;
}) {
  const fileId = randomUUID();
  const relDir = path.join("artworks", params.artworkId, String(params.documentVersion));
  const relPath = path.join(relDir, `${fileId}.${params.ext}`);
  await mkdir(path.join(STORAGE_ROOT, relDir), { recursive: true });
  await writeFile(path.join(STORAGE_ROOT, relPath), params.buffer);

  const sha256 = sha256Hex(params.buffer);
  const cidLocal = await computeLocalCid(params.buffer);

  return db.documentFile.create({
    data: {
      artworkId: params.artworkId,
      kind: params.kind,
      storagePath: relPath,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.byteLength,
      sha256,
      cidLocal,
      accessLevel: params.accessLevel,
      uploadedByUserId: params.uploadedByUserId,
    },
  });
}

/** Validates (MIME allowlist + magic-byte sniff + size cap) and stores a user-uploaded artwork image. */
export async function saveArtworkImage(params: {
  artworkId: string;
  documentVersion: number;
  kind: "FRONT" | "SIDE" | "DETAIL";
  mimeType: string;
  buffer: Buffer;
  accessLevel: "PUBLIC" | "INTERNAL" | "SENSITIVE";
  uploadedByUserId: string;
}) {
  const spec = ALLOWED_IMAGE_MIME[params.mimeType];
  if (!spec) throw new InvalidFileError(`허용되지 않는 파일 형식입니다: ${params.mimeType}`);
  if (params.buffer.byteLength === 0 || params.buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new InvalidFileError("파일 크기가 허용 범위를 벗어났습니다 (최대 15MB).");
  }
  if (!spec.magic(params.buffer)) {
    throw new InvalidFileError("파일 내용이 선언된 형식과 일치하지 않습니다.");
  }
  return persist({ ...params, ext: spec.ext });
}

/** Stores a server-generated document (certificate HTML). Not subject to upload validation. */
export async function saveGeneratedDocument(params: {
  artworkId: string;
  documentVersion: number;
  kind: string;
  ext: string;
  mimeType: string;
  buffer: Buffer;
  accessLevel: "PUBLIC" | "INTERNAL" | "SENSITIVE";
  uploadedByUserId: string;
}) {
  return persist(params);
}

export async function readStoredFile(relPath: string): Promise<Buffer> {
  return readFile(path.join(STORAGE_ROOT, relPath));
}

/** Removes all on-disk files for an artwork (all document versions). Best-effort — call after the DB rows are gone. */
export async function deleteArtworkStorage(artworkId: string): Promise<void> {
  await rm(path.join(STORAGE_ROOT, "artworks", artworkId), { recursive: true, force: true });
}
