"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { apiFetch, errorMessage } from "@/lib/api-client";

export function DeleteDraftArtworkButton({ artworkId, title }: { artworkId: string; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    if (!confirm(`"${title}"을(를) 삭제하시겠습니까? 임시저장된 내용과 업로드한 이미지가 모두 삭제되며 되돌릴 수 없습니다.`)) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/artworks/${artworkId}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "삭제에 실패했습니다."));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="danger" size="sm" onClick={onClick} disabled={busy}>
        {busy ? "삭제중..." : "삭제"}
      </Button>
      {error && <span className="text-xs text-error">{error}</span>}
    </div>
  );
}
