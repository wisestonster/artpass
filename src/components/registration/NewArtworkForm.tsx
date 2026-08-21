"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { FormField, TextInput } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, errorMessage } from "@/lib/api-client";

export function NewArtworkForm({ defaultArtistName }: { defaultArtistName?: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [artistName, setArtistName] = useState(defaultArtistName ?? "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const artwork = await apiFetch<{ id: string }>("/api/artworks", {
        method: "POST",
        json: { title, artistName },
      });
      router.push(`/register/${artwork.id}`);
    } catch (err) {
      setError(errorMessage(err, "작품 등록을 시작할 수 없습니다."));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      {error && <Alert tone="error">{error}</Alert>}
      <FormField label="작품 제목" htmlFor="title" required>
        <TextInput id="title" value={title} onChange={(e) => setTitle(e.target.value)} required />
      </FormField>
      <FormField label="작가명" htmlFor="artistName" required>
        <TextInput id="artistName" value={artistName} onChange={(e) => setArtistName(e.target.value)} required />
      </FormField>
      <Button type="submit" disabled={submitting}>
        {submitting ? "생성중..." : "등록 시작하기"}
      </Button>
    </form>
  );
}
