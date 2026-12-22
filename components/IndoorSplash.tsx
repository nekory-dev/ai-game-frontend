import React, { useEffect } from 'react';

interface Props {
  artUrl: string;
  labels?: { tags: [string, string]; sync: string };
  onEnter: () => void;
  onDone: () => void;
}

/** 공개 샘플용 자리 표시: 해금형 시작 화면 종류의 구조만 남기고 바로 넘어간다. */
const IndoorSplash: React.FC<Props> = ({ onEnter, onDone }) => {
  useEffect(() => { onEnter(); onDone(); }, []);
  return null;
};

export default IndoorSplash;
