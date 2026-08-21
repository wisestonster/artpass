"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { apiFetch, errorMessage } from "@/lib/api-client";

export function ReissueCertificateButton({ artworkId }: { artworkId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    if (!confirm("인증서를 새 버전으로 재발급하시겠습니까? 이전 버전은 만료 표시됩니다.")) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/artworks/${artworkId}/certificates`, { method: "POST", json: {} });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "재발급에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="secondary" size="sm" onClick={onClick} disabled={busy}>
        {busy ? "재발급중..." : "인증서 재발급"}
      </Button>
      {error && <span className="text-xs text-error">{error}</span>}
    </div>
  );
}
