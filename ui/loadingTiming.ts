/** 불러오기 로딩 화면의 시간 기준 (로딩 화면과 효과음 타이밍이 같은 값을 쓴다) */

/** 이 시간 안에 끝나는 작업은 로딩 화면을 보이지 않는다 (깜빡임 방지) */
export const LOADING_SHOW_DELAY_MS = 250;
/** 완료 연출: 지금 값에서 100% 까지 채우는 시간 */
export const LOADING_FILL_MS = 350;
/** 완료 연출: 100% 를 보여 주는 시간 */
export const LOADING_HOLD_MS = 350;
/** 완료 연출 전체 시간 (밖에서 이 시간만큼 기다렸다 화면을 바꾸면 100% 를 본 뒤에 넘어간다) */
export const LOADING_FINISH_MS = LOADING_FILL_MS + LOADING_HOLD_MS;

/**
 * [1] 작업이 끝난 뒤 효과음을 낼 때까지 기다릴 시간(ms)
 *
 * 로딩 화면이 보인 작업이면 100% 에 도달한 시점(채우기가 끝난 뒤)에, 보이지 않았으면 바로 낸다.
 *
 * @param startedAt 작업을 시작한 시각 (performance.now())
 */
export const soundDelayAfter = (startedAt: number): number =>
  performance.now() - startedAt > LOADING_SHOW_DELAY_MS ? LOADING_FILL_MS : 0;
