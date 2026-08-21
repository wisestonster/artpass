"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Select, Textarea } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, errorMessage } from "@/lib/api-client";

const OPTIONS: Record<string, string[]> = {
  REGISTERED: ["SUSPENDED", "LOST", "DESTROYED"],
  SUSPENDED: ["REGISTERED"],
  LOST: ["REGISTERED"],
};

export function StatusChangePanel({ artworkId, currentStatus }: { artworkId: string; currentStatus: string }) {
  const router = useRouter();
  const options = OPTIONS[currentStatus] ?? [];
  const [status, setStatus] = useState(options[0] ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (options.length === 0) return null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiFetch(`/api/admin/artworks/${artworkId}/status`, { method: "POST", json: { status, reason: reason || undefined } });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "상태 변경에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Select value={status} onChange={(e) => setStatus(e.target.value)}>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </Select>
      <Textarea placeholder="사유 (선택)" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      <Button type="submit" variant="secondary" className="w-fit" disabled={busy}>
        {busy ? "변경중..." : "상태 변경"}
      </Button>
    </form>
  );
}
