import { currentLang } from '../ui/textStore';

/**
 * 백엔드 전용 동일 출처 JSON 클라이언트.
 * 인증은 httpOnly 쿠키라 JS 에서 토큰을 다루지 않는다.
 * 개발은 Vite, 운영은 리버스 프록시가 /api 를 백엔드로 전달.
 */

/** 세션 만료(401) 시 window 로 발행하는 이벤트 이름 */
export const AUTH_EXPIRED_EVENT = 'cp-auth-expired';

/** 초대 코드 입력이 필요하다는 응답(403, INVITE_REQUIRED)을 받으면 window 로 발행하는 이벤트 이름 */
export const INVITE_REQUIRED_EVENT = 'cp-invite-required';

/** 크레딧이 부족하다는 응답(402, CREDIT_REQUIRED)을 받으면 window 로 발행하는 이벤트 이름 (상점 화면을 연다) */
export const CREDIT_REQUIRED_EVENT = 'cp-credit-required';

/** 크레딧이 소진되어 사용자 API 키 등록이 필요하다는 응답(402, OWN_KEY_REQUIRED)을 받으면 window 로 발행하는 이벤트 이름 (키 등록 창을 연다) */
export const OWN_KEY_REQUIRED_EVENT = 'cp-own-key-required';

/** 계정 진행 정보(타이틀 테마 등)가 바뀌어 다시 조회해야 할 때 window 로 발행하는 이벤트 이름 */
export const PROGRESS_CHANGED_EVENT = 'cp-progress-changed';

/** 등록한 키에 문제가 있어 호출이 실패했을 때(OWN_KEY_*) window 로 발행하는 이벤트 이름 (detail 은 서버가 준 안내 문구, 키 등록 창을 연다) */
export const OWN_KEY_PROBLEM_EVENT = 'cp-own-key-problem';

/** 크레딧 잔액이 바뀌었을 수 있을 때(충전, 수령) window 로 발행하는 이벤트 이름 */
export const CREDITS_CHANGED_EVENT = 'cp-credits-changed';

/** 브라우저 탭 식별자. 모든 요청에 실어 보내 서버 이벤트가 변경 주체를 알려주게 한다. */
export const CLIENT_ID: string = (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
  ? crypto.randomUUID()
  : `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/** 서버 오류 응답 (HTTP 상태, 서버 오류 코드 포함) */
export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

/** 서버 오류 문구의 언어: 화면이 고른 언어(없으면 브라우저 언어)를 X-Lang 으로 보낸다 */
const langHeaders = (headers: Record<string, string>): Record<string, string> => {
  const lang = currentLang();
  return lang ? { ...headers, 'X-Lang': lang } : headers;
};

/**
 * [1] 백엔드 JSON 호출
 *
 * 비-OK 응답은 ApiError 로 변환. /api/auth/ 외 경로의 401 은 만료 이벤트, 403 INVITE_REQUIRED 는 코드 입력 이벤트, 402 CREDIT_REQUIRED 는 상점 이벤트, 402 OWN_KEY_REQUIRED 는 키 등록 이벤트 발행. 204 는 undefined 반환.
 *
 * @param body 있으면 JSON 직렬화 후 전송
 * @param opts.keepalive 페이지 이탈 중에도 요청 유지
 * @param opts.timeoutMs 있으면 이 시간 안에 응답(본문 포함)이 끝나지 않을 때 요청을 끊고 code TIMEOUT 인 ApiError 로 reject (모바일에서 연결이 조용히 끊겨 화면이 영구히 대기하는 것을 막음)
 * @throws ApiError 응답 실패 또는 시간 초과 시 발생
 */
export async function api<T = any>(method: string, path: string, body?: unknown, opts: { keepalive?: boolean; timeoutMs?: number } = {}): Promise<T> {
  const controller = opts.timeoutMs ? new AbortController() : undefined;
  const timer = controller ? window.setTimeout(() => controller.abort(), opts.timeoutMs) : undefined;
  try {
    const response = await fetch(path, {
      method,
      headers: langHeaders(body !== undefined ? { 'Content-Type': 'application/json', 'X-Client-Id': CLIENT_ID } : { 'X-Client-Id': CLIENT_ID }),
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      keepalive: opts.keepalive,
      signal: controller?.signal,
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      if (response.status === 401 && !path.startsWith('/api/auth/')) {
        window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
      }
      if (response.status === 403 && errorData.code === 'INVITE_REQUIRED') {
        window.dispatchEvent(new Event(INVITE_REQUIRED_EVENT));
      }
      if (response.status === 402 && errorData.code === 'CREDIT_REQUIRED') {
        window.dispatchEvent(new Event(CREDIT_REQUIRED_EVENT));
      }
      if (response.status === 402 && errorData.code === 'OWN_KEY_REQUIRED') {
        window.dispatchEvent(new Event(OWN_KEY_REQUIRED_EVENT));
      }
      throw new ApiError(errorData.error || `API Error: ${response.statusText}`, response.status, errorData.code);
    }
    if (response.status === 204) return undefined as T;
    return await response.json();
  } catch (error) {
    if (controller?.signal.aborted) throw new ApiError('Request timed out', 0, 'TIMEOUT');
    throw error;
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}
