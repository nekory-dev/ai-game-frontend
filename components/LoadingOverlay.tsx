import React from 'react';

type LoadingKind = 'load' | 'create' | 'npc';

interface Props {
  active: boolean;
  delayMs?: number;
  kind?: LoadingKind;
}

/** 공개 샘플용 로딩 층: 진행 표시만 보여준다. (원본의 연출은 포함하지 않는다) */
const LoadingOverlay: React.FC<Props> = ({ active }) => {
  if (!active) return null;
  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-600 border-t-white" />
    </div>
  );
};

export default LoadingOverlay;
