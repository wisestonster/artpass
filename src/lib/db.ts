import { PrismaClient } from "@/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

declare global {
  var __artpassPrisma: PrismaClient | undefined;
}

function createClient() {
  const adapter = new PrismaBetterSqlite3({
    url: process.env.DATABASE_URL ?? "file:./prisma/dev.db",
  });
  return new PrismaClient({ adapter });
}

// Reuse a single instance across hot-reloads in dev and across the process otherwise.
export const db = globalThis.__artpassPrisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.__artpassPrisma = db;
}
