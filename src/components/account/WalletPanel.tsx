"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { FormField, TextInput } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, ApiError } from "@/lib/api-client";
import { requestAccount, signMessageWithWallet, hasInjectedWallet } from "@/components/wallet/useWallet";

const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337);

export function WalletPanel({ initialAddress }: { initialAddress: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showDisconnectForm, setShowDisconnectForm] = useState(false);
  const [password, setPassword] = useState("");

  async function onConnect() {
    setError(null);
    setBusy(true);
    try {
      const address = await requestAccount();
      const { nonce, message } = await apiFetch<{ nonce: string; message: string }>("/api/wallet/nonce", {
        method: "POST",
        json: { address, purpose: "CONNECT", chainId: CHAIN_ID },
      });
      const signature = await signMessageWithWallet(address, message);
      await apiFetch("/api/wallet/connect", { method: "POST", json: { address, chainId: CHAIN_ID, nonce, signature } });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? connectErrorMessage(err) : err instanceof Error ? err.message : "지갑 연결에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function onDisconnect(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiFetch("/api/wallet/disconnect", { method: "POST", json: { password } });
      setShowDisconnectForm(false);
      setPassword("");
      router.refresh();
    } catch {
      setError("비밀번호가 올바르지 않습니다.");
    } finally {
      setBusy(false);
    }
  }

  if (initialAddress) {
    return (
      <div className="flex flex-col gap-3">
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex items-center justify-between rounded-md border border-hairline bg-canvas px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs text-muted">연결된 지갑</p>
            <p className="break-all font-code text-sm text-ink">{initialAddress}</p>
          </div>
          <span className="shrink-0 text-xs text-success">● 활성</span>
        </div>
        {!showDisconnectForm ? (
          <Button variant="secondary" size="sm" className="w-fit" onClick={() => setShowDisconnectForm(true)}>
            연결 해제
          </Button>
        ) : (
          <form onSubmit={onDisconnect} className="flex flex-col gap-3 rounded-md border border-hairline p-4">
            <FormField label="비밀번호 재입력" htmlFor="disconnect-password" required hint="지갑 해제에는 이메일 재인증이 필요합니다.">
              <TextInput
                id="disconnect-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </FormField>
            <div className="flex gap-2">
              <Button type="submit" variant="danger" size="sm" disabled={busy}>
                해제 확인
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowDisconnectForm(false)}>
                취소
              </Button>
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="error">{error}</Alert>}
      <p className="text-sm text-body">연결된 지갑이 없습니다. 작품 등록·이전·수령을 위해서는 지갑 연결이 필요합니다.</p>
      <Button className="w-fit" onClick={onConnect} disabled={busy || !hasInjectedWallet()}>
        {busy ? "연결중..." : hasInjectedWallet() ? "MetaMask 연결" : "지갑 확장 프로그램 없음"}
      </Button>
    </div>
  );
}

function connectErrorMessage(err: ApiError): string {
  if (err.status === 409) return "이미 다른 계정 또는 이 계정에 연결된 지갑이 있습니다.";
  return "지갑 연결에 실패했습니다.";
}
