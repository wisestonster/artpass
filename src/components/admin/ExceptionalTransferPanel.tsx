"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { FormField, TextInput, Textarea } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, errorMessage } from "@/lib/api-client";

export function ExceptionalTransferPanel({ artworkId }: { artworkId: string }) {
  const router = useRouter();
  const [toEmail, setToEmail] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!confirm("예외 이전은 실물 인도 확인 없이 즉시 소유권을 변경합니다. 계속하시겠습니까?")) return;
    setError(null);
    setBusy(true);
    try {
      await apiFetch(`/api/admin/artworks/${artworkId}/exceptional-transfer`, { method: "POST", json: { toEmail, reason } });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "예외 이전에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      {error && <Alert tone="error">{error}</Alert>}
      <FormField label="양수인 이메일" required>
        <TextInput type="email" value={toEmail} onChange={(e) => setToEmail(e.target.value)} required />
      </FormField>
      <FormField label="사유" required hint="10자 이상. 해시로만 온체인에 기록되고 원문은 DB에 보관됩니다.">
        <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={10} />
      </FormField>
      <Button type="submit" variant="danger" className="w-fit" disabled={busy}>
        {busy ? "처리중..." : "예외 이전 실행"}
      </Button>
    </form>
  );
}
