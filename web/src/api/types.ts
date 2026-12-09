// 서버 API 응답 타입 (server/src/modules/* 의 DTO와 같은 구조)

export type Role = 'STUDENT' | 'ADMIN';
export type Category = 'STUDY' | 'ERRAND' | 'TECH' | 'ETC';
export type RequestStatus =
  | 'OPEN'
  | 'MATCHED'
  | 'SUBMITTED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'DISPUTED'
  | 'RESOLVED';
export type ApplicationStatus = 'APPLIED' | 'SELECTED' | 'REJECTED' | 'WITHDRAWN';
export type LedgerType = 'SIGNUP_BONUS' | 'HOLD' | 'PAYOUT' | 'REFUND';
export type DisputeResolution = 'PAY_HELPER' | 'REFUND_REQUESTER';

export interface UserSummary {
  id: number;
  nickname: string;
}

export interface Me {
  id: number;
  email: string;
  nickname: string;
  role: Role;
  pointBalance: number;
}

export interface HelpRequest {
  id: number;
  title: string;
  description: string;
  category: Category;
  rewardPoints: number;
  dueAt: string;
  status: RequestStatus;
  statusLabel: string;
  requester: UserSummary;
  helper: UserSummary | null;
  applicantCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Application {
  id: number;
  applicant: UserSummary;
  message: string;
  status: ApplicationStatus;
  createdAt: string;
}

export interface Dispute {
  id: number;
  requestId: number;
  openedById: number;
  reason: string;
  status: 'OPEN' | 'RESOLVED';
  resolution: DisputeResolution | null;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface Actions {
  edit: boolean;
  cancel: boolean;
  apply: boolean;
  withdraw: boolean;
  select: boolean;
  submit: boolean;
  confirm: boolean;
  dispute: boolean;
}

export interface RequestDetail extends HelpRequest {
  applications?: Application[];
  myApplication: Application | null;
  dispute?: Dispute | null;
  actions: Actions;
}

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
}

export interface MyApplication {
  id: number;
  message: string;
  status: ApplicationStatus;
  createdAt: string;
  request: {
    id: number;
    title: string;
    rewardPoints: number;
    status: RequestStatus;
    statusLabel: string;
    requester: UserSummary;
  };
}

export interface LedgerEntry {
  id: number;
  type: LedgerType;
  amount: number;
  balanceAfter: number;
  createdAt: string;
  request: { id: number; title: string } | null;
}

export interface Ledger {
  balance: number;
  held: number;
  entries: LedgerEntry[];
}

export interface AdminDispute extends Dispute {
  openedBy: UserSummary;
  resolvedBy: UserSummary | null;
  request: {
    id: number;
    title: string;
    rewardPoints: number;
    status: RequestStatus;
    requester: UserSummary;
    helper: UserSummary | null;
  };
}
