import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { NotificationList } from "@/components/notifications/NotificationList";

export default async function NotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/notifications");

  const notifications = await db.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="font-display text-3xl text-ink">알림</h1>
      <p className="mt-2 text-sm text-body">작품 심사·발행·소유권 이전 등 내 활동과 관련된 알림입니다.</p>

      <Card variant="plain" className="mt-8">
        <NotificationList
          initialNotifications={notifications.map((n) => ({
            id: n.id,
            type: n.type,
            payload: JSON.parse(n.payload) as { artworkId?: string },
            readAt: n.readAt?.toISOString() ?? null,
            createdAt: n.createdAt.toISOString(),
          }))}
        />
      </Card>
    </div>
  );
}
