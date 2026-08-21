"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { FormField, TextInput, Textarea } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, ApiError, errorMessage } from "@/lib/api-client";

export function TransferRequestForm({ artworkId }: { artworkId: string }) {
  const router = useRouter();
  const [toEmail, setToEmail] = useState("");
  const [memo, setMemo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/artworks/${artworkId}/transfers`, { method: "POST", json: { toEmail, memo: memo || undefined } });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? transferErrorMessage(err) : errorMessage(err, "이전 요청에 실패했습니다."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {error && <Alert tone="error">{error}</Alert>}
      <FormField label="양수인 이메일" htmlFor="toEmail" required hint="양수인은 ARTPASS 계정과 지갑 연결이 필요합니다.">
        <TextInput id="toEmail" type="email" value={toEmail} onChange={(e) => setToEmail(e.target.value)} required />
      </FormField>
      <FormField label="메모 (선택)" htmlFor="memo">
        <Textarea id="memo" rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} />
      </FormField>
      <Button type="submit" disabled={submitting} className="w-fit">
        {submitting ? "요청중..." : "소유권 이전 요청"}
      </Button>
    </form>
  );
}

function transferErrorMessage(err: ApiError): string {
  if (err.status === 409) return "이미 진행중인 이전이 있거나 작품 상태가 이전 가능하지 않습니다.";
  if (err.status === 400) return "본인에게는 이전할 수 없습니다.";
  return err.message;
}
