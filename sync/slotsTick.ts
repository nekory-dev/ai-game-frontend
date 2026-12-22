import { useSyncExternalStore } from 'react';

/**
 * 계정 저장 데이터가 바뀌었을 수 있을 때(다른 기기 변경, 불러오기 실패) 증가하는 카운터.
 * 슬롯 목록 화면이 구독해 사라진 슬롯을 보여주지 않고 목록을 다시 읽도록 한다.
 */
let tick = 0;
const listeners = new Set<() => void>();

/** [1] 카운터 증가 후 구독자 통지 */
export const bumpSlots = () => {
  tick += 1;
  listeners.forEach(l => l());
};

/** [2] 슬롯 변경 카운터 구독 훅 */
export const useSlotsTick = (): number =>
  useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => tick);
