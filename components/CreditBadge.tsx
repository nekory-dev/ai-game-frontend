import React from 'react';
import { CreditView, fmtCreditsShort } from '../api/paymentApi';
import { playSound } from '../audio';
import { t } from '../ui/textStore';

interface Props {
  credits: CreditView | null;
  onOpen: () => void;
}

/**
 * [1] 게임 화면 상단 바의 크레딧 잔액 표시 (누르면 상점)
 *
 * 버튼처럼 보이지 않게 테두리와 배경 없이 계기판 판독값 형태로 그린다: 왼쪽 가는 발광선, 작은 라벨, 발광하는 숫자.
 * 받을 수 있는 무료 크레딧이 있으면 라벨 옆에 초록 점이 깜빡이고, 잔액이 0 이하이면 빨갛게 깜빡인다.
 * 크레딧을 쓰지 않는 설정이면 보이지 않는다.
 */
const CreditBadge: React.FC<Props> = ({ credits, onOpen }) => {
  if (!credits || !credits.enabled) return null;
  const low = credits.balance <= 0;
  const tone = low ? 'text-red-400' : 'text-[#fcee0a]';
  const glow = low ? '[text-shadow:0_0_8px_rgba(248,113,113,0.6)]' : '[text-shadow:0_0_8px_rgba(252,238,10,0.55)] group-hover:[text-shadow:0_0_12px_rgba(252,238,10,0.9)]';
  const exact = credits.balance.toLocaleString('en-US');
  const shown = fmtCreditsShort(credits.balance, t('shop.unit_man'), t('shop.unit_eok'), t('shop.unit_scale'));   // 큰 숫자는 줄여서 상단 바가 밀리지 않게 한다
  return (
    <button
      type="button"
      onClick={() => { playSound('click'); onOpen(); }}
      aria-label={t('shop.k036', { US: exact })}
      title={exact}
      className="group relative flex flex-col items-end leading-none pl-3 pr-1 py-1 select-none outline-none min-w-0 max-w-[7.5rem] md:max-w-none shrink focus-visible:ring-1 focus-visible:ring-[#fcee0a]/60">
      <span className={`absolute left-0 top-0.5 bottom-0.5 w-px bg-gradient-to-b from-transparent to-transparent ${low ? 'via-red-500/70' : 'via-[#fcee0a]/60'}`} aria-hidden />
      <span className={`orbitron flex items-center gap-1 text-[7px] md:text-[8px] tracking-[0.35em] ${low ? 'text-red-400/70' : 'text-[#fcee0a]/50'}`}>
        {credits.free.credits > 0 && <span className="w-1 h-1 rounded-full bg-[#00ff9d] shadow-[0_0_6px_#00ff9d] animate-pulse" aria-hidden />}{t('shop.credits')}
      </span>
      <span className={`orbitron mt-1 max-w-full truncate text-[13px] md:text-sm font-black tabular-nums tracking-wider transition-[text-shadow] ${tone} ${glow} ${low ? 'animate-pulse' : ''}`}>
        <span className="mr-1 text-[9px] font-bold opacity-60">€$</span>{shown}
      </span>
    </button>
  );
};

export default CreditBadge;
