import "server-only";
import QRCode from "qrcode";
import { sha256Hex } from "@/lib/storage";

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(record[k])}`).join(",")}}`;
}

export interface CertificateImageRef {
  documentFileId: string;
  sha256: string;
}

export interface CertificatePayload {
  schema: "artpass.certificate.v1";
  publicId: string;
  title: string;
  artistName: string;
  creationYear: number | null;
  medium: string | null;
  dimensions: { widthCm: number | null; heightCm: number | null; depthCm: number | null; unit: string | null };
  issuer: "ARTPASS";
  issuedAt: string;
  version: number;
  // 이미지 자체를 문서에 담는 대신 파일 ID + sha256만 포함해, 이 인증서가 어떤 정면 이미지에
  // 대해 발급되었는지를 해시로 고정한다(문서 용량을 늘리지 않으면서도 이미지가 이후에 바뀌면
  // 해시가 달라지도록 보장).
  frontImage: CertificateImageRef | null;
}

export function buildCertificatePayload(
  artwork: {
    publicId: string;
    title: string;
    artistName: string;
    creationYear: number | null;
    medium: string | null;
    widthCm: number | null;
    heightCm: number | null;
    depthCm: number | null;
    dimensionUnit: string | null;
  },
  version: number,
  issuedAt: Date,
  frontImage: CertificateImageRef | null,
): CertificatePayload {
  return {
    schema: "artpass.certificate.v1",
    publicId: artwork.publicId,
    title: artwork.title,
    artistName: artwork.artistName,
    creationYear: artwork.creationYear,
    medium: artwork.medium,
    dimensions: {
      widthCm: artwork.widthCm,
      heightCm: artwork.heightCm,
      depthCm: artwork.depthCm,
      unit: artwork.dimensionUnit,
    },
    issuer: "ARTPASS",
    issuedAt: issuedAt.toISOString(),
    version,
    frontImage,
  };
}

/**
 * The exact bytes persisted as the certificate DocumentFile. Because this buffer — not the
 * human-readable HTML rendering — is what gets sha256'd and committed on-chain, a verifier who
 * downloads the stored file and rehashes it will always get a byte-for-byte match against
 * `hashCertificatePayload`. The HTML view is regenerated on demand purely for display.
 */
export function canonicalJsonBuffer(payload: CertificatePayload): Buffer {
  return Buffer.from(stableStringify(payload), "utf-8");
}

export function hashCertificatePayload(payload: CertificatePayload): `0x${string}` {
  return `0x${sha256Hex(canonicalJsonBuffer(payload))}`;
}

export function verifyUrlForPublicId(publicId: string): string {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return `${base}/verify/${publicId}`;
}

export async function renderQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { type: "svg", margin: 1, width: 108, color: { dark: "#141413", light: "#faf9f5" } });
}

export function renderCertificateHtml(params: {
  payload: CertificatePayload;
  documentHash: `0x${string}`;
  qrSvg: string;
  verifyUrl: string;
  fileUrlBase?: string;
  onChain?: { tokenId: string; contractAddress: string; chainId: number; mintTxHash: string } | null;
  superseded?: boolean;
}): string {
  const { payload, documentHash, qrSvg, verifyUrl, onChain, superseded, fileUrlBase = "/api/files" } = params;
  const dims = [payload.dimensions.widthCm, payload.dimensions.heightCm, payload.dimensions.depthCm]
    .filter((v) => v !== null)
    .join(" × ");

  // 작품 이미지는 그대로 보여주되, 서명 원본은 비공개로 유지하고 자리 표시만 남긴다.
  const frontImageSrc = payload.frontImage ? `${fileUrlBase}/${payload.frontImage.documentFileId}` : null;
  const issuedAtShort = new Date(payload.issuedAt).toLocaleDateString("ko-KR");
  // QR 스캔 등으로 이 문서를 단독 페이지로 열었을 때도 돌아갈 곳이 있도록 최소 헤더를 둔다.
  const homeUrl = new URL(verifyUrl).origin;

  // A4 세로 1페이지 안에 반드시 들어가야 하므로 필드 수는 압축하되, NFT 컨트랙트 주소와 문서
  // 해시는 축약 없이 전체 값을 그대로 표기한다(줄바꿈으로 흡수 — .hash에 word-break 적용).
  const rows: [string, string][] = [
    ["작가", escapeHtml(payload.artistName)],
    ["제작연도 · 재질/기법", `${payload.creationYear ?? "-"} · ${escapeHtml(payload.medium ?? "-")}`],
    ["크기", dims ? escapeHtml(`${dims} ${payload.dimensions.unit ?? ""}`) : "-"],
    ["공개 등록 ID", `<span class="hash">${escapeHtml(payload.publicId)}</span>`],
    ["발급", `${issuedAtShort} · v${payload.version}`],
    ...(onChain
      ? ([
          ["NFT Token ID", `#${escapeHtml(onChain.tokenId)}`],
          ["컨트랙트 주소", `<span class="hash">${escapeHtml(onChain.contractAddress)}</span>`],
        ] as [string, string][])
      : []),
    ["문서 해시", `<span class="hash">${escapeHtml(documentHash)}</span>`],
  ];

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>ARTPASS 진품확인서 · ${escapeHtml(payload.title)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  * { box-sizing: border-box; }
  html, body { height:100%; }
  body { font-family: Georgia, "EB Garamond", serif; background:#faf9f5; color:#141413; margin:0; padding:20px; }
  .toolbar { max-width: 640px; margin: 0 auto 12px; display:flex; flex-wrap: wrap; align-items:center; justify-content:space-between; gap:8px; }
  .toolbar-logo { display:flex; align-items:center; gap:6px; font-family: Arial, sans-serif; font-size: 14px; font-weight:600; color:#141413; text-decoration:none; }
  .toolbar-logo span { color:#cc785c; }
  .toolbar-actions { display:flex; flex-wrap: wrap; gap:8px; }
  .toolbar button, .toolbar-actions a { font-family: Arial, sans-serif; font-size: 12px; font-weight:500; border-radius:8px; padding:7px 14px; cursor:pointer; border:1px solid #e6dfd8; background:#faf9f5; color:#141413; text-decoration:none; display:inline-block; white-space: nowrap; }
  .toolbar button.primary { background:#cc785c; color:#fff; border-color:#cc785c; }
  .sheet { max-width: 640px; margin: 0 auto; border: 1px solid #e6dfd8; border-radius: 10px; padding: 28px 32px; background:#faf9f5; }
  .head-row { display:flex; align-items:center; justify-content:space-between; }
  .brand { font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase; color:#cc785c; font-family: Arial, sans-serif; font-weight:600; }
  .badge { display:inline-block; font-family: Arial, sans-serif; font-size:10px; letter-spacing:1px; text-transform:uppercase; background:#cc785c; color:#fff; padding:3px 10px; border-radius:999px; }
  .superseded { background:#c64545; }
  h1 { font-weight: 400; font-size: 24px; letter-spacing: -0.3px; margin: 6px 0 14px; }
  .artwork-image { width:100%; height:190px; object-fit:contain; background:#efe9de; border-radius:8px; border:1px solid #e6dfd8; display:block; margin-bottom:14px; }
  table { width:100%; border-collapse: collapse; font-family: Arial, sans-serif; font-size: 12.5px; }
  td { padding: 6px 0; border-bottom: 1px solid #ebe6df; vertical-align: top; line-height:1.4; }
  td.k { color:#6c6a64; width: 140px; white-space:nowrap; }
  .hash { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 11px; color:#3d3d3a; word-break: break-all; }
  .bottom-row { margin-top: 20px; display:flex; align-items:flex-end; justify-content:space-between; gap:16px; }
  .qr-block { display:flex; align-items:center; gap:10px; }
  .qr-block p { font-family: Arial, sans-serif; font-size: 10px; color:#6c6a64; margin:0; max-width:220px; line-height:1.5; }
  .signature-box { text-align:center; width:190px; }
  .signature-line { height: 40px; border-bottom: 1px solid #141413; }
  .signature-caption { margin-top:6px; font-family: Arial, sans-serif; font-size:10.5px; color:#6c6a64; }
  .signature-name { margin-top:1px; font-family: Arial, sans-serif; font-size:12px; color:#141413; font-weight:600; }
  @media print {
    .no-print { display:none !important; }
    body { padding:0; background:#fff; }
    .sheet { border:none; border-radius:0; padding:0; max-width:none; }
  }
  @media (max-width: 480px) {
    .bottom-row { flex-wrap: wrap; }
    .qr-block, .signature-box { width: 100%; }
    .qr-block p { max-width: none; }
  }
</style>
</head>
<body>
  <div class="toolbar no-print">
    <a class="toolbar-logo" href="${escapeHtml(homeUrl)}"><span>✦</span> ARTPASS</a>
    <div class="toolbar-actions">
      <a href="${escapeHtml(verifyUrl)}">← 공개 검증으로</a>
      <button type="button" onclick="window.print()">인쇄하기</button>
      <button type="button" class="primary" onclick="window.print()">PDF 다운로드</button>
    </div>
  </div>
  <div class="sheet">
    <div class="head-row">
      <div class="brand">ARTPASS · 작품 등기 진품확인서</div>
      ${superseded ? '<span class="badge superseded">이전 버전 (효력 없음)</span>' : '<span class="badge">현재 유효본</span>'}
    </div>
    <h1>${escapeHtml(payload.title)}</h1>
    ${frontImageSrc ? `<img class="artwork-image" src="${escapeHtml(frontImageSrc)}" alt="작품 이미지" />` : ""}
    <table>
      ${rows.map(([k, v]) => `<tr><td class="k">${k}</td><td>${v}</td></tr>`).join("")}
    </table>

    <div class="bottom-row">
      <div class="qr-block">
        ${qrSvg}
        <p>QR 또는 아래 링크로 공개 검증 페이지에서 이 문서의 해시가 온체인 기록과 일치하는지 확인할 수 있습니다.<br/>${escapeHtml(verifyUrl)}</p>
      </div>
      <div class="signature-box">
        <div class="signature-line"></div>
        <p class="signature-caption">작가 친필 서명</p>
        <p class="signature-name">${escapeHtml(payload.artistName)}</p>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
