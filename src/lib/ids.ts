import { randomBytes } from "node:crypto";

/** Public-facing artwork identifier used in QR/verify URLs — not a database primary key. */
export function generatePublicId(): string {
  return `AP-${randomBytes(5).toString("hex").toUpperCase()}`;
}
