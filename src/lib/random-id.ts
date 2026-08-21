"use client";

/**
 * UUID-like random ID generator safe for the browser regardless of secure-context status.
 * `crypto.randomUUID()` only exists in secure contexts (HTTPS/localhost) — over plain HTTP
 * (e.g. a dev tunnel domain) it's simply undefined and throws on call. `crypto.getRandomValues`
 * has no such restriction, so we build a v4-shaped UUID from it, falling back to Math.random
 * only if crypto itself is unavailable. Good enough for client-generated Idempotency-Key values,
 * which just need to be unique, not cryptographically unguessable.
 */
export function randomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    try {
      return crypto.randomUUID();
    } catch {
      // insecure context — fall through to getRandomValues
    }
  }
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}
