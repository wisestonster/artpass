import { redirect } from "next/navigation";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { Table, THead, TRow, TH, TD } from "@/components/ui/Table";

export default async function AuditLogPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin/audit-log");
  if (!isRegistrar(user)) redirect("/dashboard");

  const logs = await db.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { actor: { select: { displayName: true, email: true } } },
  });

  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="font-display text-3xl text-ink">감사 로그</h1>
      <Card variant="plain" className="mt-8 p-0">
        <Table>
          <THead>
            <TRow>
              <TH>시각</TH>
              <TH>행위자</TH>
              <TH>액션</TH>
              <TH>대상</TH>
            </TRow>
          </THead>
          <tbody>
            {logs.map((log) => (
              <TRow key={log.id}>
                <TD className="whitespace-nowrap text-xs text-muted">{new Date(log.createdAt).toLocaleString("ko-KR")}</TD>
                <TD className="text-sm text-ink">{log.actor ? log.actor.displayName : "시스템"}</TD>
                <TD className="font-code text-xs text-ink">{log.action}</TD>
                <TD className="font-code text-xs text-muted">
                  {log.targetType}:{log.targetId.slice(0, 12)}
                </TD>
              </TRow>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
