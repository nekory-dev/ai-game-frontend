import { useEffect } from 'react';
import { profileApi } from '../api/profileApi';
import { resolveLang, setLang } from '../ui/textStore';

/**
 * [1] 로그인 직후 계정 언어와 기기 언어 맞추기
 *
 * 계정에 언어가 있으면 계정 값이 이긴다 (기기 값이 다르면 계정 값으로 바꾸고 새로고침).
 * 계정에 언어가 없으면 지금 쓰는 언어를 저장하되, 지원 언어가 하나뿐일 때는 저장하지 않는다 (선택이 의미 없고, 나중에 언어가 늘었을 때 브라우저 언어를 따를 수 있게).
 * 동기화에 실패해도 화면 동작에는 영향이 없다.
 *
 * @param active 로그인 완료 상태일 때만 true
 */
export function useAccountLanguageSync(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    (async () => {
      try {
        const [options, profile] = await Promise.all([profileApi.languages(), profileApi.get()]);
        if (cancelled) return;
        const codes = options.map((o) => o.code);
        const current = resolveLang(codes);
        if (profile.language && codes.includes(profile.language)) {
          if (profile.language !== current) {
            setLang(profile.language);
            window.location.reload();
          }
        } else if (!profile.language && codes.length > 1) {
          await profileApi.saveLanguage(current);
        }
      } catch { /* 동기화 실패는 무시 */ }
    })();
    return () => { cancelled = true; };
  }, [active]);
}
