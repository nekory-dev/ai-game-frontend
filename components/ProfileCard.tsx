import React from 'react';
import { useAuth } from '../auth/AuthContext';
import { playSound } from '../audio';
import { t } from '../ui/textStore';

/** [1] 상태창 맨 위의 프로필 카드: 닉네임#식별 번호 (이메일은 보이지 않는다)와 설정(톱니바퀴) 버튼 */
const ProfileCard: React.FC<{ onOpenSettings: () => void }> = ({ onOpenSettings }) => {
  const auth = useAuth();
  if (!auth) return null;
  return (
    <div className="mb-4 flex items-center justify-between gap-3 border border-pink-900/40 bg-black/60 px-3 py-2.5">
      <div className="min-w-0">
        <p className="orbitron text-[8px] tracking-[0.35em] text-pink-500/70">{t('account.citizen')}</p>
        <p className="mt-1 flex items-baseline gap-1 leading-none">
          <span className="orbitron truncate text-sm font-black text-gray-100">{auth.nickname}</span>
          <span className="orbitron shrink-0 text-[10px] font-bold text-cyan-400/80">#{auth.tag}</span>
        </p>
      </div>
      <button type="button" aria-label={t('account.k001')} onClick={() => { playSound('click'); onOpenSettings(); }}
        className="shrink-0 p-1.5 text-gray-500 hover:text-cyan-300 hover:rotate-45 transition-all duration-300">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </svg>
      </button>
    </div>
  );
};

export default ProfileCard;
