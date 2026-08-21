import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./prisma/dev.db",
});
const db = new PrismaClient({ adapter });

const DEMO_PASSWORD = "Passw0rd!1";

async function upsertUser(email: string, displayName: string, roles: string[]) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const user = await db.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      displayName,
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });
  for (const role of roles) {
    await db.userRole.upsert({
      where: { userId_role: { userId: user.id, role } },
      update: {},
      create: { userId: user.id, role },
    });
  }
  return user;
}

async function main() {
  const admin = await upsertUser("admin@artpass.local", "ARTPASS 등록관리자", ["REGISTRAR"]);
  const artistUser = await upsertUser("artist@artpass.local", "김작가", ["ARTIST"]);
  const galleryUser = await upsertUser("gallery@artpass.local", "서울화랑 담당자", ["GALLERY"]);
  const collector = await upsertUser("collector@artpass.local", "이소장", []);
  const buyer = await upsertUser("buyer@artpass.local", "박양수", []);

  await db.artist.upsert({
    where: { userId: artistUser.id },
    update: {},
    create: { userId: artistUser.id, name: "김작가", bio: "서양화 전공, 2010년대 등단." },
  });

  await db.gallery.upsert({
    where: { id: "seed-gallery-1" },
    update: {},
    create: { id: "seed-gallery-1", name: "서울화랑", contact: "gallery@artpass.local" },
  });

  console.log("Seed complete. Demo accounts (password for all: %s):", DEMO_PASSWORD);
  for (const u of [admin, artistUser, galleryUser, collector, buyer]) {
    console.log(`  - ${u.email}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
