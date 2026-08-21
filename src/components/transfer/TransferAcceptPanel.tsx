"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, ApiError } from "@/lib/api-client";
import { requestAccount, signMessageWithWallet, hasInjectedWallet } from "@/components/wallet/useWallet";

export function TransferAcceptPanel({ transferId, expectedAddress }: { transferId: string; expectedAddress: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onAccept() {
    setError(null);
    setBusy(true);
    try {
      const address = await requestAccount();
      if (address.toLowerCase() !== expectedAddress.toLowerCase()) {
        throw new Error(`MetaMask에서 연결된 지갑(${expectedAddress})으로 전환해주세요.`);
      }
      const { nonce, message } = await apiFetch<{ nonce: string; message: string }>("/api/wallet/nonce", {
        method: "POST",
        json: { address, purpose: "TRANSFER_ACCEPT", chainId: Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337) },
      });
      const signature = await signMessageWithWallet(address, message);
      await apiFetch(`/api/transfers/${transferId}/accept`, { method: "POST", json: { nonce, signature } });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "수락 처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="error">{error}</Alert>}
      <p className="text-sm text-body">지갑 서명으로 인수 의사를 확인하면 이전 절차가 진행됩니다.</p>
      <Button onClick={onAccept} disabled={busy || !hasInjectedWallet()} className="w-fit">
        {busy ? "확인중..." : "지갑 서명으로 인수 동의"}
      </Button>
    </div>
  );
}
