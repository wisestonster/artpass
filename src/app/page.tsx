import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { ArtworkCard, ArtworkCardGrid } from "@/components/ui/ArtworkCard";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PUBLICLY_VISIBLE_STATUSES } from "@/lib/public-view";

export default async function Home() {
  const user = await getCurrentUser();
  const featuredArtworks = await db.artwork.findMany({
    where: { status: { in: PUBLICLY_VISIBLE_STATUSES } },
    orderBy: { updatedAt: "desc" },
    take: 9,
    include: { media: { where: { kind: "FRONT" }, include: { documentFile: { select: { id: true } } } } },
  });

  return (
    <div className="flex flex-col">
      <div className="border-b border-warning/30 bg-warning/10 px-6 py-3 text-center">
        <p className="mx-auto max-w-6xl text-xs text-[#8a6a10] sm:text-sm">
          <strong className="font-medium">베타 서비스 안내</strong> — ARTPASS는 현재 베타로 운영되며, 모든 작품
          등록·NFT 발행·소유권 이전은 <strong className="font-medium">테스트 체인(로컬 개발 네트워크)</strong>
          에서만 이루어집니다. 실제 자산이나 법적 소유권 증명이 아니므로, 실물 거래의 근거로 사용하지 마세요.
        </p>
      </div>

      <section className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-24 md:grid-cols-2 md:items-center md:py-32">
        <div className="flex flex-col gap-6">
          <span className="w-fit rounded-pill bg-surface-card px-3 py-1 text-xs font-medium uppercase tracking-wide text-muted">
            로컬 프로토타입 · Hardhat 체인
          </span>
          <h1 className="font-display text-5xl leading-tight tracking-tight text-ink md:text-6xl">
            실물 미술품의
            <br />
            등기부를 온체인에.
          </h1>
          <p className="max-w-md text-body-md text-body">
            ARTPASS는 미술품 등록, 진품확인서 발급, 소유권 이전 이력을 관리하는 작품 등기 서비스입니다. 작품 1점당
            등기용 NFT 1개가 발행되며, NFT는 재판매되지 않고 오직 검증된 소유권 이전 절차를 통해서만 이동합니다.
          </p>
          <div className="flex flex-wrap gap-3">
            {user ? (
              <LinkButton href="/register/new">작품 등록 시작하기</LinkButton>
            ) : (
              <LinkButton href="/signup">회원가입하고 시작하기</LinkButton>
            )}
            <LinkButton href="/verify" variant="secondary">
              공개 검증 살펴보기
            </LinkButton>
          </div>
        </div>

        <Card variant="dark" className="font-code text-sm leading-relaxed">
          <div className="mb-4 flex items-center gap-2 text-on-dark-soft">
            <span className="h-2.5 w-2.5 rounded-full bg-error/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-warning/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-success/80" />
            <span className="ml-2 text-xs">ArtworkRegistry.sol</span>
          </div>
          <pre className="whitespace-pre-wrap text-on-dark">
{`event ArtworkRegistered(
  bytes32 artworkId,
  uint256 tokenId,
  bytes32 documentHash,
  string  cid
);

function registerArtwork(...)
  external onlyRole(REGISTRAR_ROLE)

// 직접 transferFrom / safeTransferFrom
// 은 항상 revert — 이전은 검증된
// 등기 절차(serviceTransfer)로만.`}
          </pre>
        </Card>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-6 px-6 pb-24 md:grid-cols-3">
        <Card variant="feature">
          <div className="mb-4 text-2xl">①</div>
          <h3 className="font-title-md mb-2 text-lg font-medium text-ink">등록 &amp; 심사</h3>
          <p className="text-sm text-body">
            작가·화랑이 작품 정보와 이미지, 친필 서명을 등록하면 관리자가 서류를 검토해 승인합니다.
          </p>
        </Card>
        <Card variant="feature">
          <div className="mb-4 text-2xl">②</div>
          <h3 className="font-title-md mb-2 text-lg font-medium text-ink">등기 NFT 발행</h3>
          <p className="text-sm text-body">
            승인된 작품은 로컬 체인에서 ERC-721 등기 NFT가 1개 발행되고, 정규화된 인증서 해시가 온체인에 커밋됩니다.
          </p>
        </Card>
        <Card variant="feature">
          <div className="mb-4 text-2xl">③</div>
          <h3 className="font-title-md mb-2 text-lg font-medium text-ink">이전 &amp; 검증</h3>
          <p className="text-sm text-body">
            소유권 이전은 양측의 인도 확인을 거쳐야만 실행되며, 누구나 QR로 등록·이전 이력을 검증할 수 있습니다.
          </p>
        </Card>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 pb-24">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl text-ink">등록된 작품</h2>
            <p className="mt-2 text-sm text-body">ARTPASS에 등기 완료된 작품들을 확인해보세요.</p>
          </div>
          <LinkButton href="/artworks" variant="secondary">
            전체보기
          </LinkButton>
        </div>

        {featuredArtworks.length === 0 ? (
          <Card variant="plain" className="py-16 text-center">
            <p className="text-sm text-muted">아직 등기 완료된 작품이 없습니다.</p>
          </Card>
        ) : (
          <ArtworkCardGrid columns={3}>
            {featuredArtworks.map((a) => (
              <ArtworkCard
                key={a.id}
                href={`/verify/${a.publicId}`}
                title={a.title}
                artistName={a.artistName}
                publicId={a.publicId}
                status={a.status}
                frontImageId={a.media[0]?.documentFile.id}
                creationYear={a.creationYear}
                medium={a.medium}
                dimensions={{ widthCm: a.widthCm, heightCm: a.heightCm, unit: a.dimensionUnit }}
              />
            ))}
          </ArtworkCardGrid>
        )}
      </section>

      <section className="bg-primary px-6 py-16 text-on-primary">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-display text-3xl">지금 바로 작품을 등록해보세요</h2>
            <p className="mt-2 text-on-primary/90">
              MetaMask 개인지갑을 계정에 연결하고 간편하게 등록할 수 있습니다.
            </p>
          </div>
          <LinkButton href={user ? "/register/new" : "/signup"} variant="secondary">
            {user ? "작품 등록하기" : "회원가입"}
          </LinkButton>
        </div>
      </section>
    </div>
  );
}
