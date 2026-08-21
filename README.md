# ARTPASS — 작품 등기·NFT 프로토타입

실물 미술품을 등록하고, 등록 사실을 로컬 EVM 체인의 ERC-721 등기 NFT(작품당 1개, 재판매 불가)와 1:1로 연동하며, 검증 가능한 진품확인서(QR 포함)를 발급하고, 소유권 이전을 이중 확인(소유자+양수인) 후에만 서비스가 대행 실행하는 미술품 등기 서비스 프로토타입입니다.

스택: Next.js (App Router) · Prisma + SQLite · Solidity/OpenZeppelin ERC-721 + AccessControl · Hardhat(로컬 노드) · viem.

## 1. 최초 설정

```bash
npm install
cp .env.example .env   # 기본값 그대로 로컬 개발에 사용 가능
```

`.env`의 `OPERATOR_PRIVATE_KEY`는 Hardhat의 공개적으로 알려진 로컬 전용 테스트 계정(#0) 키입니다. 실제 자산이 있는 네트워크에서는 절대 재사용하지 마세요.

포트가 다른 프로세스와 충돌하면(`.env`의 `CHAIN_RPC_URL`, `NEXT_PUBLIC_APP_URL` 참고) 값을 바꾸고 아래 명령어의 포트도 함께 맞춰주세요. 기본값은 Next.js `3030`, Hardhat 로컬 노드 `8546`(chainId는 항상 `31337`)입니다.

## 2. 로컬 체인 기동 + 컨트랙트 배포

터미널 1:

```bash
npm run dev:chain      # Hardhat 로컬 노드 (port 8546, chainId 31337)
```

터미널 2 (노드가 뜬 뒤 1회):

```bash
npm run dev:deploy     # ArtworkRegistry 배포 → deployed-contracts.json 생성
```

체인 노드를 재시작하면 이전 배포·잔고·이벤트 기록이 모두 사라지므로, 재시작할 때마다 `dev:deploy`를 다시 실행해야 합니다(그리고 아래 3번의 DB도 함께 초기화해야 온체인 참조가 어긋나지 않습니다).

## 3. DB 마이그레이션 + 시드

```bash
npm run db:migrate     # prisma migrate dev
npm run db:seed        # 데모 계정 생성 (비밀번호 전부 Passw0rd!1)
```

시드 계정:

| 이메일 | 역할 |
|---|---|
| admin@artpass.local | REGISTRAR (등록관리자) |
| artist@artpass.local | ARTIST |
| gallery@artpass.local | GALLERY |
| collector@artpass.local | 일반 회원 (소장자 역할용) |
| buyer@artpass.local | 일반 회원 (양수인 역할용) |

특정 계정에 관리자(REGISTRAR) 권한을 부여하려면 (자가 회원가입으로는 부여되지 않습니다):

```bash
npm run promote-admin -- <email> [표시이름]
# 예: npm run promote-admin -- admin@example.com 홍길동
```

계정이 없으면 임시 비밀번호로 새로 생성됩니다(로그인 후 마이페이지에서 변경). 이미 있는 계정이면 REGISTRAR 권한만 추가됩니다.

체인과 DB를 한 번에 초기화하려면 `npm run db:reset`(⚠️ DB를 완전히 초기화합니다 — 확인 프롬프트가 뜹니다)을 실행한 뒤 `npm run dev:deploy`를 실행하세요.

## 4. 앱 실행

터미널 3:

```bash
npm run dev            # http://localhost:3030
```

## 5. MetaMask를 로컬 체인에 연결하기 (수동 UI 테스트용)

1. MetaMask → 네트워크 추가 → RPC URL `http://127.0.0.1:8546`, Chain ID `31337`.
2. `npm run dev:chain` 콘솔에 출력된 아무 테스트 계정의 Private Key를 가져오기(Import Account)로 추가.
3. 로그인 후 `/account`에서 "MetaMask 연결" → 서명 확인.

## 6. 검증

```bash
npx hardhat test       # 컨트랙트 단위 테스트
npm run smoke           # 전체 골든패스 자동 E2E 테스트 (아래 참고)
```

`npm run smoke`는 브라우저·MetaMask 없이도 viem으로 실제 지갑 서명을 생성해, 실행 중인 앱 서버(기본값 `http://localhost:3030`, 필요하면 `SMOKE_TEST_URL`로 재정의 가능 — `NEXT_PUBLIC_APP_URL`이 외부 터널 주소로 바뀌어도 스모크 테스트는 항상 로컬 루프백으로 접속합니다)에 대해 다음을 전부 자동으로 검증합니다:

- CSRF 보호, 이메일 회원가입/로그인, 지갑 연결(서명 검증)
- 작품 등록(이미지 업로드) → 제출 → 관리자 승인 → NFT 발행(온체인 트랜잭션)
- 온체인 소유자와 DB 기록 일치, 인증서 문서 해시가 온체인 커밋 값과 일치
- 공개 검증 API가 PII(이메일 등)를 노출하지 않음
- 컨트랙트의 직접 `transferFrom`이 revert 됨(등기 전용 이전만 허용)
- 소유권 이전: 요청 → 지갑 서명 동의 → 양측 인도 확인 → 관리자 실행(온체인) → 소유자 변경 확인
- 이력 조회(provenance), 체인 동기화(reconcile), 관리자 예외 이전(exceptional transfer)

이 스크립트가 통과하면 실행 중인 스택(체인 + DB + 앱)이 정상 동작한다는 뜻입니다. 스크립트는 재실행 가능하도록 작성되어 있습니다(매번 새 작품을 생성하며, 지갑이 이미 연결되어 있으면 건너뜁니다).

`npm run build`로 프로덕션 빌드도 확인할 수 있습니다.

## 7. 프로젝트 구조

```
contracts/ArtworkRegistry.sol   ERC-721 등기 컨트랙트 (직접 transfer 차단, REGISTRAR_ROLE 전용 이전/발행)
test/                           Hardhat 컨트랙트 테스트
scripts/deploy.ts               로컬 배포 스크립트
scripts/smoke-test.ts           전체 골든패스 E2E 테스트
prisma/schema.prisma            데이터 모델
src/app/                        Next.js 페이지 + API 라우트
src/lib/                        인증, 지갑 nonce, 체인 클라이언트, 파일 저장, 인증서, 감사 로그 등
src/components/                 UI 컴포넌트 (디자인 시스템 적용) + 지갑/등록/이전/관리자 위젯
storage/                        업로드 파일 로컬 저장소 (gitignore)
```

## 8. 이번 프로토타입의 범위

작가·화랑 등록, 관리자 심사, 실제 로컬 체인 민팅, 인증서/QR 발급, 이중확인 소유권 이전, 공개 검증, 관리자 감사 로그까지 핵심 플로우 전체를 실제 깊이로 구현했습니다. 메인넷/IPFS 전환, 분할 소유권, 법적 중재 등은 브리프(§18)에 따라 범위에서 제외했습니다.
