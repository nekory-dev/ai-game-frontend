import React, { useEffect, useState } from 'react';
import { playSound } from '../audio';
import { t } from '../ui/textStore';

interface ChoiceBarProps {
  /** 서버가 선택 대기 중일 때만 준다. 선택 값은 서버가 받아 판정한다 */
  onChoose: (value: 'ACCEPT' | 'DECLINE') => void;
  busy: boolean;
}

/**
 * [1] 선택 입력: 서버가 선택 대기 상태를 알리면 입력창 대신 표시
 *
 * 글자는 모두 서버가 선택 대기 중에만 내려준 문구(choice.*)다. 거절은 되돌릴 수 없으므로 확인 단계를 한 번 거친다.
 */
const ChoiceBar: React.FC<ChoiceBarProps> = ({ onChoose, busy }) => {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setConfirming(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [confirming]);

  const btn = 'flex-1 orbitron text-xs font-black tracking-[0.25em] py-4 border transition-colors disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-3" role="group" aria-label={t('choice.title')}>
      <div className="orbitron text-[10px] tracking-[0.3em] text-cyan-300 text-center">{t('choice.title')}</div>
      <div className="flex gap-3">
        <button type="button" disabled={busy} onClick={() => { playSound('click'); onChoose('ACCEPT'); }}
          className={`${btn} border-cyan-400 text-cyan-200 bg-cyan-500/10 hover:bg-cyan-500/25`}>{t('choice.accept')}</button>
        <button type="button" disabled={busy} onClick={() => { playSound('click'); setConfirming(true); }}
          className={`${btn} border-gray-600 text-gray-300 hover:border-red-500/70 hover:text-red-400`}>{t('choice.decline')}</button>
      </div>

      {confirming && (
        <div className="fixed inset-0 z-[360] bg-black/80 flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-label={t('choice.decline_confirm_title')} onClick={() => setConfirming(false)}>
          <div className="w-full max-w-sm border border-red-700/70 bg-gray-950 p-5 flex flex-col gap-4 shadow-[0_0_40px_rgba(255,0,60,0.18)]" onClick={(e) => e.stopPropagation()}>
            <h2 className="orbitron font-black text-sm tracking-[0.2em] text-red-400">{t('choice.decline_confirm_title')}</h2>
            <p className="text-[12px] font-mono text-gray-300 leading-relaxed">{t('choice.decline_confirm_body')}</p>
            <div className="flex gap-3">
              <button type="button" autoFocus onClick={() => setConfirming(false)} className="flex-1 orbitron text-[11px] font-black tracking-[0.2em] py-3 border border-cyan-500/60 text-cyan-300 hover:bg-cyan-500/10">{t('choice.decline_confirm_no')}</button>
              <button type="button" disabled={busy} onClick={() => { setConfirming(false); onChoose('DECLINE'); }} className="flex-1 orbitron text-[11px] font-black tracking-[0.2em] py-3 border border-red-600 text-red-400 hover:bg-red-600/15 disabled:opacity-40">{t('choice.decline_confirm_yes')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChoiceBar;
