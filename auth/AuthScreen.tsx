import React, { useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';
import { profileApi, Terms } from '../api/profileApi';
import { useText } from '../ui/textStore';
import LanguageSelect from '../components/LanguageSelect';

/** 인증 성공 시 호출되는 콜백 */
interface Props {
  onAuthenticated: (user: { id: number; email: string; role: string; nickname?: string; tag?: string; needsInvite: boolean }) => void;
}

/** [1] 로그인/회원가입 화면 */
const AuthScreen: React.FC<Props> = ({ onAuthenticated }) => {
  const { t } = useText();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // 폼 아래 녹색 안내 문구 (메일 발송, 인증 완료 등)
  const [notice, setNotice] = useState('');
  // 직전 로그인이 이메일 미인증 때문에만 실패한 경우: 인증 메일 재발송 버튼 노출
  const [needsVerification, setNeedsVerification] = useState(false);
  // 가입 약관: 본문과 버전은 서버가 주고, 동의해야 가입 버튼이 눌린다
  const [terms, setTerms] = useState<Terms | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  // 가입 화면이 열리면 서버에서 약관을 받는다
  useEffect(() => {
    if (mode !== 'register' || terms) return;
    profileApi.terms().then(setTerms).catch(() => setError(t('auth.error.termsLoad')));
  }, [mode, terms]);

  /** [2] 메일 인증 결과 안내 (verified 쿼리 확인 후 URL 에서 제거) */
  // 인증 메일 링크는 ?verified=1 로 되돌아온다 (무효/만료/사용됨이면 0)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verified = params.get('verified');
    if (verified === null) return;
    if (verified === '1') setNotice(t('auth.notice.verified'));
    else setError(t('auth.error.linkInvalid'));
    params.delete('verified');
    const query = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash);
  }, []);

  /**
   * [3] 로그인/회원가입 제출
   *
   * 가입 시 인증 필요하면 세션 없이 로그인 모드로 전환. 미인증 오류 코드면 재발송 버튼 노출.
   */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setNeedsVerification(false);
    setBusy(true);
    try {
      const res = await api('POST', `/api/auth/${mode}`, mode === 'register' ? { email, password, termsVersion: agreed ? terms?.version : undefined } : { email, password });
      if (mode === 'register' && res.verificationRequired) {
        // 세션 없음: 메일 링크로 인증을 마쳐야 로그인 가능
        setMode('login');
        setPassword('');
        setNotice(t('auth.notice.verificationSent', { email: res.user.email }));
        return;
      }
      onAuthenticated({ ...res.user, needsInvite: !!res.needsInvite });
    } catch (err: any) {
      setError(err.message || t('common.requestFailed'));
      setNeedsVerification(err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED');
    } finally {
      setBusy(false);
    }
  };

  /** [4] 인증 메일 재발송 */
  const resend = async () => {
    setBusy(true);
    try {
      await api('POST', '/api/auth/resend-verification', { email });
      setError('');
      setNeedsVerification(false);
      setNotice(t('auth.notice.resent'));
    } catch (err: any) {
      setError(err.message || t('common.requestFailed'));
    } finally {
      setBusy(false);
    }
  };

  // 로그인은 빨강(게임 경고색), 가입은 시안(신규 링크색)으로 구분해 두 화면 혼동 방지
  const theme = mode === 'login'
    ? {
        title: 'text-[#ff003c]', tag: 'text-[#ff003c] border-[#ff003c]/60 bg-[#ff003c]/10', line: 'bg-[#ff003c]/70', text: 'text-[#ff003c]',
        input: 'border-[#ff003c]/40 focus:border-[#ff003c]',
        button: 'border-[#ff003c]/50 hover:border-[#ff003c] hover:shadow-[0_0_20px_rgba(255,0,60,0.3)] text-[#ff003c]',
        glow: 'shadow-[0_0_40px_rgba(255,0,60,0.12)] border-[#ff003c]/30',
      }
    : {
        title: 'text-[#00f3ff]', tag: 'text-[#00f3ff] border-[#00f3ff]/60 bg-[#00f3ff]/10', line: 'bg-[#00f3ff]/70', text: 'text-[#00f3ff]',
        input: 'border-[#00f3ff]/40 focus:border-[#00f3ff]',
        button: 'border-[#00f3ff]/50 hover:border-[#00f3ff] hover:shadow-[0_0_20px_rgba(0,243,255,0.3)] text-[#00f3ff]',
        glow: 'shadow-[0_0_40px_rgba(0,243,255,0.12)] border-[#00f3ff]/30',
      };
  const input = `w-full bg-black border ${theme.input} outline-none px-4 py-3 text-sm text-gray-200 font-mono tracking-wider placeholder-gray-600 transition-colors`;

  return (
    <div className="h-full w-full flex items-center justify-center bg-black px-6">
      <form onSubmit={submit} className={`w-full max-w-sm flex flex-col gap-4 border p-6 transition-all ${theme.glow}`}>
        <div className={`h-px w-full ${theme.line}`} />
        <span className={`self-center orbitron text-[10px] font-black tracking-[0.3em] border px-3 py-1 uppercase ${theme.tag}`}>
          {t(mode === 'login' ? 'auth.tag.login' : 'auth.tag.register')}
        </span>
        <h1 className={`orbitron font-black text-2xl tracking-[0.3em] text-center mb-2 ${theme.title}`}>{t('auth.brand.title')}</h1>
        <p className="orbitron text-[10px] tracking-[0.3em] text-gray-500 text-center uppercase mb-4">
          {t(mode === 'login' ? 'auth.subtitle.login' : 'auth.subtitle.register')}
        </p>
        <input className={input} type="email" autoComplete="email" placeholder={t('auth.placeholder.email')} value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className={input} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={t('auth.placeholder.password')} minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
        {mode === 'register' && terms?.required && (
          <label className="flex items-start gap-2 text-[11px] font-mono text-gray-300 leading-relaxed cursor-pointer">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 accent-[#00f3ff]" />
            <span>
              <button type="button" onClick={() => setShowTerms(true)} className="text-[#00f3ff] underline underline-offset-2">{t('auth.terms.link')}</button>{t('auth.terms.agreeSuffix')}
            </span>
          </label>
        )}
        {notice && <p className="text-[11px] text-green-400 font-mono text-center">{notice}</p>}
        {error && <p className="text-[11px] text-red-400 font-mono text-center">{error}</p>}
        {needsVerification && (
          <button type="button" onClick={resend} disabled={busy} className={`orbitron text-[10px] tracking-[0.3em] hover:text-white uppercase disabled:opacity-50 ${theme.text}`}>
            {t('auth.resend.button')}
          </button>
        )}
        <button type="submit" disabled={busy || (mode === 'register' && !!terms?.required && !agreed)} className={`py-4 bg-black border transition-all orbitron font-black text-lg tracking-[0.2em] uppercase disabled:opacity-50 ${theme.button}`}>
          {busy ? '...' : t(mode === 'login' ? 'auth.submit.login' : 'auth.submit.register')}
        </button>
        <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setNotice(''); setNeedsVerification(false); }} className={`orbitron text-[10px] tracking-[0.3em] text-gray-400 hover:text-white uppercase`}>
          {t(mode === 'login' ? 'auth.switch.toRegister.prompt' : 'auth.switch.toLogin.prompt')}<span className={mode === 'login' ? 'text-[#00f3ff]' : 'text-[#ff003c]'}>{t(mode === 'login' ? 'auth.switch.toRegister.action' : 'auth.switch.toLogin.action')}</span>
        </button>
        <LanguageSelect persist={false} className="mt-2" />
      </form>
      {showTerms && terms && (
        <div className="fixed inset-0 z-[300] bg-black/90 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={terms.title} onClick={() => setShowTerms(false)}>
          <div className="w-full max-w-lg max-h-[85vh] flex flex-col border border-[#00f3ff]/40 bg-black" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#00f3ff]/30">
              <h2 className="orbitron text-xs font-black tracking-[0.2em] text-[#00f3ff]">{terms.title}</h2>
              <button type="button" onClick={() => setShowTerms(false)} className="orbitron text-[10px] text-gray-400 hover:text-white tracking-widest">{t('common.close')}</button>
            </div>
            <div className="overflow-y-auto custom-scrollbar p-4 text-[12px] font-mono text-gray-300 leading-relaxed whitespace-pre-wrap">{terms.body}</div>
            <div className="px-4 py-3 border-t border-[#00f3ff]/30 flex justify-end">
              <button type="button" onClick={() => { setAgreed(true); setShowTerms(false); }} className="orbitron text-[11px] font-black tracking-[0.2em] px-4 py-2 border border-[#00f3ff]/60 text-[#00f3ff] hover:bg-[#00f3ff]/10">{t('auth.terms.accept')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuthScreen;
