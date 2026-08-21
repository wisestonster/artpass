export const ARTWORK_STATUS_LABEL: Record<string, string> = {
  DRAFT: "임시저장",
  SUBMITTED: "제출됨",
  UNDER_REVIEW: "심사중",
  APPROVED: "승인됨",
  MINTING: "발행중",
  REGISTERED: "등기완료",
  REJECTED: "반려됨",
  SUSPENDED: "등기정지",
  LOST: "분실",
  DESTROYED: "멸실",
  REGISTRATION_CANCELLED: "등록취소",
};

export const ARTWORK_STATUS_TONE: Record<string, "neutral" | "warning" | "success" | "error"> = {
  DRAFT: "neutral",
  SUBMITTED: "neutral",
  UNDER_REVIEW: "warning",
  APPROVED: "warning",
  MINTING: "warning",
  REGISTERED: "success",
  REJECTED: "error",
  SUSPENDED: "error",
  LOST: "error",
  DESTROYED: "error",
  REGISTRATION_CANCELLED: "error",
};

export const TRANSFER_STATUS_LABEL: Record<string, string> = {
  REQUESTED: "이전 요청됨",
  ACCEPTED: "양수인 동의완료",
  HANDOVER_PENDING: "인도 확인중",
  READY_FOR_CHAIN: "체인 실행 대기",
  CHAIN_SUBMITTED: "체인 제출됨",
  COMPLETED: "이전 완료",
  REJECTED: "반려됨",
  CANCELLED: "취소됨",
  EXPIRED: "만료됨",
  CHAIN_FAILED: "체인 실패",
  DISPUTED: "분쟁중",
};

export const TRANSFER_STATUS_TONE: Record<string, "neutral" | "warning" | "success" | "error"> = {
  REQUESTED: "neutral",
  ACCEPTED: "neutral",
  HANDOVER_PENDING: "warning",
  READY_FOR_CHAIN: "warning",
  CHAIN_SUBMITTED: "warning",
  COMPLETED: "success",
  REJECTED: "error",
  CANCELLED: "error",
  EXPIRED: "error",
  CHAIN_FAILED: "error",
  DISPUTED: "error",
};
