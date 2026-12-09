import type { ApplicationStatus, Category, LedgerType, RequestStatus } from '../api/types';

export const CATEGORY_LABEL: Record<Category, string> = {
  STUDY: '학습',
  ERRAND: '심부름',
  TECH: '기술·코딩',
  ETC: '기타',
};

export const STATUS_LABEL: Record<RequestStatus, string> = {
  OPEN: '모집 중',
  MATCHED: '진행 중',
  SUBMITTED: '완료 확인 대기',
  COMPLETED: '완료',
  CANCELLED: '취소됨',
  DISPUTED: '분쟁 중',
  RESOLVED: '분쟁 종료',
};

/** 상태 배지 색상 */
export const STATUS_TONE: Record<RequestStatus, 'green' | 'blue' | 'amber' | 'gray' | 'red'> = {
  OPEN: 'green',
  MATCHED: 'blue',
  SUBMITTED: 'amber',
  COMPLETED: 'gray',
  CANCELLED: 'gray',
  DISPUTED: 'red',
  RESOLVED: 'gray',
};

export const APPLICATION_LABEL: Record<ApplicationStatus, string> = {
  APPLIED: '대기 중',
  SELECTED: '선택됨',
  REJECTED: '선택되지 않음',
  WITHDRAWN: '철회함',
};

export const LEDGER_LABEL: Record<LedgerType, string> = {
  SIGNUP_BONUS: '가입 보너스',
  HOLD: '요청 등록 (보상 묶어둠)',
  PAYOUT: '도움 보상 받음',
  REFUND: '환불',
};

export const points = (n: number) => `${n.toLocaleString('ko-KR')}P`;
export const signedPoints = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('ko-KR')}P`;

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "3시간 남음", "2일 남음", "마감됨" */
export function dueText(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return '마감됨';
  const hours = Math.floor(diff / 3600_000);
  if (hours < 1) return `${Math.max(1, Math.floor(diff / 60_000))}분 남음`;
  if (hours < 24) return `${hours}시간 남음`;
  return `${Math.floor(hours / 24)}일 남음`;
}

/** <input type="datetime-local">용 값 (로컬 시간) */
export function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 중복 등록 방지용 키. 작성 화면 하나당 하나를 만들어 재시도에도 같은 키를 보낸다. */
export function newIdempotencyKey(): string {
  // randomUUID는 HTTPS·localhost(보안 컨텍스트)에서만 있다. 배포 서버는 HTTP라
  // 어디서나 쓸 수 있는 getRandomValues로 같은 형식(UUID v4)을 만든다.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
