/** 관리자 API 호출. 화면과 API 가 같은 호스트에서 제공되므로 상대 경로를 쓰고 쿠키는 브라우저가 보낸다. */

export interface AdminMe { id: number; email: string }
export interface UserRow {
  id: number; email: string; role: string; emailVerified: boolean; disabled: boolean; invited: boolean;
  createdAt: number; lastPlayedAt: number | null; todayKrw: number; monthKrw: number; nickname: string | null; tag: string | null;
}
export interface RequestRow {
  id: number; email: string; note: string; status: 'pending' | 'approved' | 'rejected';
  inviteId: number | null; decidedAt: number | null; createdAt: number;
}
export interface InviteRow {
  id: number; note: string; email: string | null; maxUses: number; usedCount: number;
  expiresAt: number | null; revoked: boolean; createdAt: number; state: 'active' | 'used' | 'expired' | 'revoked';
}
export interface IssuedInvite { id: number; code: string; expiresAt: number | null }
export interface DayUsage { day: string; playersKrw: number; adminKrw: number; calls: number }
export interface UsageSummary { monthKrw: number; monthLimitKrw: number; dailyLimitKrw: number; rate: number; days: DayUsage[] }
export interface SessionRow { id: string; slot: number | null; turnNo: number; updatedAt: number }
export interface MessageRow { seq: number; role: string; content: string; createdAt: number }
export interface AuditRow {
  id: number; adminUserId: number; action: string; targetType: string | null; targetId: string | null;
  detail: string | null; ip: string | null; createdAt: number;
}

export interface OrderRow {
  orderId: string; userId: number; productCode: string; productName: string; amountKrw: number; creditCredits: number;
  status: string; provider: string; method: string | null; receiptUrl: string | null; createdAt: number;
}
export interface RefundResult { refundId: number; orderId: string; amountKrw: number; creditsClawed: number; status: string }
export interface LedgerRow { id: number; deltaCredits: number; type: string; refType: string; refId: string; balanceAfter: number; memo: string; createdAt: number }
export interface UserCredits { userId: number; balance: number; ledger: LedgerRow[] }

/** 서버가 돌려준 오류 (HTTP 상태와 한국어 메시지). */
export class AdminApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** 로그인 세션이 끝났을 때 발행하는 이벤트 이름 (App 이 로그인 화면으로 되돌림). */
export const UNAUTHORIZED_EVENT = 'admin:unauthorized';

/**
 * [1] 관리자 API 호출 공통 처리
 *
 * 본문이 있으면 JSON 으로 보내고, 실패하면 서버의 {"error"} 메시지를 담은 AdminApiError 를 던진다.
 * 로그인 요청이 아닌데 401 이면 세션 만료로 보고 이벤트를 발행한다.
 */
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch('/api/admin' + path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 && path !== '/auth/login') window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  if (!res.ok) {
    let message = '요청을 처리하지 못했습니다.';
    try {
      const data = await res.json();
      if (typeof data?.error === 'string') message = data.error;
    } catch { /* 본문이 JSON 이 아니면 기본 메시지 사용 */ }
    throw new AdminApiError(res.status, message);
  }
  return res.json() as Promise<T>;
}

const qs = (params: Record<string, string | number | undefined>) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== '');
  return entries.length ? '?' + entries.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&') : '';
};

export const api = {
  login: (email: string, password: string) => call<AdminMe>('POST', '/auth/login', { email, password }),
  logout: () => call<{ ok: boolean }>('POST', '/auth/logout'),
  me: () => call<AdminMe>('GET', '/auth/me'),
  requests: (status: string) => call<RequestRow[]>('GET', '/signup-requests' + qs({ status })),
  approve: (id: number) => call<{ ok: boolean; expiresAt: number }>('POST', `/signup-requests/${id}/approve`),
  reject: (id: number) => call<{ ok: boolean }>('POST', `/signup-requests/${id}/reject`),
  invites: () => call<InviteRow[]>('GET', '/invites'),
  issueInvite: (body: { note?: string; email?: string; maxUses?: number; ttlDays?: number }) => call<IssuedInvite>('POST', '/invites', body),
  revokeInvite: (id: number) => call<{ ok: boolean }>('DELETE', `/invites/${id}`),
  users: (q: string) => call<UserRow[]>('GET', '/users' + qs({ q, limit: 200 })),
  setDisabled: (id: number, disabled: boolean) => call<{ ok: boolean }>('POST', `/users/${id}/${disabled ? 'disable' : 'enable'}`),
  usage: (days: number) => call<UsageSummary>('GET', '/usage/summary' + qs({ days })),
  audit: (limit: number) => call<AuditRow[]>('GET', '/audit' + qs({ limit })),
  payments: (status: string) => call<OrderRow[]>('GET', '/payments' + qs({ status, limit: 200 })),
  refund: (orderId: string, amountKrw: number, reason: string) => call<RefundResult>('POST', `/payments/${encodeURIComponent(orderId)}/refund`, { amountKrw, reason }),
  userCredits: (userId: number) => call<UserCredits>('GET', `/users/${userId}/credits`),
  grantCredits: (userId: number, amountCredits: number, memo: string) => call<UserCredits>('POST', `/users/${userId}/credits`, { amountCredits, memo }),
  sessions: (userId: number) => call<SessionRow[]>('GET', `/users/${userId}/sessions`),
  messages: (userId: number, sessionId: string, reason: string) =>
    call<MessageRow[]>('GET', `/users/${userId}/sessions/${encodeURIComponent(sessionId)}/messages` + qs({ reason, limit: 500 })),
};
