import { useEffect, useState } from 'react';

// 호버 가능한 마우스형 포인터 = 물리 키보드가 있는 데스크톱/노트북
// 터치 전용(호버 없음) 폰/태블릿은 창이 넓어도 false
const QUERY = '(hover: hover) and (pointer: fine)';

/** [1] 데스크톱 입력 환경 여부 (미디어 쿼리 변화 구독) */
export function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia(QUERY).matches);

  useEffect(() => {
    const media = window.matchMedia(QUERY);
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return isDesktop;
}
