import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, CREDITS_CHANGED_EVENT } from '../api/client';
import { Terms, profileApi } from '../api/profileApi';
import { KeyStatus, userKeyApi } from '../api/userKeyApi';
import { playSound } from '../audio';
import { t } from '../ui/textStore';

interface Props {
  /** 크레딧이 소진되었거나 키에 문제가 있어 열렸을 때 위에 보여줄 안내 (서버 문구) */
  notice?: string;
  /** 무료 크레딧을 받으러 상점을 연다 (이 창은 닫힌다) */
  onOpenShop?: () => void;
  onClose: () => void;
}

/**
 * [1] 사용자 API 키 등록 창: 크레딧이 소진되면 게임 진행 대신 이 창이 열린다
 *
 * 키는 입력창에만 있고 제출하면 바로 비운다. 로컬 스토리지, 세션 스토리지, 쿠키, 화면 상태 어디에도 남기지 않는다.
 * 검증과 암호화 저장, 약관 동의 기록은 모두 서버가 하고 여기서는 입력과 결과 표시만 한다.
 */
const OwnKeyModal: React.FC<Props> = ({ notice, onOpenShop, onClose }) => {
  const [status, setStatus] = useState<KeyStatus | null>(null);
  const [terms, setTerms] = useState<Terms | null>(null);
  const [showTerms, setShowTerms] = useState(false);
  const [agree, setAgree] = useState(false);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);

  const reload = useCallback(() => {
    userKeyApi.status().then(setStatus).catch(() => {});
  }, []);

  useEffect(() => {
    reload();
    profileApi.terms().then(setTerms).catch(() => {});
    return () => setKey('');   // 닫힐 때 입력한 키를 비운다
  }, [reload]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  /** [2] 키 등록: 서버가 검증하고 암호화해 저장 (성공하든 실패하든 입력창은 비운다) */
  const submit = async () => {
    if (!terms) return;
    const value = key.trim();
    setKey('');
    setBusy(true);
    setMessage(null);
    try {
      setStatus(await userKeyApi.register(value, terms.version));
      playSound('click');
      setAgree(false);
      setMessage({ tone: 'ok', text: t('apikey.saved') });
      window.dispatchEvent(new Event(CREDITS_CHANGED_EVENT));
    } catch (e) {
      setMessage({ tone: 'bad', text: e instanceof ApiError || e instanceof Error ? e.message : t('apikey.failed') });
    } finally {
      setBusy(false);
    }
  };

  /** [3] 키 삭제 */
  const remove = async () => {
    setBusy(true);
    setMessage(null);
    try {
      setStatus(await userKeyApi.remove());
      setMessage({ tone: 'ok', text: t('apikey.deleted') });
    } catch (e) {
      setMessage({ tone: 'bad', text: e instanceof ApiError || e instanceof Error ? e.message : t('apikey.failed') });
    } finally {
      setBusy(false);
    }
  };

  const panel = 'border border-[#00f3ff]/30 bg-black/70 p-4';
  const label = 'orbitron text-[10px] tracking-[0.3em] text-gray-400 uppercase mb-2';
  const btn = 'orbitron text-xs font-black tracking-[0.2em] px-4 py-2 border transition-all disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="fixed inset-0 z-[410] bg-black/95 backdrop-blur-sm overflow-y-auto" role="dialog" aria-modal="true" aria-label={t('apikey.title')}>
      <div className="mx-auto w-full max-w-xl px-4 py-8 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="orbitron font-black text-xl tracking-[0.25em] text-[#00f3ff]">{t('apikey.title')}</h2>
          <button onClick={onClose} className="orbitron text-[10px] font-bold border border-gray-600 px-3 py-1 text-gray-300 hover:text-white tracking-widest">{t('apikey.close')}</button>
        </div>

        {notice && <p className="text-[12px] font-mono text-red-400 border border-red-500/40 bg-red-950/20 px-3 py-2">{notice}</p>}
        {message && (
          <p role="status" className={`text-[12px] font-mono px-3 py-2 border ${message.tone === 'ok' ? 'text-green-400 border-green-500/40 bg-green-950/20' : 'text-red-400 border-red-500/40 bg-red-950/20'}`}>{message.text}</p>
        )}

        {status && !status.enabled ? (
          <p className="text-sm font-mono text-gray-400">{t('apikey.disabled')}</p>
        ) : (
          <>
            <section className={panel}>
              <p className={label}>{t('apikey.registered_label')}</p>
              {status?.registered ? (
                <>
                  <p className="text-sm font-mono text-[#00ff9d]">{t('apikey.registered', { last4: status.last4 ?? '' })}</p>
                  <button onClick={remove} disabled={busy} className={`${btn} mt-3 text-red-400 border-red-500/50 hover:bg-red-500/10`}>{t('apikey.delete')}</button>
                </>
              ) : (
                <p className="text-sm font-mono text-gray-500">{t('apikey.not_registered')}</p>
              )}
            </section>

            <section className={panel}>
              <p className={label}>{status?.registered ? t('apikey.replace_label') : t('apikey.input_label')}</p>
              <input
                type="password"
                name="gemini-api-key"
                autoComplete="off"
                spellCheck={false}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder={t('apikey.input_placeholder')}
                className="w-full bg-black border border-gray-600 px-3 py-2 text-sm font-mono text-gray-100 focus:outline-none focus:border-[#00f3ff]"
              />
              <p className="mt-2 text-[11px] font-mono text-gray-400">{t('apikey.storage_notice')}</p>
              <p className="mt-1 text-[11px] font-mono text-gray-500">{t('apikey.cost_notice')}</p>
              <p className="mt-1 text-[11px] font-mono text-gray-500">{t('apikey.get_key_hint')}</p>

              <label className="mt-3 flex items-start gap-2 text-[12px] font-mono text-gray-300 cursor-pointer">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" />
                <span>{t('apikey.terms_agree')}</span>
              </label>
              <button type="button" onClick={() => setShowTerms((v) => !v)} className="mt-1 text-[11px] font-mono text-[#00f3ff] underline">
                {showTerms ? t('apikey.terms_hide') : t('apikey.terms_show')}
              </button>
              {showTerms && terms && (
                <pre className="mt-2 max-h-60 overflow-y-auto whitespace-pre-wrap border border-gray-700 bg-black p-3 text-[11px] font-mono text-gray-300">{terms.title + '\n\n' + terms.body}</pre>
              )}

              <button onClick={submit} disabled={busy || !agree || !terms || key.trim().length === 0} className={`${btn} mt-3 text-[#00ff9d] border-[#00ff9d]/60 hover:bg-[#00ff9d]/10`}>
                {busy ? t('apikey.submitting') : t('apikey.submit')}
              </button>
            </section>

            {onOpenShop && (
              <section className={panel}>
                <p className={label}>{t('apikey.free_label')}</p>
                <p className="text-[12px] font-mono text-gray-400">{t('apikey.free_hint')}</p>
                <button onClick={onOpenShop} className={`${btn} mt-3 text-[#fcee0a] border-[#fcee0a]/50 hover:bg-[#fcee0a]/10`}>{t('apikey.open_shop')}</button>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default OwnKeyModal;
