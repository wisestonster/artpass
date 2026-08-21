import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAddress } from "viem";
import { getCurrentUser } from "@/lib/auth";
import { issueWalletNonce } from "@/lib/wallet-nonce";
import { checkCsrf, jsonError } from "@/lib/api-route";

const schema = z.object({
  address: z.string().refine(isAddress, "유효한 지갑 주소가 아닙니다."),
  purpose: z.enum(["CONNECT", "LOGIN", "TRANSFER_ACCEPT", "CERTIFICATE_ISSUE"]),
  chainId: z.number().int().positive(),
});

export async function POST(req: NextRequest) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });
  const { address, purpose, chainId } = parsed.data;

  if (purpose !== "LOGIN") {
    const user = await getCurrentUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", { detail: "로그인 상태에서만 사용할 수 있습니다." });
  }

  const { nonce, message, expiresAt } = await issueWalletNonce(address, purpose, chainId);
  return NextResponse.json({ nonce, message, expiresAt });
}
