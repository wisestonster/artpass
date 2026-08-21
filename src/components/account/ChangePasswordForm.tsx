"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { FormField, TextInput } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { apiFetch, ApiError } from "@/lib/api-client";

export function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    if (newPassword !== newPasswordConfirm) {
      setError("새 비밀번호가 일치하지 않습니다.");
      return;
    }
    setBusy(true);
    try {
      await apiFetch("/api/account/password", { method: "POST", json: { currentPassword, newPassword } });
      setSuccess(true);
      setCurrentPassword("");
      setNewPassword("");
      setNewPasswordConfirm("");
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? "현재 비밀번호가 올바르지 않습니다." : "비밀번호 변경에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {error && <Alert tone="error">{error}</Alert>}
      {success && <Alert tone="success">비밀번호가 변경되었습니다.</Alert>}
      <FormField label="현재 비밀번호" htmlFor="currentPassword" required>
        <TextInput
          id="currentPassword"
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          required
        />
      </FormField>
      <FormField label="새 비밀번호" htmlFor="newPassword" required hint="8자 이상">
        <TextInput
          id="newPassword"
          type="password"
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />
      </FormField>
      <FormField label="새 비밀번호 확인" htmlFor="newPasswordConfirm" required>
        <TextInput
          id="newPasswordConfirm"
          type="password"
          value={newPasswordConfirm}
          onChange={(e) => setNewPasswordConfirm(e.target.value)}
          required
        />
      </FormField>
      <Button type="submit" variant="secondary" className="w-fit" disabled={busy}>
        {busy ? "변경중..." : "비밀번호 변경"}
      </Button>
    </form>
  );
}
