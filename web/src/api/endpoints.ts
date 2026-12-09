import { api, toQuery } from './client';
import type {
  AdminDispute,
  Application,
  Category,
  DisputeResolution,
  HelpRequest,
  Ledger,
  Me,
  MyApplication,
  Page,
  RequestDetail,
  RequestStatus,
} from './types';

export interface RequestInput {
  title: string;
  description: string;
  category: Category;
  rewardPoints: number;
  dueAt: string;
}

export const authApi = {
  me: () => api<{ user: Me }>('/auth/me'),
  login: (email: string, password: string) =>
    api<{ user: Me }>('/auth/login', { method: 'POST', body: { email, password } }),
  signup: (email: string, password: string, nickname: string) =>
    api<{ user: Me }>('/auth/signup', { method: 'POST', body: { email, password, nickname } }),
  logout: () => api<void>('/auth/logout', { method: 'POST' }),
};

export const requestsApi = {
  list: (params: {
    status?: RequestStatus;
    category?: Category;
    q?: string;
    page?: number;
    size?: number;
  }) => api<Page<HelpRequest>>(`/requests${toQuery(params)}`),
  get: (id: number) => api<{ request: RequestDetail }>(`/requests/${id}`),
  /** idempotencyKey: 같은 작성 화면에서 여러 번 눌러도 요청이 한 번만 만들어지게 한다. */
  create: (input: RequestInput, idempotencyKey: string) =>
    api<{ request: HelpRequest; replayed: boolean }>('/requests', {
      method: 'POST',
      body: input,
      headers: { 'Idempotency-Key': idempotencyKey },
    }),
  update: (id: number, input: Partial<Omit<RequestInput, 'rewardPoints'>>) =>
    api<{ request: HelpRequest }>(`/requests/${id}`, { method: 'PATCH', body: input }),
  cancel: (id: number) =>
    api<{ request: HelpRequest }>(`/requests/${id}/cancel`, { method: 'POST' }),
  apply: (id: number, message: string) =>
    api<{ application: Application }>(`/requests/${id}/applications`, {
      method: 'POST',
      body: { message },
    }),
  select: (id: number, applicationId: number) =>
    api<unknown>(`/requests/${id}/select`, { method: 'POST', body: { applicationId } }),
  submit: (id: number) => api<unknown>(`/requests/${id}/submit`, { method: 'POST' }),
  confirm: (id: number) => api<unknown>(`/requests/${id}/confirm`, { method: 'POST' }),
  dispute: (id: number, reason: string) =>
    api<unknown>(`/requests/${id}/dispute`, { method: 'POST', body: { reason } }),
};

export const applicationsApi = {
  withdraw: (id: number) => api<unknown>(`/applications/${id}/withdraw`, { method: 'POST' }),
};

export const meApi = {
  requests: () => api<{ items: HelpRequest[] }>('/me/requests'),
  applications: () => api<{ items: MyApplication[] }>('/me/applications'),
  ledger: () => api<Ledger>('/me/ledger'),
};

export const adminApi = {
  disputes: (status?: 'OPEN' | 'RESOLVED') =>
    api<{ items: AdminDispute[] }>(`/admin/disputes${toQuery({ status })}`),
  resolve: (id: number, resolution: DisputeResolution, note: string) =>
    api<unknown>(`/admin/disputes/${id}/resolve`, { method: 'POST', body: { resolution, note } }),
};
