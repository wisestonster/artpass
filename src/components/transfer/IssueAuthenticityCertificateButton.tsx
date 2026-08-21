"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FormField, TextInput, Textarea } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, ApiError, errorMessage } from "@/lib/api-client";
import { requestAccount, signMessageWithWallet, hasInjectedWallet } from "@/components/wallet/useWallet";

export function IssueAuthenticityCertificateButton({
  transferId,
  artworkId,
  defaultArtistName,
  defaultArtworkTitle,
  defaultPurchaseDate,
  expectedAddress,
}: {
  transferId: string;
  artworkId: string;
  defaultArtistName: string;
  defaultArtworkTitle: string;
  defaultPurchaseDate: string;
  expectedAddress: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [artistName, setArtistName] = useState(defaultArtistName);
  const [artworkTitle, setArtworkTitle] = useState(defaultArtworkTitle);
  const [purchaseDate, setPurchaseDate] = useState(defaultPurchaseDate);
  const [purchasePlace, setPurchasePlace] = useState("");
  const [warrantyContent, setWarrantyContent] = useState("");
  const [otherInfo, setOtherInfo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!expectedAddress) return;
    setError(null);
    setBusy(true);
    try {
      const address = await requestAccount();
      if (address.toLowerCase() !== expectedAddress.toLowerCase()) {
        throw new Error(`MetaMask에서 연결된 지갑(${expectedAddress})으로 전환해주세요.`);
      }
      const { nonce, message } = await apiFetch<{ nonce: string; message: string }>("/api/wallet/nonce", {
        method: "POST",
        json: { address, purpose: "CERTIFICATE_ISSUE", chainId: Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337) },
      });
      const signature = await signMessageWithWallet(address, message);
      await apiFetch(`/api/transfers/${transferId}/authenticity-certificate`, {
        method: "POST",
        json: { artistName, artworkTitle, purchaseDate, purchasePlace, warrantyContent, otherInfo: otherInfo || undefined, nonce, signature },
      });
      router.push(`/artworks/${artworkId}/transfers/${transferId}/authenticity-certificate`);
    } catch (err) {
      setError(err instanceof ApiError ? issueErrorMessage(err) : errorMessage(err, "진품증명서 발급에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        진품증명서 발급
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="진품증명서 발급">
        {!expectedAddress ? (
          <div className="flex flex-col gap-3">
            <Alert tone="warning">발급하려면 먼저 지갑을 연결해주세요.</Alert>
            <LinkButton href="/account" size="sm" className="w-fit">
              지갑 연결하러 가기
            </LinkButton>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            {error && <Alert tone="error">{error}</Alert>}
            <FormField label="작가명" htmlFor="ac-artistName" required>
              <TextInput id="ac-artistName" value={artistName} onChange={(e) => setArtistName(e.target.value)} required />
            </FormField>
            <FormField label="작품명" htmlFor="ac-artworkTitle" required>
              <TextInput id="ac-artworkTitle" value={artworkTitle} onChange={(e) => setArtworkTitle(e.target.value)} required />
            </FormField>
            <FormField label="구매일자" htmlFor="ac-purchaseDate" required>
              <TextInput id="ac-purchaseDate" type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} required />
            </FormField>
            <FormField label="구매처" htmlFor="ac-purchasePlace" required>
              <TextInput id="ac-purchasePlace" value={purchasePlace} onChange={(e) => setPurchasePlace(e.target.value)} required />
            </FormField>
            <FormField label="보증내용" htmlFor="ac-warrantyContent" required>
              <Textarea id="ac-warrantyContent" rows={4} value={warrantyContent} onChange={(e) => setWarrantyContent(e.target.value)} required />
            </FormField>
            <FormField label="기타 작품관련 정보 (선택)" htmlFor="ac-otherInfo">
              <Textarea id="ac-otherInfo" rows={3} value={otherInfo} onChange={(e) => setOtherInfo(e.target.value)} />
            </FormField>
            <Button type="submit" disabled={busy || !hasInjectedWallet()} className="w-fit">
              {busy ? "발급중..." : "지갑 서명으로 발급"}
            </Button>
          </form>
        )}
      </Modal>
    </>
  );
}

function issueErrorMessage(err: ApiError): string {
  if (err.status === 409) return "이미 발급되었거나 지갑이 연결되지 않았습니다.";
  if (err.status === 400) return "서명 확인에 실패했습니다.";
  return err.message;
}
