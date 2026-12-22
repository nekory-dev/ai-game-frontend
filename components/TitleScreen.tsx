import React, { useState } from 'react';
import { Progress } from '../api/gameApi';
import SaveLoadScreen from './SaveLoadScreen';
import { t } from '../ui/textStore';

interface TitleScreenProps {
  onStart: () => void;
  onLoad: (slotId: number) => void;
  /** 마지막으로 플레이한 게임 이어하기 */
  onContinue: () => void;
  hasContinue: boolean;
  progress: Progress;
  onDelete: (slotId: number) => void;
  onOpenAccount?: () => void;
}

/** 공개 샘플용 타이틀 화면: 새 게임, 이어하기, 불러오기, 계정 진입만 제공한다. 모든 글자는 서버 문구 키에서 온다. */
const TitleScreen: React.FC<TitleScreenProps> = ({ onStart, onLoad, onContinue, hasContinue, onDelete, onOpenAccount }) => {
  const [showLoad, setShowLoad] = useState(false);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black text-gray-200">
      <h1 className="text-4xl font-black tracking-widest">
        {t('title.logo.cyber')} {t('title.logo.punk')}
      </h1>
      <button className="w-56 border border-gray-500 px-4 py-2" onClick={onStart}>{t('title.button.newGame')}</button>
      {hasContinue && <button className="w-56 border border-gray-500 px-4 py-2" onClick={onContinue}>{t('title.button.continue')}</button>}
      <button className="w-56 border border-gray-500 px-4 py-2" onClick={() => setShowLoad(true)}>{t('title.button.loadGame')}</button>
      {onOpenAccount && <button className="w-56 border border-gray-700 px-4 py-2 text-gray-400" onClick={onOpenAccount}>{t('account.k001')}</button>}
      {showLoad && <SaveLoadScreen mode="load" onLoad={onLoad} onDelete={onDelete} onClose={() => setShowLoad(false)} />}
    </div>
  );
};

export default TitleScreen;
