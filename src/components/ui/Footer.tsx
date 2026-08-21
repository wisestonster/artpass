import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-auto bg-surface-dark px-6 py-12 text-on-dark-soft md:px-16">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="font-display text-lg text-on-dark">ARTPASS</div>
          <p className="mt-2 max-w-sm text-sm">
            실물 미술품 등록, 진품확인서 발급, 소유권 이전 이력을 관리하는 작품 등기 서비스 프로토타입입니다.
            로컬 개발 체인 위에서 동작합니다.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-8 text-sm md:grid-cols-4">
          <div className="flex flex-col gap-2">
            <span className="text-on-dark">서비스</span>
            <Link href="/register/new" className="hover:text-on-dark">
              작품 등록
            </Link>
            <Link href="/dashboard" className="hover:text-on-dark">
              대시보드
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-on-dark">검증</span>
            <Link href="/verify" className="hover:text-on-dark">
              공개 검증
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-on-dark">관리</span>
            <Link href="/admin" className="hover:text-on-dark">
              관리자 콘솔
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-on-dark">정책</span>
            <Link href="/terms" className="hover:text-on-dark">
              이용약관
            </Link>
            <Link href="/privacy" className="hover:text-on-dark">
              개인정보처리방침
            </Link>
          </div>
        </div>
      </div>
      <p className="mx-auto mt-10 max-w-6xl text-xs text-on-dark-soft/70">
        © {new Date().getFullYear()} ARTPASS Prototype. 로컬 체인 전용 — 법적 소유권 증명이 아닌 등록 사실의
        증빙입니다.
      </p>
    </footer>
  );
}
