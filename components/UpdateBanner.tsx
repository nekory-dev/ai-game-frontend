import React from 'react';
import { t } from '../ui/textStore';

/** [1] 새 버전 배포 알림 배너 (상단 띠 + 새로고침 버튼, 플레이어 동의 없이 자동 새로고침 금지) */
const UpdateBanner: React.FC<{ onReload: () => void }> = ({ onReload }) => (
  <div className="fixed top-0 inset-x-0 z-[400] flex justify-center px-4 pt-2 pointer-events-none" role="status" aria-live="polite">
    <div className="pointer-events-auto flex items-center gap-3 bg-black/90 border border-cyan-500/50 px-4 py-2 shadow-[0_0_20px_rgba(0,243,255,0.2)]">
      <span className="orbitron text-[10px] tracking-[0.2em] text-cyan-300">{t('update.k001')}</span>
      <button onClick={onReload} className="orbitron text-[10px] font-bold tracking-[0.2em] text-black bg-cyan-400 hover:bg-cyan-300 px-3 py-1 transition-colors">{t('update.k002')}
      </button>
    </div>
  </div>
);

export default UpdateBanner;
