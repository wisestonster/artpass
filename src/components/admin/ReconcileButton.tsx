"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, errorMessage } from "@/lib/api-client";

interface ReconcileResult {
  logsSeen: number;
  upserted: number;
  flaggedArtworkIds: string[];
}

export function ReconcileButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReconcileResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const data = await apiFetch<ReconcileResult>("/api/admin/reconcile", { method: "POST", json: {} });
      setResult(data);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "동기화에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" size="sm" onClick={onClick} disabled={busy} className="w-fit">
        {busy ? "동기화중..." : "체인 동기화 실행"}
      </Button>
      {error && <Alert tone="error">{error}</Alert>}
      {result && (
        <p className="text-xs text-muted">
          로그 {result.logsSeen}건 확인 · 신규 {result.upserted}건 반영
          {result.flaggedArtworkIds.length > 0 && ` · 불일치 ${result.flaggedArtworkIds.length}건 발견`}
        </p>
      )}
    </div>
  );
}
