import type { Metadata } from "next";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Pricing — ARTPASS",
  description: "ARTPASS 요금제 안내 (현재 베타 기간에는 모든 기능이 무료입니다)",
};

interface Tier {
  name: string;
  audience: string;
  originalPrice?: string;
  price: string;
  priceUnit: string;
  features: string[];
}

const TIERS: Tier[] = [
  {
    name: "무료",
    audience: "컬렉터·체험 작가",
    price: "₩0",
    priceUnit: "",
    features: [
      "계정 생성",
      "소유 작품 열람 및 소유권 이전 참여",
      "공개 검증(QR/등록 ID) 무제한",
      "월 1건 작품 등록 체험",
    ],
  },
  {
    name: "작가 스타터",
    audience: "개인 작가",
    originalPrice: "₩25,000",
    price: "₩15,000",
    priceUnit: "/월",
    features: [
      "월 5건 작품 등록/등기",
      "표준 심사 (영업일 기준)",
      "진품확인서 무제한 발급",
      "초과 등록 건당 추가과금",
    ],
  },
  {
    name: "갤러리 프로",
    audience: "화랑·소규모 에이전시",
    originalPrice: "₩180,000",
    price: "₩120,000",
    priceUnit: "/월",
    features: [
      "대량 등록 (월 30~50건)",
      "팀 좌석 — 여러 작가 계정 초대",
      "우선 심사",
      "소유권 이전·재판매 이력 CSV·PDF 내보내기",
      "갤러리 브랜딩 인증서",
    ],
  },
  {
    name: "기관/엔터프라이즈",
    audience: "경매사·미술관",
    price: "맞춤 견적",
    priceUnit: "",
    features: [
      "API 연동",
      "대량 일괄 등록",
      "전담 심사 SLA",
      "추급권 컴플라이언스 자동 리포트",
      "SSO",
    ],
  },
];

export default function PricingPage() {
  return (
    <div className="flex flex-col">
      <div className="border-b border-warning/30 bg-warning/10 px-6 py-3 text-center">
        <p className="mx-auto max-w-6xl text-xs text-[#8a6a10] sm:text-sm">
          <strong className="font-medium">베타 서비스 안내</strong> — 현재 ARTPASS는 베타 기간으로 모든 기능을 무료로
          이용하실 수 있습니다. 아래 요금제는 정식 출시 예정 안내이며 세부 금액은 변경될 수 있습니다.
        </p>
      </div>

      <div className="mx-auto w-full max-w-6xl px-6 py-16">
        <h1 className="font-display text-3xl text-ink">요금제</h1>
        <p className="mt-2 text-sm text-body">
          정식 출시 시 적용될 예정인 요금제입니다. 베타 기간에는 모든 티어의 기능을 무료로 체험하실 수 있습니다.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {TIERS.map((tier) => (
            <Card key={tier.name} variant="feature" className="flex flex-col">
              <h2 className="text-lg font-medium text-ink">{tier.name}</h2>
              <p className="mt-1 text-xs text-muted">{tier.audience}</p>
              <div className="mt-4">
                {tier.originalPrice && (
                  <p className="flex flex-wrap items-baseline gap-x-1 text-sm text-muted-soft line-through">
                    <span>{tier.originalPrice}</span>
                    {tier.priceUnit && <span>{tier.priceUnit}</span>}
                  </p>
                )}
                <p className="flex flex-wrap items-baseline gap-x-1.5 break-words text-xl font-medium text-ink">
                  <span>{tier.price}</span>
                  {tier.priceUnit && <span className="text-sm font-normal text-muted">{tier.priceUnit}</span>}
                  {tier.originalPrice && (
                    <span className="rounded-pill bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                      할인가
                    </span>
                  )}
                </p>
              </div>
              <ul className="mt-4 flex flex-1 flex-col gap-2 text-sm text-body">
                {tier.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span aria-hidden className="text-primary">
                      ✓
                    </span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                disabled
                className="mt-6 w-full"
                title="베타 기간에는 결제가 지원되지 않습니다"
              >
                구독하기
              </Button>
            </Card>
          ))}
        </div>

        <p className="mt-8 text-xs text-muted-soft">
          요금은 기본 구독료와 포함 건수 초과분에 대한 종량 과금을 함께 적용하는 방식을 검토 중이며, 실제 가격은
          정식 출시 전 조정될 수 있습니다.
        </p>
      </div>
    </div>
  );
}
