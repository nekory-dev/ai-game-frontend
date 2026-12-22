import React from 'react';
import { t } from '../ui/textStore';

interface Props {
  titleArt?: unknown;
  revealLabel?: string;
  onEnter: () => void;
  onDone: () => void;
}

/** 공개 샘플용 시작 화면: 누르면 입장한다. (원본의 포스터 연출은 포함하지 않는다) */
const SplashScreen: React.FC<Props> = ({ onEnter, onDone }) => (
  <button
    type="button"
    onClick={() => { onEnter(); onDone(); }}
    className="fixed inset-0 z-[200] flex items-center justify-center bg-black text-sm tracking-widest text-gray-300"
  >
    {t('splash.hintClick')}
  </button>
);

export default SplashScreen;
