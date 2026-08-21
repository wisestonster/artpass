"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, errorMessage } from "@/lib/api-client";
import { randomId } from "@/lib/random-id";

export function MintPanel({ artworkId, submitterWalletConnected }: { artworkId: string; submitterWalletConnected: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onMint() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/artworks/${artworkId}/mint`, {
        method: "POST",
        json: {},
        headers: { "Idempotency-Key": randomId() },
      });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "발행에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  if (!submitterWalletConnected) {
    return <Alert tone="warning">등록 신청자의 지갑이 아직 연결되지 않아 발행할 수 없습니다.</Alert>;
  }

  return (
    <div className="flex flex-col gap-2">
      {error && <Alert tone="error">{error}</Alert>}
      <Button onClick={onMint} disabled={busy} className="w-fit">
        {busy ? "발행중... (체인 트랜잭션 대기)" : "NFT 발행"}
      </Button>
    </div>
  );
}
