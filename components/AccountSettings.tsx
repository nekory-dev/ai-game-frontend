import React, { useEffect, useState } from 'react';
import { ApiError, PROGRESS_CHANGED_EVENT } from '../api/client';
import { Progress, gameApi } from '../api/gameApi';
import { BIRTH_EASTER_EGG, profileApi } from '../api/profileApi';
import { KeyStatus, userKeyApi } from '../api/userKeyApi';
import { useAuth } from '../auth/AuthContext';
import { playSound } from '../audio';
import { t } from '../ui/textStore';
import LanguageSelect from './LanguageSelect';

/** [0] 서버가 "[화자] 대사" 형태로 보낸 이스터에그 문구를 이름표와 대사로 나눈다 (화자 이름은 서버가 정한다) */
const splitSpeaker = (text: string): { speaker: string; line: string } => {
  const m = /^\[([^\]]{1,24})\]\s*([\s\S]*)$/.exec(text);
  return m ? { speaker: m[1], line: m[2] } : { speaker: 'SYS', line: text };
};

/**
 * [1] 계정 설정: 닉네임과 생년월일 입력
 *
 * 닉네임은 게임과 AI 에 전달되지 않는 표시용 이름이고 식별 번호는 서버가 정한다. 모든 검증과 저장은 서버가 하고 여기서는 입력과 결과 표시만 한다.
 * 서버가 이스터에그 연도로 거절하면 서버가 준 대사를 지지직 효과와 함께 띄운다.
 * 선택할 수 있는 타이틀 테마(기본 포함, 서버가 해금한 것만 전달)를 고를 수 있고, 로그아웃도 여기서 한다.
 * 서버가 사용자 API 키 기능을 켜 두었으면 키 등록 상태와 관리 버튼을 보여준다 (키 값은 화면에 오지 않는다).
 */
const AccountSettings: React.FC<{ onClose: () => void; onOpenKey?: () => void; progress?: Progress }> = ({ onClose, onOpenKey, progress }) => {
  const auth = useAuth();
  const [nickname, setNickname] = useState(auth?.nickname ?? '');
  const [tag, setTag] = useState(auth?.tag ?? '');
  const [birthDate, setBirthDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [egg, setEgg] = useState<{ speaker: string; line: string } | null>(null);
  const [keyStatus, setKeyStatus] = useState<KeyStatus | null>(null);
  const [theme, setTheme] = useState<string>(progress?.titleTheme ?? 'DEFAULT');
  const themes = progress?.themes ?? [];
  const [splash, setSplash] = useState<string>(progress?.splashVariant ?? 'poster');
  const splashVariants = progress?.splashVariants ?? [];

  useEffect(() => { if (progress?.titleTheme) setTheme(progress.titleTheme); }, [progress?.titleTheme]);
  useEffect(() => { if (progress?.splashVariant) setSplash(progress.splashVariant); }, [progress?.splashVariant]);

  /** [1-1] 테마 이름: 기본은 공개 문구, 나머지는 해금한 계정에게만 내려오는 문구 */
  const themeName = (id: string) => id === 'NOA' ? (progress?.texts?.['title.noa.name'] ?? id) : id === 'ROWAN' ? (progress?.texts?.['title.rowan.name'] ?? id) : t('account.theme_default');

  /** [1-2] 타이틀 테마 선택: 서버가 해금 여부를 검증하고 결과를 화면에 반영 */
  /** [1-1-1] 시작 화면 이름: 고를 수 있는 종류의 이름만 서버가 내려준다 */
  const splashName = (id: string) => progress?.texts?.[`splash.variant.${id}`] ?? id;

  /** [1-2-1] 시작 화면 종류 선택: 서버가 선택 가능 여부를 검증하고 결과를 화면에 반영 (다음에 앱을 열 때부터 적용) */
  const chooseSplash = async (id: string) => {
    if (id === splash) return;
    setBusy(true);
    setMessage(null);
    try {
      const p = await gameApi.setSplashVariant(id);
      setSplash(p.splashVariant ?? id);
      playSound('click');
      window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
    } catch (err) {
      setMessage({ tone: 'bad', text: err instanceof Error ? err.message : t('account.k004') });
    } finally {
      setBusy(false);
    }
  };

  const chooseTheme = async (id: string) => {
    if (id === theme) return;
    setBusy(true);
    setMessage(null);
    try {
      const p = await gameApi.setTitleTheme(id);
      setTheme(p.titleTheme ?? id);
      playSound('click');
      window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
    } catch (err) {
      setMessage({ tone: 'bad', text: err instanceof Error ? err.message : t('account.k004') });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    userKeyApi.status().then(setKeyStatus).catch(() => {});
    profileApi.get()
      .then((p) => { setNickname(p.nickname); setTag(p.tag); setBirthDate(p.birthDate ?? ''); })
      .catch(() => setMessage({ tone: 'bad', text: t('account.k002') }))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') (egg ? setEgg(null) : onClose()); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, egg]);

  /** [2] 저장: 서버 응답으로 표시 이름을 갱신, 이스터에그 연도면 대사 팝업 */
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const p = await profileApi.save(nickname, birthDate || null);
      setNickname(p.nickname);
      setTag(p.tag);
      auth?.setDisplay(p.nickname, p.tag);
      playSound('click');
      setMessage({ tone: 'ok', text: t('account.k003') });
    } catch (err) {
      if (err instanceof ApiError && err.code === BIRTH_EASTER_EGG) {
        playSound('error');
        setEgg(splitSpeaker(err.message));
      } else {
        setMessage({ tone: 'bad', text: err instanceof Error ? err.message : t('account.k004') });
      }
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full bg-black border border-cyan-900 focus:border-cyan-400 outline-none px-3 py-2.5 text-sm text-gray-100 font-mono tracking-wide transition-colors';
  const label = 'orbitron text-[9px] tracking-[0.3em] text-gray-400 uppercase mb-1.5 block';

  return (
    <div className="fixed inset-0 z-[350] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={t('account.k001')} onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm border border-cyan-900 bg-gray-950 p-5 flex flex-col gap-4 shadow-[0_0_40px_rgba(0,243,255,0.12)]">
        <div className="flex items-center justify-between">
          <h2 className="orbitron font-black text-sm tracking-[0.25em] text-cyan-300">{t('account.account')}</h2>
          <button type="button" onClick={onClose} className="orbitron text-[10px] text-gray-400 hover:text-white tracking-widest">{t('account.k005')}</button>
        </div>

        <div>
          <label className={label} htmlFor="nick">{t('account.k006')}</label>
          <div className="flex items-center gap-2">
            <input id="nick" className={input} value={nickname} maxLength={16} disabled={loading} onChange={(e) => setNickname(e.target.value)} autoComplete="off" required />
            <span className="orbitron shrink-0 text-sm font-bold text-cyan-400/80">#{tag}</span>
          </div>
          <p className="mt-1.5 text-[10px] font-mono text-gray-500">{t('account.k007')}</p>
        </div>

        <div>
          <label className={label} htmlFor="birth">{t('account.k008')}</label>
          <input id="birth" type="date" className={`${input} [color-scheme:dark]`} value={birthDate} min="1000-01-01" disabled={loading} onChange={(e) => setBirthDate(e.target.value)} />
          <p className="mt-1.5 text-[10px] font-mono text-gray-500">{t('account.k009')}</p>
        </div>

        <LanguageSelect persist />

        {themes.length > 1 && (
          <div>
            <span className={label}>{t('account.theme')}</span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('account.theme')}>
              {themes.map((id) => (
                <button key={id} type="button" role="radio" aria-checked={theme === id} disabled={busy} onClick={() => chooseTheme(id)}
                  className={`orbitron text-[10px] font-black tracking-[0.2em] px-3 py-1.5 border ${theme === id ? 'border-cyan-300 text-cyan-200 bg-cyan-500/15' : 'border-gray-700 text-gray-400 hover:border-cyan-500/50 hover:text-cyan-300'} disabled:opacity-40`}>{themeName(id)}</button>
              ))}
            </div>
          </div>
        )}

        {splashVariants.length > 1 && (
          <div>
            <span className={label}>{t('account.splash')}</span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('account.splash')}>
              {splashVariants.map((id) => (
                <button key={id} type="button" role="radio" aria-checked={splash === id} disabled={busy} onClick={() => chooseSplash(id)}
                  className={`orbitron text-[10px] font-black tracking-[0.2em] px-3 py-1.5 border ${splash === id ? 'border-cyan-300 text-cyan-200 bg-cyan-500/15' : 'border-gray-700 text-gray-400 hover:border-cyan-500/50 hover:text-cyan-300'} disabled:opacity-40`}>{splashName(id)}</button>
              ))}
            </div>
          </div>
        )}

        {keyStatus?.enabled && onOpenKey && (
          <div>
            <span className={label}>{t('apikey.title')}</span>
            <p className="text-[11px] font-mono text-gray-400">{keyStatus.registered ? t('apikey.registered', { last4: keyStatus.last4 ?? '' }) : t('apikey.not_registered')}</p>
            <button type="button" onClick={onOpenKey} className="mt-2 orbitron text-[10px] font-black tracking-[0.2em] px-3 py-1.5 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-500/10">{t('apikey.manage')}</button>
          </div>
        )}

        {message && <p role="status" className={`text-[11px] font-mono ${message.tone === 'ok' ? 'text-green-400' : 'text-red-400'}`}>{message.text}</p>}
        <button type="submit" disabled={busy || loading} className="orbitron font-black text-xs tracking-[0.25em] py-3 border border-cyan-500/60 text-cyan-300 hover:bg-cyan-500/10 disabled:opacity-40">{busy ? '...' : t('account.save')}</button>
        {auth && <button type="button" onClick={() => { playSound('click'); auth.logout(); }} className="orbitron text-[10px] font-black tracking-[0.25em] py-2.5 border border-gray-700 text-gray-400 hover:border-red-500/60 hover:text-red-400">{t('account.logout')}</button>}
      </form>

      {egg && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-6 bg-black/70" onClick={(e) => { e.stopPropagation(); setEgg(null); }}>
          <div className="w-full max-w-md border-2 border-red-600 bg-black p-6 shadow-[0_0_50px_rgba(255,0,60,0.35)] credit-scan" onClick={(e) => e.stopPropagation()}>
            <div className="orbitron text-[10px] tracking-widest font-black text-red-500 mb-4 flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />{egg.speaker}{t('account.sys_msg')}</div>
            <p className="credit-burst text-sm md:text-base font-mono leading-relaxed text-red-400">{egg.line}</p>
            <button type="button" autoFocus onClick={() => setEgg(null)} className="mt-6 w-full py-3 orbitron text-[11px] font-black tracking-[0.25em] bg-red-600 text-black hover:bg-white transition-colors">{t('account.dismiss')}</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AccountSettings;
