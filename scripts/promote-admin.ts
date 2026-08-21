/**
 * 지정한 이메일 계정에 REGISTRAR(등록관리자) 권한을 부여합니다. 계정이 없으면 임시 비밀번호로
 * 새로 생성합니다(로그인 후 마이페이지에서 비밀번호를 변경하세요). 자가 회원가입으로는 REGISTRAR
 * 권한을 부여하지 않는다는 원칙에 따라, 관리자 지정은 이 스크립트로만 수행합니다.
 *
 * 사용법: npx tsx scripts/promote-admin.ts <email> [displayName]
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" });
const db = new PrismaClient({ adapter });

async function main() {
  const email = process.argv[2];
  const displayName = process.argv[3] ?? email?.split("@")[0];
  if (!email) {
    console.error("사용법: npx tsx scripts/promote-admin.ts <email> [displayName]");
    process.exit(1);
  }

  let user = await db.user.findUnique({ where: { email } });
  let tempPassword: string | null = null;

  if (!user) {
    tempPassword = randomBytes(6).toString("base64url");
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    user = await db.user.create({
      data: { email, displayName: displayName ?? email, passwordHash, emailVerifiedAt: new Date() },
    });
  }

  await db.userRole.upsert({
    where: { userId_role: { userId: user.id, role: "REGISTRAR" } },
    update: {},
    create: { userId: user.id, role: "REGISTRAR" },
  });

  console.log(`REGISTRAR 권한 부여 완료: ${email}`);
  if (tempPassword) {
    console.log(`신규 계정이 생성되었습니다. 임시 비밀번호: ${tempPassword}`);
    console.log("로그인 후 마이페이지 > 비밀번호 변경에서 반드시 변경해주세요.");
  } else {
    console.log("기존 계정에 권한만 추가했습니다 (비밀번호는 변경되지 않았습니다).");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
