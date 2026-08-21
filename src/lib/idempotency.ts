import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";

/**
 * Wraps a mutating handler with idempotency-key semantics: if this (key, endpoint) pair was
 * already handled, the stored response is replayed verbatim instead of re-running the handler
 * (guards double-submit on registration submit / mint / transfer execute).
 */
export async function withIdempotency<T>(
  key: string,
  endpoint: string,
  requestBody: unknown,
  handler: () => Promise<{ status: number; body: T }>,
): Promise<{ status: number; body: T; replayed: boolean }> {
  const requestHash = createHash("sha256").update(JSON.stringify(requestBody ?? null)).digest("hex");

  const existing = await db.idempotencyKey.findUnique({ where: { key_endpoint: { key, endpoint } } });
  if (existing) {
    if (existing.requestHash !== requestHash) {
      return {
        status: 409,
        body: { error: "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD" } as T,
        replayed: true,
      };
    }
    return {
      status: existing.responseStatus ?? 200,
      body: JSON.parse(existing.responseSnapshot ?? "null") as T,
      replayed: true,
    };
  }

  const result = await handler();

  await db.idempotencyKey
    .create({
      data: {
        key,
        endpoint,
        requestHash,
        responseStatus: result.status,
        responseSnapshot: JSON.stringify(result.body),
      },
    })
    .catch(() => undefined); // best-effort; a race here just means the next retry re-runs the handler

  return { ...result, replayed: false };
}
