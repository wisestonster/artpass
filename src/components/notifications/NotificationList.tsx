"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { NOTIFICATION_LABEL } from "@/lib/notification-labels";
import { apiFetch, errorMessage } from "@/lib/api-client";

interface NotificationItem {
  id: string;
  type: string;
  payload: { artworkId?: string };
  readAt: string | null;
  createdAt: string;
}

export function NotificationList({ initialNotifications }: { initialNotifications: NotificationItem[] }) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(initialNotifications);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unreadIds = notifications.filter((n) => !n.readAt).map((n) => n.id);

  async function markAllRead() {
    if (unreadIds.length === 0) return;
    setError(null);
    setBusy(true);
    const previous = notifications;
    const readAt = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt })));
    try {
      await apiFetch("/api/notifications", { method: "PATCH", json: { ids: unreadIds } });
      router.refresh();
    } catch (err) {
      setNotifications(previous);
      setError(errorMessage(err, "읽음 처리에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  }

  if (notifications.length === 0) {
    return <p className="text-sm text-muted">알림이 없습니다.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted">읽지 않은 알림 {unreadIds.length}건</p>
        <Button variant="secondary" size="sm" onClick={markAllRead} disabled={busy || unreadIds.length === 0}>
          모두 읽음으로 표시
        </Button>
      </div>
      <ul className="flex flex-col gap-2">
        {notifications.map((n) => {
          const content = (
            <div className="flex items-start justify-between gap-3 rounded-md border border-hairline-soft px-4 py-3">
              <div>
                <p className={n.readAt ? "text-sm text-muted" : "text-sm font-medium text-ink"}>
                  {NOTIFICATION_LABEL[n.type] ?? n.type}
                </p>
                <p className="mt-1 text-xs text-muted-soft">{new Date(n.createdAt).toLocaleString("ko-KR")}</p>
              </div>
              {!n.readAt && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="읽지 않음" />}
            </div>
          );
          return (
            <li key={n.id}>
              {n.payload.artworkId ? (
                <Link href={`/artworks/${n.payload.artworkId}`} className="block hover:opacity-80">
                  {content}
                </Link>
              ) : (
                content
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
