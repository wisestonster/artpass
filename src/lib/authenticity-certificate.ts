import "server-only";
import { sha256Hex } from "@/lib/storage";
import { stableStringify, type CertificateImageRef } from "@/lib/certificate";

export interface AuthenticityCertificatePayload {
  schema: "artpass.authenticity-certificate.v1";
  transferId: string;
  artworkId: string;
  artworkPublicId: string;
  artistName: string;
  artworkTitle: string;
  purchaseDate: string; // ISO date
  purchasePlace: string;
  warrantyContent: string;
  otherInfo: string | null;
  issuedByAddress: string;
  issuedByName: string;
  issuedToName: string;
  issuedAt: string;
  // 등록 진품확인서와 동일하게, 이미지 자체 대신 파일 ID + sha256만 담아 해시에 고정한다.
  frontImage: CertificateImageRef | null;
}

export function buildAuthenticityCertificatePayload(params: {
  transferId: string;
  artworkId: string;
  artworkPublicId: string;
  artistName: string;
  artworkTitle: string;
  purchaseDate: Date;
  purchasePlace: string;
  warrantyContent: string;
  otherInfo: string | null;
  issuedByAddress: string;
  issuedByName: string;
  issuedToName: string;
  issuedAt: Date;
  frontImage: CertificateImageRef | null;
}): AuthenticityCertificatePayload {
  return {
    schema: "artpass.authenticity-certificate.v1",
    transferId: params.transferId,
    artworkId: params.artworkId,
    artworkPublicId: params.artworkPublicId,
    artistName: params.artistName,
    artworkTitle: params.artworkTitle,
    purchaseDate: params.purchaseDate.toISOString(),
    purchasePlace: params.purchasePlace,
    warrantyContent: params.warrantyContent,
    otherInfo: params.otherInfo,
    issuedByAddress: params.issuedByAddress,
    issuedByName: params.issuedByName,
    issuedToName: params.issuedToName,
    issuedAt: params.issuedAt.toISOString(),
    frontImage: params.frontImage,
  };
}

export function hashAuthenticityCertificatePayload(payload: AuthenticityCertificatePayload): `0x${string}` {
  return `0x${sha256Hex(Buffer.from(stableStringify(payload), "utf-8"))}`;
}

export function renderAuthenticityCertificateHtml(params: {
  payload: AuthenticityCertificatePayload;
  documentHash: `0x${string}`;
  signature: string;
  artworkPageUrl: string;
  fileUrlBase?: string;
}): string {
  const { payload, documentHash, signature, artworkPageUrl, fileUrlBase = "/api/files" } = params;
  const purchaseDateShort = new Date(payload.purchaseDate).toLocaleDateString("ko-KR");
  const issuedAtShort = new Date(payload.issuedAt).toLocaleDateString("ko-KR");
  const frontImageSrc = payload.frontImage ? `${fileUrlBase}/${payload.frontImage.documentFileId}` : null;

  const rows: [string, string][] = [
    ["작가", escapeHtml(payload.artistName)],
    ["작품명", escapeHtml(payload.artworkTitle)],
    ["구매일자", escapeHtml(purchaseDateShort)],
    ["구매처", escapeHtml(payload.purchasePlace)],
    ["보증내용", `<span class="multiline">${escapeHtml(payload.warrantyContent)}</span>`],
    ...(payload.otherInfo ? ([["기타 정보", `<span class="multiline">${escapeHtml(payload.otherInfo)}</span>`]] as [string, string][]) : []),
    ["양도인(매도인)", `${escapeHtml(payload.issuedByName)} · <span class="hash">${escapeHtml(payload.issuedByAddress)}</span>`],
    ["양수인(매수인)", escapeHtml(payload.issuedToName)],
    ["발급일", issuedAtShort],
    ["문서 해시", `<span class="hash">${escapeHtml(documentHash)}</span>`],
    ["지갑 서명", `<span class="hash">${escapeHtml(signature)}</span>`],
  ];

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>ARTPASS 진품증명서 · ${escapeHtml(payload.artworkTitle)}</title>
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
  h1 { font-weight: 400; font-size: 24px; letter-spacing: -0.3px; margin: 6px 0 14px; }
  .artwork-image { width:100%; height:190px; object-fit:contain; background:#efe9de; border-radius:8px; border:1px solid #e6dfd8; display:block; margin-bottom:14px; }
  table { width:100%; border-collapse: collapse; font-family: Arial, sans-serif; font-size: 12.5px; }
  td { padding: 6px 0; border-bottom: 1px solid #ebe6df; vertical-align: top; line-height:1.4; }
  td.k { color:#6c6a64; width: 130px; white-space:nowrap; }
  .multiline { white-space: pre-wrap; }
  .hash { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 11px; color:#3d3d3a; word-break: break-all; }
  .bottom-row { margin-top: 20px; display:flex; align-items:flex-end; justify-content:flex-end; gap:16px; }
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
    .signature-box { width: 100%; }
  }
</style>
</head>
<body>
  <div class="toolbar no-print">
    <a class="toolbar-logo" href="${escapeHtml(artworkPageUrl)}"><span>✦</span> ARTPASS</a>
    <div class="toolbar-actions">
      <a href="${escapeHtml(artworkPageUrl)}">← 작품으로 돌아가기</a>
      <button type="button" onclick="window.print()">인쇄하기</button>
      <button type="button" class="primary" onclick="window.print()">PDF 다운로드</button>
    </div>
  </div>
  <div class="sheet">
    <div class="head-row">
      <div class="brand">ARTPASS · 거래 진품증명서</div>
      <span class="badge">지갑 서명 완료</span>
    </div>
    <h1>${escapeHtml(payload.artworkTitle)}</h1>
    ${frontImageSrc ? `<img class="artwork-image" src="${escapeHtml(frontImageSrc)}" alt="작품 이미지" />` : ""}
    <table>
      ${rows.map(([k, v]) => `<tr><td class="k">${k}</td><td>${v}</td></tr>`).join("")}
    </table>

    <div class="bottom-row">
      <div class="signature-box">
        <div class="signature-line"></div>
        <p class="signature-caption">양도인 서명 (지갑)</p>
        <p class="signature-name">${escapeHtml(payload.issuedByName)}</p>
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
