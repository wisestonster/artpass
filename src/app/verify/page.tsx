import { Card } from "@/components/ui/Card";
import { VerifySearchForm } from "@/components/verify/VerifySearchForm";

export default function VerifyLandingPage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-24 text-center">
      <span className="mx-auto w-fit rounded-pill bg-surface-card px-3 py-1 text-xs font-medium uppercase tracking-wide text-muted">
        공개 검증
      </span>
      <h1 className="mt-4 font-display text-4xl text-ink">작품 등록 사실을 확인하세요</h1>
      <p className="mt-3 text-body">
        진품확인서에 표시된 QR을 스캔하거나, 공개 등록 ID를 직접 입력해 등록·소유권 이전 이력을 조회할 수 있습니다.
        개인정보 없이 등록 사실의 무결성만 검증합니다.
      </p>
      <Card variant="plain" className="mx-auto mt-8 max-w-md text-left">
        <VerifySearchForm />
      </Card>
    </div>
  );
}
