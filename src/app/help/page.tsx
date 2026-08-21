import { Card } from "@/components/ui/Card";

const SECTIONS = [
  {
    title: "ARTPASS는 무엇인가요?",
    body: "실물 미술품을 등록하고, 등록 사실을 로컬 체인의 등기 NFT(작품당 1개, 재판매 불가)와 연동해 진품확인서와 소유권 이전 이력을 검증 가능하게 관리하는 등기 서비스입니다. NFT 보유 자체가 법적 소유권을 의미하지는 않으며, 서비스가 확인한 등록·이전 사실의 증빙입니다.",
  },
  {
    title: "지갑은 왜 연결해야 하나요?",
    body: "작품 등록·발행·소유권 이전은 온체인 트랜잭션으로 기록됩니다. 등록 신청자와 소유권 이전 양수인은 실행 전 반드시 지갑을 연결하고, 중요한 동의 단계마다 지갑 서명으로 본인 의사를 확인합니다.",
  },
  {
    title: "MetaMask를 로컬 체인에 연결하는 방법",
    body: "MetaMask → 네트워크 추가 → RPC URL http://127.0.0.1:8546, Chain ID 31337 을 입력하세요. 이후 마이페이지에서 '메타마스크 지갑 연결'을 눌러 서명하면 계정에 연결됩니다. 지갑은 한 계정에 하나만 연결할 수 있으며, 해제/재연결에는 비밀번호 재확인이 필요합니다.",
  },
  {
    title: "작품 등록 절차",
    body: "① 작품 등록에서 제목·작가명으로 임시저장을 생성 → ② 상세 정보와 정면 이미지를 등록 → ③ 심사 제출 → ④ 관리자 승인 → ⑤ NFT 발행(등기 완료). 반려되면 사유를 확인하고 수정 후 다시 제출할 수 있습니다.",
  },
  {
    title: "소유권 이전 절차",
    body: "현재 소유자가 양수인의 이메일로 이전을 요청하면, 양수인이 지갑 서명으로 인수에 동의합니다. 이후 양측이 각각 실물 인도를 확인해야 하며, 두 확인이 모두 끝나면 관리자가 최종 체인 트랜잭션을 실행해 소유권이 이전됩니다.",
  },
  {
    title: "공개 검증은 어떻게 하나요?",
    body: "진품확인서의 QR 코드를 스캔하거나, 공개 검증 페이지에서 작품의 공개 등록 ID를 입력하면 로그인 없이 등록·이전 이력을 확인할 수 있습니다. 보유한 인증서 파일을 업로드하면 온체인에 기록된 문서 해시와 일치하는지도 검증할 수 있습니다.",
  },
];

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="font-display text-3xl text-ink">도움말</h1>
      <p className="mt-2 text-sm text-body">ARTPASS 이용 방법을 안내합니다.</p>

      <div className="mt-8 flex flex-col gap-4">
        {SECTIONS.map((s) => (
          <Card key={s.title} variant="plain">
            <h2 className="mb-2 text-base font-medium text-ink">{s.title}</h2>
            <p className="text-sm leading-relaxed text-body">{s.body}</p>
          </Card>
        ))}
      </div>

      <Card variant="feature" className="mt-6">
        <h2 className="mb-2 text-base font-medium text-ink">추가 문의</h2>
        <p className="text-sm text-body">이 화면에서 해결되지 않는 문제는 등록관리자에게 문의해주세요.</p>
      </Card>
    </div>
  );
}
