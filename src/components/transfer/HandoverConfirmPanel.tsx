"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, errorMessage } from "@/lib/api-client";

export function HandoverConfirmPanel({ transferId, role }: { transferId: string; role: "OWNER" | "TRANSFEREE" }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onConfirm() {
    setError(null);
    setBusy(true);
    try {
      await apiFetch(`/api/transfers/${transferId}/handover`, { method: "POST", json: { note: note || undefined } });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "인도 확인에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="error">{error}</Alert>}
      <p className="text-sm text-body">
        {role === "OWNER" ? "실물 작품을 양수인에게 인도했음을 확인합니다." : "실물 작품을 인수했음을 확인합니다."}
      </p>
      <Textarea rows={2} placeholder="메모 (선택)" value={note} onChange={(e) => setNote(e.target.value)} />
      <Button onClick={onConfirm} disabled={busy} className="w-fit">
        {busy ? "처리중..." : "인도 확인"}
      </Button>
    </div>
  );
}
