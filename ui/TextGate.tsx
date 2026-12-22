import React, { useEffect } from 'react';
import { loadTexts, useText } from './textStore';

/** 오류 화면의 코드 접두어 (글자가 아니라 오류 식별자). 서버 문구를 받지 못한 상태라 이 화면만은 글자를 서버에서 받을 수 없다. */
const ERR_PREFIX = 'ERR';
const ERR_SOURCE = 'UI_TEXT';

/** [1] 문구를 기다리는 동안의 화면: 글자 없이 회전 고리만 */
const BootScreen: React.FC = () => (
  <div className="h-full w-full flex items-center justify-center bg-black">
    <svg viewBox="0 0 48 48" width="44" height="44" className="animate-spin" style={{ animationDuration: '1.4s' }} fill="none" aria-hidden>
      <circle cx="24" cy="24" r="19" stroke="#00f3ff" strokeOpacity="0.15" strokeWidth="3" />
      <path d="M24 5 A19 19 0 0 1 43 24" stroke="#00f3ff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  </div>
);

/**
 * [2] 문구를 받지 못했을 때의 화면: 아이콘과 스타일을 입힌 오류 코드만 보여준다 (글자 문구 없음).
 *
 * 코드는 HTTP 상태(예: ERR-503), 네트워크 실패는 ERR-NET. 다시 시도 버튼은 기호(↻)로만 표시한다.
 */
const ServerErrorScreen: React.FC<{ code: string; onRetry: () => void }> = ({ code, onRetry }) => (
  <div className="h-full w-full flex flex-col items-center justify-center gap-6 bg-black px-6 select-none">
    <div className="credit-scan relative border border-red-600/50 bg-red-950/10 px-10 py-8 flex flex-col items-center gap-5 shadow-[0_0_40px_rgba(255,0,60,0.18)]">
      <svg viewBox="0 0 64 64" width="64" height="64" fill="none" className="credit-glitch" aria-hidden>
        <path d="M32 6 L60 56 H4 Z" stroke="#ff003c" strokeWidth="3" strokeLinejoin="round" />
        <path d="M33 22 L27 36 H37 L31 50" stroke="#ff003c" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="flex flex-col items-center gap-2">
        <p className="credit-glitch orbitron font-black text-4xl tracking-[0.2em] text-red-500">{ERR_PREFIX}-{code}</p>
        <p className="orbitron text-[10px] tracking-[0.5em] text-red-400/60">{ERR_SOURCE}</p>
      </div>
      <button type="button" onClick={onRetry} className="orbitron text-2xl leading-none text-red-400 hover:text-white hover:rotate-180 transition-all duration-500 px-3 py-1 border border-red-600/40 hover:border-red-400">↻</button>
    </div>
  </div>
);

/**
 * [3] 화면 글자 준비 관문
 *
 * 문구가 준비되기 전에는 앱 화면을 그리지 않는다 (글자 없는 빈 화면이나 키 이름이 보이지 않도록).
 */
export const TextGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { status, errorCode } = useText();
  useEffect(() => { void loadTexts(); }, []);
  if (status === 'ready') return <>{children}</>;
  if (status === 'error') return <ServerErrorScreen code={errorCode} onRetry={() => void loadTexts()} />;
  return <BootScreen />;
};
