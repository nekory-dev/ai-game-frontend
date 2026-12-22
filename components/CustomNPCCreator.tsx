import React, { useState } from 'react';
import { PlayerProfile } from '../types';
import { playSound } from '../audio';
import { t } from '../ui/textStore';

interface CustomNPCCreatorProps {
  isCreating: boolean;
  onCreateNPC: (profile: PlayerProfile) => void;
  onClose: () => void;
}

/**
 * [1] 커스텀 NPC 등록 폼 (생성 중에는 로딩 화면 표시)
 *
 * @param isCreating 서버 생성 요청 진행 여부
 * @param onCreateNPC 입력 프로필 제출 콜백
 * @param onClose 폼 닫기 콜백
 */
const CustomNPCCreator: React.FC<CustomNPCCreatorProps> = ({ isCreating, onCreateNPC, onClose }) => {
  const [profile, setProfile] = useState<PlayerProfile>({
    name: "",
    age: "",
    gender: "기타",
    tier: "10",
    cyberware: "",
    background: ""
  });

  /** [2] 입력 요소 name 기준 profile 필드 갱신 */
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setProfile(prev => ({ ...prev, [name]: value }));
  };

  /** [3] 제출 검증 후 등록 요청 (이름/배경이 비어 있으면 오류음 재생 후 중단) */
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile.name.trim() || !profile.background.trim()) {
        playSound('error');
        return;
    };
    playSound('click');
    onCreateNPC(profile);
  };

  if (isCreating) {
    return (
        <div className="flex flex-col items-center justify-center h-full text-center p-8 bg-black/50 rounded-lg animate-pulse">
            <div className="text-purple-400 text-2xl mb-4 orbitron font-black uppercase">{t('npcnew.generating_core_db')}</div>
            <p className="text-gray-400 font-mono text-sm max-w-sm">{t('npcnew.k001')}
            </p>
            <div className="w-full h-1 bg-purple-900/50 mt-8 rounded-full overflow-hidden">
                <div className="h-full bg-purple-500 animate-scan-bar w-1/3"></div>
            </div>
            <style>{`
                @keyframes scan-bar {
                    0% { transform: translateX(-100%); }
                    100% { transform: translateX(300%); }
                }
                .animate-scan-bar { animation: scan-bar 1.5s linear infinite; }
            `}</style>
        </div>
    );
  }

  return (
    <div className="w-full h-full p-1 animate-fade-in">
        <div className="mb-6 p-4 bg-purple-950/20 border-l-4 border-purple-500/50 text-sm text-purple-200/90 font-mono leading-relaxed">
            <h3 className="font-bold orbitron text-purple-300 mb-2 tracking-wider uppercase">{t('npcnew.npc_database_registration')}</h3>
            <p className="text-xs">{t('npcnew.k002')}</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] text-purple-400 orbitron mb-1 tracking-widest uppercase">{t('npcnew.npc_name')}</label>
              <input 
                type="text" 
                name="name"
                value={profile.name} 
                onChange={handleChange}
                className="w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm bg-black border-gray-700 text-white focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
                placeholder={t('npcnew.npc_name_2')}
                required
              />
              <label className="block text-[10px] text-purple-400 orbitron mt-2 mb-1 tracking-widest uppercase">{t('npcnew.english_name')}</label>
              <input
                type="text"
                name="englishName"
                value={profile.englishName ?? ''}
                onChange={handleChange}
                maxLength={32}
                pattern="[A-Za-z][A-Za-z '\-]*"
                className="w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm bg-black border-gray-700 text-white focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
                placeholder={t('npcnew.enter_english_name')}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-purple-400 orbitron mb-1 tracking-widest uppercase">{t('npcnew.age')}</label>
                <input 
                  type="text" 
                  name="age"
                  value={profile.age} 
                  onChange={handleChange}
                  className="w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm bg-black border-gray-700 text-white focus:border-purple-500"
                  placeholder={t('npcnew.age_2')}
                />
              </div>
              <div>
                <label className="block text-[10px] text-purple-400 orbitron mb-1 tracking-widest uppercase">{t('npcnew.gender')}</label>
                <select
                  name="gender"
                  value={profile.gender}
                  onChange={handleChange}
                  className="w-full border rounded px-3 py-2 focus:outline-none transition-all font-mono text-sm bg-black border-gray-700 text-white focus:border-purple-500"
                >
                  <option value="남성">{t('npcnew.male')}</option>
                  <option value="여성">{t('npcnew.female')}</option>
                  <option value="기타">{t('npcnew.other')}</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] text-purple-400 orbitron mb-1 tracking-widest uppercase">{t('npcnew.operational_tier')}</label>
              <input 
                type="text" 
                name="tier"
                value={profile.tier} 
                onChange={handleChange}
                className="w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm bg-black border-gray-700 text-white focus:border-purple-500"
                placeholder={t('npcnew.tier_e_g_15')}
              />
            </div>
            <div>
              <label className="block text-[10px] text-purple-400 orbitron mb-1 tracking-widest uppercase">{t('npcnew.primary_cyberware')}</label>
              <input 
                type="text" 
                name="cyberware"
                value={profile.cyberware} 
                onChange={handleChange}
                className="w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm bg-black border-gray-700 text-white focus:border-purple-500"
                placeholder={t('npcnew.primary_cyberware_2')}
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] text-purple-400 orbitron mb-1 tracking-widest uppercase">{t('npcnew.background_traits')}</label>
            <textarea 
              name="background"
              value={profile.background} 
              onChange={handleChange}
              rows={5}
              className="w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm custom-scrollbar leading-relaxed bg-black border-gray-700 text-white focus:border-purple-500"
              placeholder={t('npcnew.k003')}
              required
            />
          </div>

          <div className="flex gap-3 pt-6">
            <button 
              type="button" 
              onClick={onClose}
              className="flex-1 py-3 border border-gray-600 text-gray-400 orbitron text-xs hover:bg-gray-800 transition-colors uppercase tracking-widest"
            >{t('npcnew.cancel')}
            </button>
            <button 
              type="submit" 
              className="flex-1 py-3 bg-purple-900/50 border border-purple-500 text-purple-400 orbitron text-xs font-bold hover:bg-purple-500 hover:text-black transition-all shadow-[0_0_10px_rgba(168,85,247,0.2)] uppercase tracking-[0.2em]"
            >{t('npcnew.create_npc')}
            </button>
          </div>
        </form>
    </div>
  );
};

export default CustomNPCCreator;
