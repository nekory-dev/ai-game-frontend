
import React, { useEffect, useState } from 'react';

/** NoiseText 속성 (mode: continuous 는 전체 글자 갱신, single 은 한 글자 깜빡임) */
interface NoiseTextProps {
  text: string;
  isLocked: boolean;
  className?: string;
  noiseLevel?: number; // 0 ~ 1
  color?: 'red' | 'yellow';
  mode?: 'continuous' | 'single';
}

/**
 * [1] 잠금 텍스트 노이즈 렌더링
 *
 * isLocked 이면 원문 대신 무작위 문자를 주기적으로 교체해 그린다 (공백/줄바꿈 유지). 해제 상태면 원문 그대로 출력.
 */
const NoiseText: React.FC<NoiseTextProps> = ({ text, isLocked, className = "", noiseLevel = 1, color = 'red', mode = 'continuous' }) => {
  const [displayText, setDisplayText] = useState(text);
  const [isGlitching, setIsGlitching] = useState(false);

  // 잠금 상태에서만 타이머 가동, 정리 함수로 interval 해제
  useEffect(() => {
    if (!isLocked) {
      setDisplayText(text);
      return;
    }

    if (mode === 'single') {
      const chars = "Ø§¥µ£¢?#&@%*+X";
      const getRandomChar = () => chars[Math.floor(Math.random() * chars.length)];
      let baseChar = getRandomChar();
      setDisplayText(baseChar);

      const interval = setInterval(() => {
        if (Math.random() > 0.5) {
          setIsGlitching(true);
          setDisplayText(getRandomChar());
          setTimeout(() => {
            setDisplayText(baseChar);
            setIsGlitching(false);
          }, 150);
        }
      }, 1500 + Math.random() * 2000);

      return () => clearInterval(interval);
    } else {
      const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$%^&*()_+{}|:<>?~!¡¿";
      const interval = setInterval(() => {
        let result = "";
        for (let i = 0; i < text.length; i++) {
          if (text[i] === " " || text[i] === "\n") {
              result += text[i];
          } else {
              result += chars[Math.floor(Math.random() * chars.length)];
          }
        }
        setDisplayText(result);
      }, 100);

      return () => clearInterval(interval);
    }
  }, [isLocked, text, mode]);

  if (!isLocked) return <span className={className}>{text}</span>;

  const colorClass = color === 'yellow' ? 'text-yellow-400' : 'text-red-500/90';
  const shadowColor = color === 'yellow' ? 'rgba(250,204,21,0.1)' : 'rgba(255,0,0,0.5)';
  const glitchClass = isGlitching ? 'opacity-50 translate-x-[1px]' : 'opacity-100';

  return (
    <span className={`inline items-center ${className}`}>
      <span className={`font-mono ${colorClass} tracking-widest select-none break-all inline-block transition-all duration-75 ${glitchClass}`} style={{ textShadow: `0 0 2px ${shadowColor}` }}>
        {displayText}
      </span>
    </span>
  );
};

export default NoiseText;
