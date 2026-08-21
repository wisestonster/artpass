export const TRANSFER_TRANSITIONS: Record<string, string[]> = {
  REQUESTED: ["ACCEPTED", "REJECTED", "CANCELLED", "EXPIRED"],
  ACCEPTED: ["HANDOVER_PENDING", "CANCELLED"],
  HANDOVER_PENDING: ["READY_FOR_CHAIN", "CANCELLED", "DISPUTED"],
  READY_FOR_CHAIN: ["CHAIN_SUBMITTED", "CANCELLED"],
  CHAIN_SUBMITTED: ["COMPLETED", "CHAIN_FAILED"],
  CHAIN_FAILED: ["READY_FOR_CHAIN"], // retry
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
  EXPIRED: [],
  DISPUTED: [],
};

export class InvalidTransferTransitionError extends Error {
  constructor(from: string, to: string) {
    super(`이전 상태를 ${from} → ${to} 로 변경할 수 없습니다.`);
  }
}

export function assertTransferTransition(from: string, to: string) {
  const allowed = TRANSFER_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) throw new InvalidTransferTransitionError(from, to);
}
