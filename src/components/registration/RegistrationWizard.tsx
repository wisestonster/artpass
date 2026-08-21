"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { FormField, TextInput, Select } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, errorMessage } from "@/lib/api-client";
import { randomId } from "@/lib/random-id";
import { cn } from "@/lib/cn";

interface ArtworkFields {
  id: string;
  title: string;
  artistName: string;
  creationYear: number | null;
  medium: string | null;
  styleCategory: string | null;
  widthCm: number | null;
  heightCm: number | null;
  depthCm: number | null;
  dimensionUnit: string | null;
  editionInfo: string | null;
  status: string;
}

type MediaKind = "FRONT" | "SIDE" | "DETAIL";
const MEDIA_LABELS: Record<MediaKind, string> = {
  FRONT: "정면 이미지 (필수)",
  SIDE: "측면 이미지",
  DETAIL: "디테일 이미지",
};

export function RegistrationWizard({
  artwork,
  media,
  rejectionComment,
}: {
  artwork: ArtworkFields;
  media: { kind: string; documentFileId: string }[];
  rejectionComment: string | null;
}) {
  const router = useRouter();
  const [fields, setFields] = useState({
    title: artwork.title,
    artistName: artwork.artistName,
    creationYear: artwork.creationYear?.toString() ?? "",
    medium: artwork.medium ?? "",
    styleCategory: artwork.styleCategory ?? "",
    widthCm: artwork.widthCm?.toString() ?? "",
    heightCm: artwork.heightCm?.toString() ?? "",
    depthCm: artwork.depthCm?.toString() ?? "",
    dimensionUnit: artwork.dimensionUnit ?? "cm",
    editionInfo: artwork.editionInfo ?? "",
  });
  const [mediaMap, setMediaMap] = useState<Record<string, string>>(
    Object.fromEntries(media.map((m) => [m.kind, m.documentFileId])),
  );
  const [savingBasic, setSavingBasic] = useState(false);
  const [basicSaved, setBasicSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<string | null>(null);
  const [dragOverKind, setDragOverKind] = useState<string | null>(null);

  function basicInfoPayload() {
    return {
      title: fields.title,
      artistName: fields.artistName,
      creationYear: fields.creationYear ? Number(fields.creationYear) : null,
      medium: fields.medium || null,
      styleCategory: fields.styleCategory || null,
      widthCm: fields.widthCm ? Number(fields.widthCm) : null,
      heightCm: fields.heightCm ? Number(fields.heightCm) : null,
      depthCm: fields.depthCm ? Number(fields.depthCm) : null,
      dimensionUnit: fields.dimensionUnit || null,
      editionInfo: fields.editionInfo || null,
    };
  }

  async function saveBasicInfo(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavingBasic(true);
    setBasicSaved(false);
    try {
      await apiFetch(`/api/artworks/${artwork.id}`, { method: "PATCH", json: basicInfoPayload() });
      setBasicSaved(true);
    } catch (err) {
      setError(errorMessage(err, "저장에 실패했습니다."));
    } finally {
      setSavingBasic(false);
    }
  }

  async function uploadMedia(kind: MediaKind, file: File) {
    setError(null);
    setUploadingKind(kind);
    try {
      const form = new FormData();
      form.append("kind", kind);
      form.append("file", file);
      const result = await apiFetch<{ documentFileId: string }>(`/api/artworks/${artwork.id}/media`, {
        method: "POST",
        body: form,
      });
      setMediaMap((prev) => ({ ...prev, [kind]: result.documentFileId }));
    } catch (err) {
      setError(errorMessage(err, "파일 업로드에 실패했습니다."));
    } finally {
      setUploadingKind(null);
    }
  }

  const checklist = [
    { label: "작품 제목", done: !!fields.title },
    { label: "작가명", done: !!fields.artistName },
    { label: "제작연도", done: !!fields.creationYear },
    { label: "재질/기법", done: !!fields.medium },
    { label: "크기 (가로·세로)", done: !!fields.widthCm && !!fields.heightCm },
    { label: "정면 이미지", done: !!mediaMap.FRONT },
  ];
  const readyToSubmit = checklist.every((c) => c.done);

  async function submitForReview() {
    setError(null);
    setSubmitting(true);
    try {
      // 제출 전 기본 정보를 항상 최신 상태로 저장해 "입력은 했지만 저장 버튼을 안 눌러서
      // 제출이 막히는" 혼란을 없앤다.
      await apiFetch(`/api/artworks/${artwork.id}`, { method: "PATCH", json: basicInfoPayload() });
      setBasicSaved(true);
      await apiFetch(`/api/artworks/${artwork.id}/submit`, {
        method: "POST",
        json: {},
        headers: { "Idempotency-Key": randomId() },
      });
      router.push(`/artworks/${artwork.id}`);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, "제출에 실패했습니다."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {rejectionComment && (
        <Alert tone="warning">
          <strong>반려 사유:</strong> {rejectionComment}
        </Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}

      <Card variant="plain">
        <h2 className="mb-4 text-lg font-medium text-ink">1. 기본 정보</h2>
        <form onSubmit={saveBasicInfo} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="작품 제목" required>
            <TextInput value={fields.title} onChange={(e) => setFields({ ...fields, title: e.target.value })} required />
          </FormField>
          <FormField label="작가명" required>
            <TextInput value={fields.artistName} onChange={(e) => setFields({ ...fields, artistName: e.target.value })} required />
          </FormField>
          <FormField label="제작연도" required>
            <TextInput
              type="number"
              value={fields.creationYear}
              onChange={(e) => setFields({ ...fields, creationYear: e.target.value })}
              required
            />
          </FormField>
          <FormField label="재질/기법" required>
            <TextInput value={fields.medium} onChange={(e) => setFields({ ...fields, medium: e.target.value })} required />
          </FormField>
          <FormField label="장르/스타일">
            <TextInput value={fields.styleCategory} onChange={(e) => setFields({ ...fields, styleCategory: e.target.value })} />
          </FormField>
          <FormField label="에디션 정보" hint="예: 유일작 / 3/10">
            <TextInput value={fields.editionInfo} onChange={(e) => setFields({ ...fields, editionInfo: e.target.value })} />
          </FormField>
          <FormField label="가로 (cm)" required>
            <TextInput
              type="number"
              step="0.1"
              value={fields.widthCm}
              onChange={(e) => setFields({ ...fields, widthCm: e.target.value })}
              required
            />
          </FormField>
          <FormField label="세로 (cm)" required>
            <TextInput
              type="number"
              step="0.1"
              value={fields.heightCm}
              onChange={(e) => setFields({ ...fields, heightCm: e.target.value })}
              required
            />
          </FormField>
          <FormField label="깊이 (cm)">
            <TextInput
              type="number"
              step="0.1"
              value={fields.depthCm}
              onChange={(e) => setFields({ ...fields, depthCm: e.target.value })}
            />
          </FormField>
          <FormField label="단위">
            <Select value={fields.dimensionUnit} onChange={(e) => setFields({ ...fields, dimensionUnit: e.target.value })}>
              <option value="cm">cm</option>
              <option value="in">in</option>
            </Select>
          </FormField>
          <div className="sm:col-span-2">
            <Button type="submit" variant="secondary" disabled={savingBasic}>
              {savingBasic ? "저장중..." : basicSaved ? "저장됨 ✓" : "기본 정보 저장"}
            </Button>
          </div>
        </form>
      </Card>

      <Card variant="plain">
        <h2 className="mb-4 text-lg font-medium text-ink">2. 이미지</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(Object.keys(MEDIA_LABELS) as MediaKind[]).map((kind) => (
            <div
              key={kind}
              className={cn(
                "rounded-md border border-hairline p-4 transition-colors",
                dragOverKind === kind && "border-primary bg-primary/5",
              )}
              onDragOver={(e) => {
                e.preventDefault();
                if (uploadingKind !== kind) setDragOverKind(kind);
              }}
              onDragLeave={() => setDragOverKind((prev) => (prev === kind ? null : prev))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverKind(null);
                if (uploadingKind === kind) return;
                const file = e.dataTransfer.files?.[0];
                if (file) void uploadMedia(kind, file);
              }}
            >
              <p className="mb-2 text-sm font-medium text-ink">{MEDIA_LABELS[kind]}</p>
              {mediaMap[kind] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/files/${mediaMap[kind]}?v=${mediaMap[kind]}`}
                  alt={MEDIA_LABELS[kind]}
                  className="mb-2 h-28 w-full rounded-md border border-hairline-soft object-cover"
                />
              )}
              <label className="block">
                <span className="sr-only">{MEDIA_LABELS[kind]} 파일 선택</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingKind === kind}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadMedia(kind, file);
                    e.target.value = ""; // allow re-selecting the same file to re-upload
                  }}
                  className="w-full text-xs text-body file:mr-2 file:rounded-md file:border file:border-hairline file:bg-canvas file:px-2 file:py-1 file:text-xs"
                />
              </label>
              <p className="mt-2 text-xs">
                {uploadingKind === kind ? (
                  <span className="text-muted">업로드중...</span>
                ) : mediaMap[kind] ? (
                  <span className="text-success">업로드됨 ✓ (다시 선택하면 교체됩니다)</span>
                ) : dragOverKind === kind ? (
                  <span className="text-primary">여기에 놓아 업로드</span>
                ) : (
                  <span className="text-muted-soft">미업로드 · 이미지를 이 영역으로 드래그해도 됩니다</span>
                )}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <Card variant="plain">
        <h2 className="mb-4 text-lg font-medium text-ink">3. 제출</h2>
        <ul className="mb-4 flex flex-col gap-1.5 text-sm">
          {checklist.map((c) => (
            <li key={c.label} className={c.done ? "text-success" : "text-muted"}>
              {c.done ? "✓" : "○"} {c.label}
            </li>
          ))}
        </ul>
        <p className="mb-4 text-xs text-muted-soft">제출 시 위 기본 정보가 자동으로 저장된 뒤 심사가 요청됩니다.</p>
        <Button onClick={submitForReview} disabled={!readyToSubmit || submitting}>
          {submitting ? "제출중..." : "심사 제출하기"}
        </Button>
      </Card>
    </div>
  );
}
