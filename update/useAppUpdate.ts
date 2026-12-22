import { useCallback, useEffect, useRef, useState } from 'react';
import { bundleOf, isNewDeployment, serverStartOf } from './versions';

const CHECK_EVERY_MS = 5 * 60_000;
const MIN_GAP_MS = 30_000;

/** [1] 현재 로드된 번들 경로 조회 */
const loadedBundle = (): string | null => bundleOf(document);      // 개발 환경은 null (Vite 가 모듈을 직접 서빙하므로 비교 대상 없음)

/** [1-1] 서버 시작 시각 조회 (서버 재시작, 오류, 오프라인이면 null) */
const readServerStart = async (): Promise<number | null> => {
  try {
    const response = await fetch('/api/health', { cache: 'no-store' });
    return response.ok ? serverStartOf(await response.json()) : null;
  } catch {
    return null;
  }
};

/**
 * [2] 새 배포 감지 훅
 *
 * 화면(번들 해시)과 서버(시작 시각)를 모두 본다. 둘 중 하나라도 달라지면 새 배포다 (백엔드만 바뀐 배포도 감지).
 * 탭 복귀, 네트워크 복구, 주기(CHECK_EVERY_MS)마다 확인. 진행 중인 게임을 보는 사람이 없을 때만 자동 새로고침
 * (타이틀 화면, 또는 백그라운드 탭이면서 입력/대기 중인 작업 없음). 그 외에는 `available` 로 앱이 버튼을 띄우게 한다.
 * 새로고침해도 로그인(쿠키)과 게임(서버)은 유지.
 *
 * @param options.onTitle 타이틀 화면 여부
 * @param options.quiet 입력/대기 중인 작업이 없는 상태
 */
export function useAppUpdate(options: { onTitle: boolean; quiet: boolean }) {
  const { onTitle, quiet } = options;
  const [available, setAvailable] = useState(false);
  const current = useRef<string | null>(loadedBundle());
  const serverBaseline = useRef<number | null>(null);
  const lastCheck = useRef(0);

  // 이 페이지가 처음 본 서버 시작 시각을 기준으로 삼는다 (운영 빌드에서만)
  useEffect(() => {
    if (!current.current) return;
    void readServerStart().then(value => { if (serverBaseline.current === null) serverBaseline.current = value; });
  }, []);

  /** [3] index.html 의 번들 주소와 서버 시작 시각을 다시 받아 비교 (MIN_GAP_MS 이내 중복 호출 무시) */
  const check = useCallback(async () => {
    if (!current.current || Date.now() - lastCheck.current < MIN_GAP_MS) return;
    lastCheck.current = Date.now();
    try {
      // 매번 다른 URL + 캐시 미사용: 서비스 워커가 순수 /index.html 요청에 저장본으로 응답하기 때문
      const [page, server] = await Promise.all([
        fetch(`/index.html?_=${Date.now()}`, { cache: 'no-store' }).then(r => (r.ok ? r.text() : null)).catch(() => null),
        readServerStart(),
      ]);
      const latest = page === null ? null : bundleOf(new DOMParser().parseFromString(page, 'text/html'));
      // 처음에 서버가 응답하지 못했으면 지금 값을 기준으로 삼는다 (서버 비교는 다음 확인부터, 번들 비교는 바로)
      if (serverBaseline.current === null && server !== null) serverBaseline.current = server;
      if (isNewDeployment(current.current, latest, serverBaseline.current, server)) setAvailable(true);
    } catch { /* 오프라인: 다음 확인에서 처리 */ }
  }, []);

  // 탭 복귀/온라인 복귀/주기 타이머로 확인 (첫 확인은 20초 뒤)
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    const timer = window.setInterval(() => void check(), CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', check);
    const first = window.setTimeout(() => void check(), 20_000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(first);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', check);
    };
  }, [check]);

  // 새 버전이 있으면 사용자가 눈치채지 못할 때 자동 새로고침
  useEffect(() => {
    if (!available) return;
    if (onTitle) { window.location.reload(); return; }
    const reloadIfHidden = () => { if (document.visibilityState === 'hidden' && quiet) window.location.reload(); };
    reloadIfHidden();
    document.addEventListener('visibilitychange', reloadIfHidden);
    return () => document.removeEventListener('visibilitychange', reloadIfHidden);
  }, [available, onTitle, quiet]);

  return { available, reload: () => window.location.reload() };
}
