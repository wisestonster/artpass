import "server-only";
import { db } from "@/lib/db";

export async function logAudit(params: {
  actorUserId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
}) {
  await db.auditLog.create({
    data: {
      actorUserId: params.actorUserId,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      metadata: params.metadata ? JSON.stringify(params.metadata) : null,
    },
  });
}

export async function notify(params: { userId: string; type: string; payload: Record<string, unknown> }) {
  await db.notification.create({
    data: { userId: params.userId, type: params.type, payload: JSON.stringify(params.payload) },
  });
}
