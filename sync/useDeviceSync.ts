import { useEffect, useRef } from 'react';

/** 서버 이벤트 스트림 메시지 (기기 간 동기화) */
export interface SyncEvent {
  type: 'hello' | 'busy' | 'idle' | 'changed' | 'draft';
  /** 이벤트 대상 게임 (`hello`, `changed` 는 계정의 현재 게임, 없으면 null) */
  sessionId: string | null;
  turnNo?: number;
  /** `draft`: 다른 기기 입력창 텍스트. `hello`: 최신 초안이 있으면 그 텍스트 */
  text?: string;
  draft?: string | null;
  /** 변경을 일으킨 탭 (요청에 실은 X-Client-Id). 모르면 null */
  origin?: string | null;
}

const TYPES: SyncEvent['type'][] = ['hello', 'busy', 'idle', 'changed', 'draft'];
const RETRY_MS = 15_000;

/**
 * [1] 계정 이벤트 스트림(/api/game/events) 구독 훅
 *
 * 다른 기기의 변경을 이 화면에 반영. 연결이 끊기면 브라우저가 자동 재연결하고 서버가 현재 상태를 `hello` 로 알려준다.
 * 스트림이 닫힌 경우(예: 비로그인)만 RETRY_MS 간격으로 직접 재시도.
 *
 * @param onEvent 이벤트 수신 콜백 (최신 콜백을 ref 로 참조하므로 재구독 없음)
 */
export function useDeviceSync(onEvent: (event: SyncEvent) => void) {
  const handler = useRef(onEvent);
  handler.current = onEvent;

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    let source: EventSource | null = null;
    let retry: number | undefined;
    let stopped = false;

    /** [2] 스트림 연결 및 이벤트 타입별 리스너 등록 */
    const open = () => {
      source = new EventSource('/api/game/events', { withCredentials: true });
      for (const type of TYPES) {
        source.addEventListener(type, (e: MessageEvent) => {
          try { handler.current({ ...JSON.parse(e.data), type }); } catch { /* 형식이 깨진 이벤트는 무시 */ }
        });
      }
      source.onerror = () => {
        if (!stopped && source?.readyState === EventSource.CLOSED) {
          source.close();
          retry = window.setTimeout(open, RETRY_MS);
        }
      };
    };
    open();

    return () => {
      stopped = true;
      window.clearTimeout(retry);
      source?.close();
    };
  }, []);
}
