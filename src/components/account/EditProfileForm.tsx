"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { FormField, TextInput, Textarea } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, errorMessage } from "@/lib/api-client";

export function EditProfileForm({
  initialDisplayName,
  isArtist,
  initialArtistBio,
}: {
  initialDisplayName: string;
  isArtist: boolean;
  initialArtistBio?: string;
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [artistBio, setArtistBio] = useState(initialArtistBio ?? "");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setBusy(true);
    try {
      await apiFetch("/api/account/profile", {
        method: "PATCH",
        json: { displayName, ...(isArtist ? { artistBio } : {}) },
      });
      setSuccess(true);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "프로필 저장에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {error && <Alert tone="error">{error}</Alert>}
      {success && <Alert tone="success">프로필이 저장되었습니다.</Alert>}
      <FormField label="이름" htmlFor="displayName" required hint={isArtist ? "작품 등록 시 작가명 기본값으로 사용됩니다." : undefined}>
        <TextInput id="displayName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
      </FormField>
      {isArtist && (
        <FormField label="작가 소개 (선택)" htmlFor="artistBio">
          <Textarea id="artistBio" rows={3} value={artistBio} onChange={(e) => setArtistBio(e.target.value)} />
        </FormField>
      )}
      <Button type="submit" variant="secondary" className="w-fit" disabled={busy}>
        {busy ? "저장중..." : "프로필 저장"}
      </Button>
    </form>
  );
}
