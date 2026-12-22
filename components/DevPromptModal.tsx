import React, { useEffect, useState } from 'react';
import { gameApi, PromptPass } from '../api/gameApi';
import { ApiError } from '../api/client';
import { t } from '../ui/textStore';

interface DevPromptModalProps {
  gameId: string;
  seq: number;
  pass: 1 | 2;
  onClose: () => void;
}

/** [1] 개발자 모드 팝업: 해당 턴에 모델로 보낸 텍스트를 구성 요소별로 보여주고 입력 토큰을 직접 센 값과 청구 계산 값으로 비교 */
const DevPromptModal: React.FC<DevPromptModalProps> = ({ gameId, seq, pass, onClose }) => {
  const [data, setData] = useState<PromptPass | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'none' | 'error'>('loading');
  const [copied, setCopied] = useState<string | null>(null);

  /** [2] 서버에서 해당 패스 기록 조회 (404 는 기록 없음) */
  useEffect(() => {
    let cancelled = false;
    gameApi.prompts(gameId, seq)
      .then(res => {
        if (cancelled) return;
        const found = res.passes.find(p => p.pass === pass) ?? null;
        setData(found);
        setState(found ? 'ready' : 'none');
      })
      .catch(e => { if (!cancelled) setState(e instanceof ApiError && e.status === 404 ? 'none' : 'error'); });
    return () => { cancelled = true; };
  }, [gameId, seq, pass]);

  /** [3] ESC 로 닫기 */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  /** [4] 텍스트 복사 후 잠깐 표시 */
  const copy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  };

  const verdictColor = data?.verdict === 'OK' ? 'text-green-400' : data?.verdict === 'WARN' ? 'text-red-400' : 'text-gray-400';
  const fullText = data ? data.items.map(i => i.text).join('') : '';

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded border border-purple-900/60 bg-[#0a0612] font-mono shadow-[0_0_30px_rgba(168,85,247,0.25)]">
        <header className="flex items-center justify-between border-b border-purple-900/50 px-4 py-2.5">
          <h2 className="orbitron text-xs font-bold tracking-widest text-purple-300">{t(pass === 1 ? 'dev.prompt.title_p1' : 'dev.prompt.title_p2')}</h2>
          <div className="flex items-center gap-2">
            {data && (
              <button onClick={() => copy('all', fullText)} className="orbitron rounded border border-purple-900/50 px-2 py-0.5 text-[10px] text-purple-300 hover:text-white">
                {copied === 'all' ? t('dev.prompt.copied') : t('dev.prompt.copy')}
              </button>
            )}
            <button onClick={onClose} className="orbitron rounded border border-purple-900/50 px-2 py-0.5 text-[10px] text-purple-300 hover:text-white">{t('dev.prompt.close')}</button>
          </div>
        </header>

        <div className="overflow-y-auto p-4 text-[11px] text-purple-200/90">
          {state === 'loading' && <div className="text-purple-400">{t('dev.prompt.loading')}</div>}
          {state === 'none' && <div className="text-gray-400">{t('dev.prompt.none')}</div>}
          {state === 'error' && <div className="text-red-400">{t('dev.prompt.error')}</div>}

          {state === 'ready' && data && (
            <>
              <div className="mb-3 grid grid-cols-2 gap-2 rounded border border-purple-900/40 bg-black/40 p-3 sm:grid-cols-4">
                <div>
                  <div className="text-[9px] text-purple-500">{t('dev.prompt.counted')}</div>
                  <div className="text-sm font-bold">{data.countedTokens ?? '-'} {t('dev.prompt.tokens')}</div>
                </div>
                <div>
                  <div className="text-[9px] text-purple-500">{t('dev.prompt.billed')}</div>
                  <div className="text-sm font-bold">{data.billedTokens ?? '-'} {t('dev.prompt.tokens')}</div>
                </div>
                <div>
                  <div className="text-[9px] text-purple-500">{t('dev.prompt.diff')}</div>
                  <div className="text-sm font-bold">{data.diffPercent === null ? '-' : `${data.diffPercent}%`}</div>
                </div>
                <div>
                  <div className="text-[9px] text-purple-500">{data.model}</div>
                  <div className={`text-sm font-bold ${verdictColor}`}>{t(`dev.prompt.verdict_${data.verdict.toLowerCase()}`)}</div>
                </div>
              </div>
              {data.cacheUsed && <div className="mb-1 text-[10px] text-green-300/90">{t('dev.prompt.cache_note')} ({t('dev.prompt.cached_tokens')}: {data.billedCachedTokens.toLocaleString()} {t('dev.prompt.tokens')})</div>}
              <div className="mb-3 text-[10px] text-purple-400/70">{t('dev.prompt.part_note')}</div>

              {data.items.map((item, i) => {
                // 캐시에서 읽힌 구성 요소(시스템 지침)는 초록색으로 구분
                const cached = data.cacheUsed && item.group === 'SYSTEM';
                return (
                <section key={i} className={`mb-3 rounded border ${cached ? 'border-green-700/70' : 'border-purple-900/40'}`}>
                  <div className={`flex items-center justify-between border-b px-3 py-1.5 ${cached ? 'border-green-700/60 bg-green-950/40' : 'border-purple-900/40 bg-purple-950/30'}`}>
                    <span className={`orbitron text-[10px] font-bold tracking-wider ${cached ? 'text-green-300' : 'text-purple-300'}`}>
                      {t(`dev.prompt.group.${item.group}`)}
                      {cached && <span className="ml-2 rounded bg-green-900/60 px-1.5 py-0.5 text-[9px] text-green-200">{t('dev.prompt.cached_badge')}</span>}
                      {item.entries > 1 && <span className="ml-2 text-purple-500">{t('dev.prompt.entries', { n: item.entries })}</span>}
                    </span>
                    <span className="flex items-center gap-3 text-[10px] text-purple-400">
                      <span>{item.chars.toLocaleString()}{t('dev.prompt.chars')}</span>
                      <span>{item.tokens === null ? '-' : item.tokens.toLocaleString()} {t('dev.prompt.tokens')}</span>
                      <button onClick={() => copy(String(i), item.text)} className="orbitron text-purple-300 hover:text-white">
                        {copied === String(i) ? t('dev.prompt.copied') : t('dev.prompt.copy')}
                      </button>
                    </span>
                  </div>
                  <pre className={`max-h-64 overflow-auto whitespace-pre-wrap break-words p-3 text-[10px] leading-relaxed ${cached ? 'text-green-100/80' : 'text-purple-100/80'}`}>{item.text}</pre>
                </section>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default DevPromptModal;
