import React, { useState, useEffect } from 'react';
import { playSound } from '../audio';
import { EasterEggMode } from '../utils/easterEggLogic';
import { t, numberedTexts } from '../ui/textStore';

/** [A] 서버가 내려준 문구 모음에서 접두어(mascot.noa.msg. 등)에 해당하는 줄만 번호순으로 추출 */
const linesOf = (pool: Record<string, string>, prefix: string): string[] =>
  Object.keys(pool)
    .filter(k => k.startsWith(prefix))
    .sort((a, b) => Number(a.slice(prefix.length)) - Number(b.slice(prefix.length)))
    .map(k => pool[k]);

interface NoaMascotProps {
  activeMode: EasterEggMode;
  playerName: string;
  /** 서버 진행 응답의 texts (해금된 모드의 문구만 포함) */
  texts?: Record<string, string>;
}

/** [1] 모드별(케스트럴/Rowan/Noa) 마스코트 말풍선 (12초마다 문구 교체, 최소화 가능) */
const NoaMascot: React.FC<NoaMascotProps> = ({ activeMode, playerName, texts }) => {
  const [message, setMessage] = useState("");
  const [messageKey, setMessageKey] = useState(0); // 문구 교체 시 페이드 애니메이션 재시작용 key
  const [isMinimized, setIsMinimized] = useState(false);
  const [tooltip, setTooltip] = useState<string | null>(null);

  /** [2] activeMode 에 맞는 문구 풀 선택 및 주기적 교체 타이머 등록 (해제 포함) */
  useEffect(() => {
    /** [3] 현재 모드 풀에서 무작위 문구 선택 */
    const updateMessage = () => {
      // 모드 문구가 아직 내려오지 않았으면 기본(케스트럴) 문구로 대체
      const mode = activeMode === 'ROWAN' ? 'rowan' : activeMode === 'NOA' ? 'noa' : 'kestrel';
      let msgs = mode === 'kestrel' ? numberedTexts('mascot.kestrel.msg.') : linesOf(texts ?? {}, `mascot.${mode}.msg.`);
      if (msgs.length === 0) msgs = numberedTexts('mascot.kestrel.msg.');
      if (msgs.length === 0) return;
      setMessage(msgs[Math.floor(Math.random() * msgs.length)]);
      setMessageKey(prev => prev + 1);
    };

    // 마운트/모드 변경 시 즉시 1회 표시
    updateMessage();

    // 12초 주기 교체
    const interval = setInterval(updateMessage, 12000);

    return () => clearInterval(interval);
  }, [activeMode, texts]);

  const processedMessage = message.replace(/\[PLAYER\]|Alex/g, playerName || t('mascot.playerDefault'));
  
  // 기본값은 케스트럴 테마, 모드별로 아래에서 덮어씀
  let themeColor = '#ff003c'; // 케스트럴 레드
  let senderName = 'KESTREL_SYS';
  let logo = (
    <svg width="20" height="20" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="drop-shadow-[0_0_5px_#ff003c]">
      <path d="M50 85 L50 40 M50 65 L30 50 M50 65 L70 50 M50 45 L35 35 M50 45 L65 35" stroke="#ff003c" strokeWidth="6" strokeLinecap="round"/>
      <circle cx="50" cy="30" r="8" fill="#ff003c" />
      <circle cx="30" cy="50" r="8" fill="#ff003c" />
      <circle cx="70" cy="50" r="8" fill="#ff003c" />
    </svg>
  );

  if (activeMode === 'ROWAN') {
    themeColor = '#fcee0a'; // 반토르 옐로
    senderName = 'VANTOR_OVERRIDE';
    logo = (
      <svg width="20" height="20" viewBox="0 0 100 100" className="drop-shadow-[0_0_5px_#fcee0a]">
        <rect width="100" height="100" fill="#fcee0a"/>
        <path d="M25 75 L25 50 L40 75 L60 75 L75 50 L75 75" fill="black" stroke="black" strokeWidth="5" strokeLinejoin="round"/>
        <path d="M35 35 L50 60 L65 35 Z" fill="black"/>
      </svg>
    );
  } else if (activeMode === 'NOA') {
    themeColor = '#00ff9d'; // Noa 그린
    senderName = 'NOA_OVERRIDE';
    logo = (
      <svg width="20" height="20" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="drop-shadow-[0_0_5px_#00ff9d]">
        <path d="M30 40 C30 10, 45 10, 45 40" stroke="#00ff9d" strokeWidth="6" strokeLinecap="round"/>
        <path d="M70 40 C70 10, 55 10, 55 40" stroke="#00ff9d" strokeWidth="6" fill="none" strokeLinecap="round"/>
        <circle cx="50" cy="60" r="22" stroke="#00ff9d" strokeWidth="6" fill="none" />
        <circle cx="43" cy="55" r="3" fill="#ff00ff" />
        <circle cx="57" cy="55" r="3" fill="#ff00ff" />
        <path d="M48 65 L52 69 M52 65 L48 69" stroke="#00ff9d" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <>
      <div className="absolute bottom-[calc(100%+15px)] right-0 z-50 pointer-events-none drop-shadow-xl animate-float">
        {isMinimized ? (
          <div className="relative flex flex-col items-end">
            {tooltip && (
              <div className="absolute bottom-full mb-2 right-0 bg-black/90 border text-[10px] px-3 py-2 rounded-lg whitespace-nowrap animate-fade-in-text z-50 pointer-events-none"
                   style={{ borderColor: themeColor, color: themeColor, boxShadow: `0 0 10px ${themeColor}50` }}>
                {tooltip}
                <div className="absolute -bottom-[5px] right-4 w-2 h-2 bg-black border-b border-r transform rotate-45"
                     style={{ borderColor: themeColor }}></div>
              </div>
            )}
            <div 
              className="w-10 h-10 bg-black/95 backdrop-blur-md border rounded-full flex items-center justify-center cursor-pointer pointer-events-auto hover:scale-110 transition-transform"
              style={{ borderColor: themeColor, boxShadow: `0 0 15px ${themeColor}50` }}
              onClick={() => { playSound('click'); setIsMinimized(false); setTooltip(null); }}
            >
              {logo}
            </div>
          </div>
        ) : (
          <div 
            className="w-[260px] md:w-[320px] bg-black/95 backdrop-blur-md border p-3 relative pointer-events-auto"
            style={{ borderColor: themeColor, boxShadow: `0 0 20px ${themeColor}30` }}
          >
            {/* 창 스캔 라인 */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent animate-scan-window pointer-events-none"></div>
            
            <div className="flex items-center gap-2 mb-2 border-b pb-1 relative z-10" style={{ borderColor: `${themeColor}40` }}>
              {logo}
              <div className="font-black orbitron text-[10px] tracking-widest uppercase flex-1" style={{ color: themeColor }}>
                {senderName} {t('mascot.msgSuffix')}
              </div>
              <button 
                /** [4] 최소화 (DEFAULT 가 아니면 모드별 불평 문구를 3초간 툴팁으로 표시) */
                onClick={() => {
                  playSound('click');
                  setIsMinimized(true);
                  if (activeMode !== 'DEFAULT') {
                    const msgs = linesOf(texts ?? {}, `mascot.${activeMode === 'ROWAN' ? 'rowan' : 'noa'}.complaint.`);
                    if (msgs.length > 0) {
                      const msg = msgs[Math.floor(Math.random() * msgs.length)].replace(/\[PLAYER\]/g, playerName || t('mascot.playerDefault'));
                      setTooltip(msg);
                      setTimeout(() => setTooltip(null), 3000);
                    }
                  }
                }}
                className="text-[10px] px-2 py-1 hover:bg-white/10 rounded transition-colors font-bold border border-transparent hover:border-current"
                style={{ color: themeColor }}
              >
                {t('mascot.close')}
              </button>
            </div>
            
            <p 
              key={messageKey} 
              className="text-[11px] font-mono leading-relaxed whitespace-pre-wrap relative z-10 animate-fade-in-text" 
              style={{ color: themeColor, textShadow: `0 0 2px ${themeColor}80` }}
            >
              {processedMessage}
            </p>

            {/* 말풍선 꼬리 (전송 버튼 방향) */}
            <div 
              className="absolute -bottom-[6px] right-6 w-3 h-3 bg-black border-b border-r transform rotate-45 pointer-events-none"
              style={{ borderColor: themeColor }}
            ></div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes float {
          0% { transform: translateY(0px); }
          50% { transform: translateY(-5px); }
          100% { transform: translateY(0px); }
        }
        .animate-float {
          animation: float 4s ease-in-out infinite;
        }
        @keyframes fade-in-text {
          0% { opacity: 0; filter: blur(2px); }
          100% { opacity: 1; filter: blur(0px); }
        }
        .animate-fade-in-text {
          animation: fade-in-text 0.5s ease-out forwards;
        }
        @keyframes scan-window {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        .animate-scan-window {
          animation: scan-window 3s infinite linear;
        }
      `}</style>
    </>
  );
};

export default NoaMascot;