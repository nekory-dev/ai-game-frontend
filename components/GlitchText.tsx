import React from 'react';
import NoiseText from './NoiseText';

/** 서버가 텍스트의 숨김 구간 자리에 넣어 보내는 토큰 패턴과, 토큰별 노이즈 글자 수 */
const TOKEN = /(\{\{[A-Z_]+\}\})/;
const GLYPHS: Record<string, number> = { '{{NOA_NAME}}': 2, '{{NOA_TIER}}': 2, '{{NOA_STATS}}': 4, '{{NOA_RELATION}}': 8 };

/**
 * [1] 캐릭터 데이터 텍스트 표시 (숨김 토큰 구간은 노이즈 처리)
 *
 * 토큰 구간은 다른 숨김 값과 같은 붉은 노이즈로 그린다. isLocked 이면 전체를 노이즈로 그린다.
 * html 이면 일반 구간을 HTML 로 삽입한다 (배경 텍스트에 일부 태그 포함).
 */
const GlitchText: React.FC<{ text: string; isLocked: boolean; color?: 'red' | 'yellow'; html?: boolean }> = ({ text, isLocked, color = 'red', html = false }) => {
  if (isLocked || !TOKEN.test(text)) {
    return html && !isLocked ? <span dangerouslySetInnerHTML={{ __html: text }} /> : <NoiseText text={text} isLocked={isLocked} color={color} />;
  }
  return (
    <>
      {text.split(TOKEN).map((part, i) => {
        if (TOKEN.test(part)) return <NoiseText key={i} text={'?'.repeat(GLYPHS[part] ?? 3)} isLocked={true} color={color} />;
        if (!part) return null;
        return html ? <span key={i} dangerouslySetInnerHTML={{ __html: part }} /> : <React.Fragment key={i}>{part}</React.Fragment>;
      })}
    </>
  );
};

export default GlitchText;
