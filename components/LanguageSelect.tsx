import React, { useEffect, useState } from 'react';
import { LanguageOption, profileApi } from '../api/profileApi';
import { resolveLang, setLang, useText } from '../ui/textStore';

interface Props {
  /** true 면 로그인한 계정에도 저장 (계정 설정), false 면 이 기기에만 저장 (로그인 화면) */
  persist: boolean;
  className?: string;
}

/**
 * 언어 선택 버튼. 서버가 알려준 지원 언어가 둘 이상일 때만 보이고, 각 버튼은 그 언어 자신의 이름으로 표시한다.
 * 선택하면 저장한 뒤 새로고침해서 화면 문구와 게임 화면 문구를 모두 새 언어로 맞춘다.
 */
const LanguageSelect: React.FC<Props> = ({ persist, className }) => {
  const { t } = useText();
  const [options, setOptions] = useState<LanguageOption[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    profileApi.languages().then((list) => { if (!cancelled) setOptions(list); }).catch(() => { /* 목록을 못 받으면 선택 버튼을 숨긴다 */ });
    return () => { cancelled = true; };
  }, []);

  if (options.length < 2) return null;
  const current = resolveLang(options.map((o) => o.code));

  const choose = async (code: string) => {
    if (busy || code === current) return;
    setBusy(true);
    setLang(code);
    if (persist) await profileApi.saveLanguage(code).catch(() => { /* 계정 저장 실패해도 이 기기에서는 바뀐다 */ });
    window.location.reload();
  };

  return (
    <div className={className}>
      <span className="orbitron text-[9px] tracking-[0.3em] text-gray-400 uppercase mb-1.5 block">{t('common.language_label')}</span>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('common.language_label')}>
        {options.map((o) => (
          <button key={o.code} type="button" role="radio" aria-checked={current === o.code} disabled={busy} onClick={() => choose(o.code)}
            className={`orbitron text-[10px] font-black tracking-[0.2em] px-3 py-1.5 border ${current === o.code ? 'border-cyan-300 text-cyan-200 bg-cyan-500/15' : 'border-gray-700 text-gray-400 hover:border-cyan-500/50 hover:text-gray-200'}`}>
            {o.name}
          </button>
        ))}
      </div>
    </div>
  );
};

export default LanguageSelect;
