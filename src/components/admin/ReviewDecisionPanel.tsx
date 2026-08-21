"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, errorMessage } from "@/lib/api-client";

export function ReviewDecisionPanel({ artworkId }: { artworkId: string }) {
  const router = useRouter();
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"APPROVED" | "REJECTED" | null>(null);

  async function decide(decision: "APPROVED" | "REJECTED") {
    if (decision === "REJECTED" && !comment.trim()) {
      setError("반려 시 사유를 입력해주세요.");
      return;
    }
    setError(null);
    setBusy(decision);
    try {
      await apiFetch(`/api/artworks/${artworkId}/approve`, { method: "POST", json: { decision, comment: comment || undefined } });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "처리에 실패했습니다."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Textarea placeholder="반려 사유 (반려 시 필수)" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
      <div className="flex gap-2">
        <Button onClick={() => decide("APPROVED")} disabled={busy !== null}>
          {busy === "APPROVED" ? "처리중..." : "승인"}
        </Button>
        <Button variant="danger" onClick={() => decide("REJECTED")} disabled={busy !== null}>
          {busy === "REJECTED" ? "처리중..." : "반려"}
        </Button>
      </div>
    </div>
  );
}
