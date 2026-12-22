import React, { useEffect } from 'react';

interface Props {
  videoUrl: string;
  stillUrl: string;
  onEnter: () => void;
  onDone: () => void;
}

/** 공개 샘플용 자리 표시: 영상형 시작 화면 종류의 구조만 남기고 바로 넘어간다. */
const Live2dSplash: React.FC<Props> = ({ onEnter, onDone }) => {
  useEffect(() => { onEnter(); onDone(); }, []);
  return null;
};

export default Live2dSplash;
