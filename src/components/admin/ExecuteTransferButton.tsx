"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, errorMessage } from "@/lib/api-client";
import { randomId } from "@/lib/random-id";

export function ExecuteTransferButton({ transferId }: { transferId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/transfers/${transferId}/execute`, {
        method: "POST",
        json: {},
        headers: { "Idempotency-Key": randomId() },
      });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "실행에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {error && <Alert tone="error">{error}</Alert>}
      <Button onClick={onClick} disabled={busy} className="w-fit">
        {busy ? "체인 실행중..." : "이전 트랜잭션 실행"}
      </Button>
    </div>
  );
}
