import { OWN_KEY_PROBLEM_EVENT, api } from './client';

/** 사용자 API 키 등록, 상태, 삭제 API (/api/credits/api-key). 키 값은 서버로 보내기만 하고 화면 상태에 남기지 않는다. */

export interface KeyStatus {
  /** 서버가 사용자 키 기능을 켜 두었는지 */
  enabled: boolean;
  registered: boolean;
  /** 키 끝 4자리 (식별용, 키 값은 서버도 돌려주지 않는다) */
  last4: string | null;
  updatedAt: number | null;
}

export const userKeyApi = {
  status: () => api<KeyStatus>('GET', '/api/credits/api-key'),
  register: (apiKey: string, termsVersion: string) => api<KeyStatus>('PUT', '/api/credits/api-key', { apiKey, termsVersion }),
  remove: () => api<KeyStatus>('DELETE', '/api/credits/api-key'),
};

/**
 * [1] 턴 오류가 등록한 키의 문제(OWN_KEY_*)면 키 등록 창을 열도록 알림
 *
 * 서버가 준 안내 문구를 그대로 창에 보여준다 (키 거절, 한도 초과, 결제 문제, 모델 접근 불가).
 */
export function announceOwnKeyProblem(error: { code?: string; message?: string } | undefined): void {
  if (error?.code?.startsWith('OWN_KEY_')) window.dispatchEvent(new CustomEvent<string>(OWN_KEY_PROBLEM_EVENT, { detail: error.message ?? '' }));
}
