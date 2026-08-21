import { notFound, redirect } from "next/navigation";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { db } from "@/lib/db";
import { canViewArtwork } from "@/lib/access";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/Badge";
import { Alert } from "@/components/ui/Alert";
import { LinkButton } from "@/components/ui/Button";
import { TRANSFER_STATUS_LABEL, TRANSFER_STATUS_TONE } from "@/lib/status-labels";
import { TransferRequestForm } from "@/components/transfer/TransferRequestForm";
import { TransferAcceptPanel } from "@/components/transfer/TransferAcceptPanel";
import { HandoverConfirmPanel } from "@/components/transfer/HandoverConfirmPanel";

const OPEN_STATUSES = ["REQUESTED", "ACCEPTED", "HANDOVER_PENDING", "READY_FOR_CHAIN", "CHAIN_SUBMITTED", "CHAIN_FAILED"];

export default async function TransferPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  if (!user) redirect(`/login?next=/artworks/${id}/transfer`);

  const artwork = await db.artwork.findUnique({ where: { id } });
  if (!artwork) notFound();
  if (!(await canViewArtwork(user, id))) redirect("/dashboard");

  const ownership = await db.ownership.findFirst({ where: { artworkId: id, endedAt: null } });
  const isOwner = ownership?.ownerUserId === user.id;

  const openTransfer = await db.ownershipTransfer.findFirst({
    where: { artworkId: id, status: { in: OPEN_STATUSES } },
    orderBy: { requestedAt: "desc" },
    include: { handoverConfirmations: true, from: { select: { displayName: true, email: true } }, to: { select: { displayName: true, email: true } } },
  });

  const myWallet = await db.walletConnection.findFirst({ where: { userId: user.id, disconnectedAt: null } });

  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="font-display text-3xl text-ink">소유권 이전 — {artwork.title}</h1>

      {artwork.status !== "REGISTERED" && (
        <Alert tone="warning" >
          <>등기가 완료된 작품만 소유권을 이전할 수 있습니다. (현재 상태: {artwork.status})</>
        </Alert>
      )}

      {artwork.status === "REGISTERED" && !openTransfer && (
        <Card variant="plain" className="mt-8">
          {isOwner ? (
            myWallet ? (
              <TransferRequestForm artworkId={id} />
            ) : (
              <Alert tone="warning">이전을 요청하려면 먼저 지갑을 연결해주세요.</Alert>
            )
          ) : (
            <p className="text-sm text-muted">현재 진행중인 소유권 이전이 없습니다.</p>
          )}
        </Card>
      )}

      {openTransfer && (
        <Card variant="plain" className="mt-8">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-sm text-ink">
                {openTransfer.from.displayName} → {openTransfer.to?.displayName ?? openTransfer.toEmail}
              </p>
              <p className="text-xs text-muted">{new Date(openTransfer.requestedAt).toLocaleString("ko-KR")} 요청</p>
            </div>
            <StatusBadge status={openTransfer.status} labels={TRANSFER_STATUS_LABEL} tones={TRANSFER_STATUS_TONE} />
          </div>

          {openTransfer.memo && <p className="mb-4 rounded-md bg-surface-soft p-3 text-sm text-body">{openTransfer.memo}</p>}

          {openTransfer.status === "REQUESTED" && openTransfer.toEmail === user.email && myWallet && (
            <TransferAcceptPanel transferId={openTransfer.id} expectedAddress={myWallet.address} />
          )}
          {openTransfer.status === "REQUESTED" && openTransfer.toEmail === user.email && !myWallet && (
            <Alert tone="warning">인수 동의를 위해 먼저 지갑을 연결해주세요.</Alert>
          )}

          {["ACCEPTED", "HANDOVER_PENDING"].includes(openTransfer.status) &&
            (() => {
              const role = openTransfer.fromUserId === user.id ? "OWNER" : openTransfer.toUserId === user.id ? "TRANSFEREE" : null;
              const alreadyConfirmed = openTransfer.handoverConfirmations.some((c) => c.role === role);
              if (!role) return null;
              if (alreadyConfirmed) return <p className="text-sm text-success">인도 확인을 완료했습니다. 상대방의 확인을 기다리는 중입니다.</p>;
              return <HandoverConfirmPanel transferId={openTransfer.id} role={role} />;
            })()}

          {openTransfer.status === "READY_FOR_CHAIN" && (
            <p className="text-sm text-muted">양측 인도 확인이 완료되었습니다. 관리자의 최종 실행을 기다리는 중입니다.</p>
          )}
          {openTransfer.status === "CHAIN_SUBMITTED" && <p className="text-sm text-muted">체인 트랜잭션 처리중입니다...</p>}
          {openTransfer.status === "CHAIN_FAILED" && (
            <Alert tone="error">체인 트랜잭션이 실패했습니다. 관리자가 재시도해야 합니다.</Alert>
          )}
          {isRegistrar(user) && ["READY_FOR_CHAIN", "CHAIN_FAILED"].includes(openTransfer.status) && (
            <div className="mt-3">
              <LinkButton href={`/admin/artworks/${id}`} variant="secondary" size="sm">
                관리자 콘솔에서 실행
              </LinkButton>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
