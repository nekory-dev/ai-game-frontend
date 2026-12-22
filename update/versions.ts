/**
 * 새 배포 감지용 순수 함수 모음 (화면 훅에서 분리, 번들 이름 형식에 의존하지 않음).
 */

/** 문서의 번들 모듈 스크립트 선택자: 빌드 결과는 /assets/ 아래에 내용 해시가 붙은 이름으로 나온다 */
const BUNDLE_SELECTOR = 'script[type="module"][src*="/assets/"]';

/** 문서에서 쿼리할 수 있는 최소 모양 (브라우저 Document 와 테스트용 대역이 함께 만족) */
export interface QueryableDocument {
  querySelector(selector: string): { getAttribute(name: string): string | null } | null;
}

/**
 * [1] 문서에서 번들 스크립트 주소 조회
 *
 * @returns 주소 (예: /assets/main-AbC123.js), 개발 서버처럼 번들이 없으면 null
 */
export const bundleOf = (doc: QueryableDocument): string | null =>
  doc.querySelector(BUNDLE_SELECTOR)?.getAttribute('src') ?? null;

/**
 * [2] 헬스 응답에서 서버 시작 시각 추출
 *
 * @returns epoch millis, 형식이 맞지 않으면 null (오류 응답, 옛 서버 등은 비교 대상에서 제외)
 */
export const serverStartOf = (body: unknown): number | null => {
  const value = (body as { startedAt?: unknown } | null)?.startedAt;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

/**
 * [3] 새 배포 여부 판정
 *
 * @param loaded 이 페이지가 로드될 때의 번들 주소 (없으면 판정하지 않음)
 * @param latest 지금 서버가 내려주는 번들 주소 (조회 실패는 null, 판정하지 않음)
 * @param baseline 이 페이지가 처음 본 서버 시작 시각 (아직 못 봤으면 null)
 * @param server 지금 서버 시작 시각 (조회 실패는 null, 판정하지 않음)
 * @returns 화면 번들이나 서버 중 하나라도 달라졌으면 true
 */
export const isNewDeployment = (loaded: string | null, latest: string | null, baseline: number | null, server: number | null): boolean => {
  if (loaded && latest && latest !== loaded) return true;
  return baseline !== null && server !== null && server !== baseline;
};
