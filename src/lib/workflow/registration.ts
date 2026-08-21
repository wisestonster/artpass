export const ARTWORK_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ["SUBMITTED", "REGISTRATION_CANCELLED"],
  SUBMITTED: ["UNDER_REVIEW", "APPROVED", "REJECTED"],
  UNDER_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["MINTING"],
  MINTING: ["REGISTERED", "APPROVED"], // APPROVED = rollback on chain-tx failure, safe to retry
  REGISTERED: ["SUSPENDED", "LOST", "DESTROYED"],
  REJECTED: ["DRAFT"], // resubmission after edits starts a new registration cycle
  SUSPENDED: ["REGISTERED"],
  LOST: ["REGISTERED"],
  DESTROYED: [],
  REGISTRATION_CANCELLED: [],
};

export class InvalidTransitionError extends Error {
  constructor(from: string, to: string) {
    super(`상태를 ${from} → ${to} 로 변경할 수 없습니다.`);
  }
}

export function assertArtworkTransition(from: string, to: string) {
  const allowed = ARTWORK_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) throw new InvalidTransitionError(from, to);
}
