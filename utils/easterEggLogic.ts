/** 이스터에그 모드 종류 */
export type EasterEggMode = 'DEFAULT' | 'NOA' | 'ROWAN';

/** [1] 모드별 테마 CSS 클래스 반환 (기본 모드는 빈 문자열) */
export const getEasterEggTheme = (activeMode: EasterEggMode): string => {
  if (activeMode === 'ROWAN') return 'vantor-theme';
  if (activeMode === 'NOA') return 'easter-egg-mode';
  return '';
};
