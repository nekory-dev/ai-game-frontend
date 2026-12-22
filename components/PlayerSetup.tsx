
import React, { useState, useEffect } from 'react';
import { Progress } from '../api/gameApi';
import { CatalogPreset } from '../api/gameApi';
import { PlayerProfile, Relationship } from '../types';
import { useCatalog } from '../catalog/useCatalog';
import { playSound } from '../audio';
import NoiseText from './NoiseText';
import { t } from '../ui/textStore';

/** PlayerSetup 속성 */
interface PlayerSetupProps {
  initialProfile: PlayerProfile;
  /** 계정의 달성 기록 (숨김 Noa 프리셋의 공개 범위 결정) */
  progress: Progress;
  onComplete: (profile: PlayerProfile, customRelationships?: Relationship[]) => void;
  onCancel?: () => void;
  isInitial?: boolean;
}

/**
 * [1] 플레이어 캐릭터 설정 화면 (프리셋 선택 또는 커스텀 입력, 커스텀은 초기 호감도 설정)
 *
 * Noa 프리셋은 계정 최고 호감도(progress)에 따라 가려서 보여주고, 1000 미만이면 선택해도 제출할 수 없다.
 */
const PlayerSetup: React.FC<PlayerSetupProps> = ({ initialProfile, progress, onComplete, onCancel, isInitial = false }) => {
  const { presets: PRESET_CHARACTERS, cast: CORE_LORE_DATA } = useCatalog();   // 숨김 인물 프리셋의 공개 범위는 서버가 결정
  const [noaSelected, setNoaSelected] = useState(false);
  const initialIsPreset = PRESET_CHARACTERS.some(
    p => p.name === initialProfile.name && p.background === initialProfile.background
  );

  const [profile, setProfile] = useState<PlayerProfile>(initialProfile);
  const [step, setStep] = useState(0);
  const [isCustom, setIsCustom] = useState(!initialIsPreset);
  const highestNoaAffinity = progress.highestNoaAffinity;
  const noaUnlocked = highestNoaAffinity >= 1000;
  const [showNoaHackedScreen, setShowNoaHackedScreen] = useState(false);
  
  // 사용자 정의 호감도 상태
  const [customRels, setCustomRels] = useState<Record<string, number>>({});

  // 시작 호감도 기본값 채움 (커스텀 캐릭터 전용). 인물 목록은 서버 제공, 이미 설정한 값은 유지
  useEffect(() => {
    setCustomRels(prev => {
      const next = { ...prev };
      CORE_LORE_DATA.forEach(c => {
        if (next[c.id] === undefined) next[c.id] = c.hiddenChar ? 0 : 10;
      });
      return next;
    });
  }, [CORE_LORE_DATA]);

  useEffect(() => {
    if (isInitial) {
      const timer = setTimeout(() => setStep(1), 500);
      return () => clearTimeout(timer);
    } else {
      setStep(1);
    }
  }, [isInitial]);

  // Noa 프리셋은 계정 달성도만큼만 공개된 상태로 도착한다. 서버 응답이 갱신되면 선택 프로필도 동기화
  useEffect(() => {
    if (!isCustom && noaSelected) {
      const preset = PRESET_CHARACTERS.find(p => p.hiddenChar);
      if (preset) setProfile(preset);
    }
  }, [PRESET_CHARACTERS, isCustom, noaSelected]);

  /** [2] 입력 변경 반영 (프리셋 선택 상태에서는 무시) */
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    if (!isCustom) return; 
    const { name, value } = e.target;
    setProfile(prev => ({ ...prev, [name]: value }));
  };

  /** [3] 초기 호감도 변경 (Noa는 해금 전 변경 불가) */
  const handleAffinityChange = (id: string, value: number) => {
    if (CORE_LORE_DATA.some(c => c.id === id && c.hiddenChar) && !noaUnlocked) return;
    setCustomRels(prev => ({ ...prev, [id]: value }));
  };

  /** [4] 프리셋 선택 (클릭음, 최고 호감도 1000 미만의 Noa 선택 시 해킹 화면 표시) */
  const handlePresetSelect = (preset: CatalogPreset) => {
    playSound('click');
    setNoaSelected(!!preset.hiddenChar);
    if (preset.hiddenChar && highestNoaAffinity < 1000) {
      setProfile(preset);
      setIsCustom(false);
      setShowNoaHackedScreen(true);
    } else {
      setProfile(preset);
      setIsCustom(false);
      setShowNoaHackedScreen(false);
    }
  };

  /** [5] 커스텀 모드 전환 (프로필 초기화) */
  const handleCustomSelect = () => {
    playSound('click');
    setProfile({
        name: "",
        age: "",
        gender: "남성",
        tier: "15",
        cyberware: "",
        background: ""
    });
    setIsCustom(true);
    setNoaSelected(false);
    setShowNoaHackedScreen(false);
  };

  /** [6] 최고 호감도 구간별 Noa 경고 문구 (서버가 구간을 판정해 보낸 값) */
  const getNoaWarningMessage = () => progress.texts?.['setup.noaWarning'] ?? '';   // 구간별 문구는 서버가 진행 응답에 담아 보낸다

  /** [7] 설정 제출 (이름 필수, 커스텀이면 본인 제외 초기 호감도 목록 구성 후 onComplete 호출) */
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile.name) return; 
    playSound('click');
    
    let finalRelationships: Relationship[] | undefined = undefined;
    if (isCustom) {
      finalRelationships = CORE_LORE_DATA
        .filter(c => c.name.split(' ')[0] !== profile.name.trim()) // 본인은 제외
        .map(c => {
          const affinity = customRels[c.id] !== undefined ? customRels[c.id] : 10;
          
          return {
            targetId: c.id,
            targetName: c.name.split(' ')[0],
            affinity
          };
        });
    }

    onComplete(profile, finalRelationships);
  };

  /** [8] 프리셋 버튼 렌더링 (Noa는 해금 전 잠금/노이즈 표시, 대상 없으면 null) */
  /** 이름으로 프리셋을 찾아 버튼 렌더링 (숨김 인물은 renderPresetChar 로 직접 렌더링) */
  const renderPresetButton = (charName: string) => renderPresetChar(PRESET_CHARACTERS.find(c => c.name === charName));

  const renderPresetChar = (char: (typeof PRESET_CHARACTERS)[number] | undefined) => {
    if (!char) return null;

    const isNoa = !!char.hiddenChar;
    const isSelected = !isCustom && (isNoa ? noaSelected : profile.name === char.name);
    const isLockedNoa = isNoa && !noaUnlocked;
    const isLockedNoaName = isNoa && highestNoaAffinity < 150;
    
    let btnClass = "py-2 px-3 text-[10px] border rounded transition-all orbitron font-bold min-w-[60px] ";
    
    if (isNoa) {
        btnClass += isSelected 
            ? "bg-red-900/50 border-red-500 text-white shadow-[0_0_10px_#ff0000]" 
            : "bg-black border-red-900/50 text-red-500 hover:border-red-500 hover:text-red-400";
    } else {
        btnClass += isSelected
            ? "bg-cyan-900/50 border-cyan-400 text-white shadow-[0_0_10px_#00f3ff]"
            : "bg-black border-cyan-900/30 text-gray-400 hover:border-cyan-500 hover:text-cyan-400";
    }

    if (isLockedNoa && !isSelected) {
        btnClass = showNoaHackedScreen
            ? "py-2 px-3 text-[10px] border-2 border-red-600 bg-red-950/40 text-red-500 min-w-[60px] orbitron font-black animate-glitch-negative shadow-[0_0_15px_rgba(220,38,38,0.6)] [clip-path:polygon(0%_0%,100%_0%,100%_70%,90%_100%,0%_100%)]"
            : "py-2 px-3 text-[10px] border border-red-900/30 bg-red-950/20 text-red-700 min-w-[60px] orbitron opacity-80 hover:bg-red-900/40 hover:text-red-500 transition-all glitch-hover";
    }

    return (
        <button
            key={char.name}
            type="button"
            onClick={() => {
                if (isLockedNoa) {
                    playSound('error');
                    handlePresetSelect(char);
                } else {
                    handlePresetSelect(char);
                }
            }}
            className={btnClass}
        >
            <NoiseText text={char.displayName ?? char.name} isLocked={isLockedNoaName} />
        </button>
    );
  };

  if (step === 0 && isInitial) {
    return (
      <div className="fixed inset-0 bg-black z-50 flex items-center justify-center">
        <div className="orbitron text-cyan-500 text-xl animate-pulse">{t('setup.initializing_neural_link')}</div>
      </div>
    );
  }

  const containerClasses = "fixed inset-0 bg-black/90 backdrop-blur-sm z-50 flex items-center justify-center p-4";
  
  const boxClasses = `w-full max-w-2xl p-6 rounded-lg relative max-h-[92vh] overflow-y-auto custom-scrollbar transition-all duration-300 ${
    showNoaHackedScreen
      ? "bg-black border-2 border-red-600 shadow-[0_0_30px_rgba(220,38,38,0.4)] animate-glitch-negative [clip-path:polygon(0%_0%,95%_0%,100%_5%,100%_100%,5%_100%,0%_95%)]"
      : "bg-gray-900 border border-cyan-500/50 shadow-[0_0_20px_rgba(0,243,255,0.2)]"
  }`;

  return (
    <div className={containerClasses}>
      <div className={boxClasses}>
        {showNoaHackedScreen && (
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-red-500/10 to-transparent animate-scan-vertical mix-blend-overlay z-0"></div>
        )}
        <div className="relative z-10">
        <h2 className={`orbitron text-xl mb-6 border-b pb-2 ${showNoaHackedScreen ? 'text-red-500 border-red-900 animate-pulse' : 'text-cyan-400 border-cyan-900'}`}>
          {showNoaHackedScreen ? t('setup.fatal_error_override') : t('setup.identity_configuration')}
        </h2>
        
        <div className="mb-6">
            <label className="block text-[10px] text-gray-500 orbitron mb-2 tracking-widest uppercase">{t('setup.select_database_record')}</label>
            <div className="flex flex-wrap gap-2 mb-2">
                {[t('setup.k001'), t('setup.k002'), t('setup.k003'), t('setup.k004')].map(renderPresetButton)}
            </div>
            <div className="flex flex-wrap gap-2">
                {renderPresetChar(PRESET_CHARACTERS.find(c => c.hiddenChar))}
                <button
                    type="button"
                    onClick={handleCustomSelect}
                    className={`py-2 px-3 text-[10px] border rounded transition-all orbitron font-bold min-w-[80px] ${
                        isCustom
                        ? "bg-purple-900/50 border-purple-400 text-white shadow-[0_0_10px_#a855f7]"
                        : "bg-black border-purple-900/30 text-purple-500 hover:border-purple-500 hover:text-purple-400"
                    }`}
                >{t('setup.customize')}
                </button>
            </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 pb-10">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] text-cyan-600 orbitron mb-1 tracking-widest uppercase">{t('setup.codename_realname')}</label>
              <div className="relative">
                <input 
                  type="text" 
                  name="name"
                  value={profile.name} 
                  onChange={handleChange}
                  disabled={!isCustom}
                  className={`w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm ${
                      !isCustom 
                      ? "bg-gray-900 border-gray-800 text-gray-500 cursor-not-allowed italic"
                      : "bg-black border-gray-700 text-white focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
                  }`}
                  placeholder={t('setup.enter_name')}
                />
                {!isCustom && noaSelected && highestNoaAffinity < 150 && (
                    <div className="absolute inset-0 bg-red-900/80 flex items-center px-4 overflow-hidden">
                        <NoiseText text="[ N0-A ]" isLocked={true} color="red" />
                    </div>
                )}
              </div>
              {isCustom && (
                <div className="mt-2">
                  <label className="block text-[10px] text-cyan-600 orbitron mb-1 tracking-widest uppercase">{t('setup.english_name')}</label>
                  <input
                    type="text"
                    name="englishName"
                    value={profile.englishName ?? ''}
                    onChange={handleChange}
                    maxLength={32}
                    pattern="[A-Za-z][A-Za-z '\-]*"
                    className="w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm bg-black border-gray-700 text-white focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
                    placeholder={t('setup.enter_english_name')}
                  />
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-cyan-600 orbitron mb-1 tracking-widest uppercase">{t('setup.age')}</label>
                <input 
                  type="text" 
                  name="age"
                  value={profile.age} 
                  onChange={handleChange}
                  disabled={!isCustom}
                  className={`w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm ${
                      !isCustom 
                      ? "bg-gray-900 border-gray-800 text-gray-500 cursor-not-allowed italic"
                      : "bg-black border-gray-700 text-white focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
                  }`}
                  placeholder={t('setup.age_2')}
                />
              </div>
              <div>
                <label className="block text-[10px] text-cyan-600 orbitron mb-1 tracking-widest uppercase">{t('setup.gender')}</label>
                {!isCustom ? (
                  <input
                    type="text"
                    value={profile.gender === "남성" ? "MALE" : profile.gender === "여성" ? "FEMALE" : profile.gender === "기타" ? "OTHER" : profile.gender}
                    disabled
                    className="w-full border rounded px-3 py-2 focus:outline-none transition-all font-mono text-sm bg-gray-900 border-gray-800 text-gray-500 cursor-not-allowed italic"
                  />
                ) : (
                  <select
                    name="gender"
                    value={profile.gender}
                    onChange={handleChange}
                    className="w-full border rounded px-3 py-2 focus:outline-none transition-all font-mono text-sm bg-black border-gray-700 text-white focus:border-cyan-500"
                  >
                    <option value="남성">{t('setup.male')}</option>
                    <option value="여성">{t('setup.female')}</option>
                    <option value="기타">{t('setup.other')}</option>
                  </select>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] text-cyan-600 orbitron mb-1 tracking-widest uppercase">{t('setup.operational_tier')}</label>
              <input 
                type="text" 
                name="tier"
                value={profile.tier} 
                onChange={handleChange}
                disabled={!isCustom}
                className={`w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm ${
                    !isCustom 
                    ? "bg-gray-900 border-gray-800 text-gray-500 cursor-not-allowed italic"
                    : "bg-black border-gray-700 text-white focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
                }`}
                placeholder={t('setup.tier_e_g_15')}
              />
            </div>
            <div>
              <label className="block text-[10px] text-cyan-600 orbitron mb-1 tracking-widest uppercase">{t('setup.primary_cyberware')}</label>
              <input 
                type="text" 
                name="cyberware"
                value={profile.cyberware} 
                onChange={handleChange}
                disabled={!isCustom}
                className={`w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm ${
                    !isCustom 
                    ? "bg-gray-900 border-gray-800 text-gray-500 cursor-not-allowed italic"
                    : "bg-black border-gray-700 text-white focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
                }`}
                placeholder={t('setup.cyberware_details')}
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] text-cyan-600 orbitron mb-1 tracking-widest uppercase">{t('setup.background_traits')}</label>
            <div className="relative">
                <textarea 
                  name="background"
                  value={profile.background} 
                  onChange={handleChange}
                  disabled={!isCustom}
                  rows={4}
                  className={`w-full border rounded px-4 py-2 focus:outline-none transition-all font-mono text-sm custom-scrollbar leading-relaxed ${
                        !isCustom 
                        ? "bg-gray-900 border-gray-800 text-gray-500 cursor-not-allowed italic"
                        : "bg-black border-gray-700 text-white focus:border-cyan-500"
                    }`}
                  placeholder={t('setup.enter_character_background_story')}
                />
                {!isCustom && noaSelected && highestNoaAffinity < 900 && (
                    <div className="absolute inset-0 bg-red-900/80 p-4 overflow-hidden">
                        <NoiseText text="FATAL_ERROR: C.P. SYSTEM OVERRIDE BY [ N0-A ]. UNAUTHORIZED ACCESS DETECTED." isLocked={true} color="red" />
                    </div>
                )}
            </div>
          </div>

          {isCustom && (
            <div className="mt-6 p-4 bg-black/40 border border-purple-900/30 rounded-lg animate-fade-in relative overflow-hidden">
              <label className="block text-[10px] text-purple-400 orbitron mb-4 tracking-[0.2em] border-b border-purple-900/30 pb-1 uppercase">{t('setup.initial_bond_matrix_npc_affinity')}</label>
              <div className="space-y-4">
                {CORE_LORE_DATA.map(npc => {
                  const isNoa = !!npc.hiddenChar;
                  const isNoaLocked = isNoa && !noaUnlocked;
                  
                  return (
                    <div key={npc.id} className={`flex flex-col gap-1.5 relative ${isNoaLocked ? 'neural-glitch grayscale' : ''}`}>
                      <div className="flex justify-between items-center text-[11px] orbitron">
                        <span className="text-gray-300">
                           {isNoaLocked ? <NoiseText text="NOA_CORRUPTED" isLocked={true} /> : (npc.displayName ?? npc.name.split(' ')[0])}
                        </span>
                        <span className={`font-bold ${customRels[npc.id] < 0 ? 'text-red-500' : 'text-cyan-400'}`}>
                          {isNoaLocked ? "???" : `${customRels[npc.id]}%`}
                        </span>
                      </div>
                      <input 
                        type="range" 
                        min="-100" 
                        max="50" 
                        value={customRels[npc.id] || 0}
                        onChange={(e) => handleAffinityChange(npc.id, parseInt(e.target.value))}
                        disabled={isNoaLocked}
                        className={`w-full h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-purple-500 ${isNoaLocked ? 'cursor-not-allowed opacity-20' : ''}`}
                      />
                      <div className="flex justify-between text-[8px] text-gray-600 uppercase font-mono tracking-tighter">
                        <span>{t('setup.hostile')}</span>
                        <span>{t('setup.neutral')}</span>
                        <span>{t('setup.friendly_max_50')}</span>
                      </div>
                      
                      {isNoaLocked && (
                         <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
                            <span className="text-[8px] bg-red-950/80 text-red-500 px-2 py-0.5 orbitron font-bold border border-red-600/50 backdrop-blur-sm shadow-[0_0_15px_#ff0000] animate-pulse">{t('setup.warning_r1_a_override')}</span>
                         </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex gap-3 pt-4 mt-2">
            {onCancel && !showNoaHackedScreen && (
              <button
                type="button"
                onClick={onCancel}
                className="py-3 px-6 bg-gray-900 border border-gray-600 text-gray-400 orbitron text-xs font-bold hover:bg-gray-800 hover:text-white transition-all uppercase tracking-[0.2em]"
              >{t('setup.return')}
              </button>
            )}
            {showNoaHackedScreen ? (
              <div className="flex-1">
                <div className="p-3 border border-red-600 bg-red-950/50 text-red-400 font-mono text-xs animate-pulse mb-3 shadow-[0_0_15px_rgba(220,38,38,0.4)]">
                  <p className="font-bold text-red-500 mb-1">{t('setup.k005')}</p>
                  <p>"{getNoaWarningMessage()}"</p>
                </div>
                <button 
                  type="button"
                  disabled
                  className="w-full py-3 bg-red-950/50 border border-red-900 text-red-800 orbitron text-xs font-bold cursor-not-allowed uppercase tracking-[0.2em] opacity-50"
                >{t('setup.k006')}
                </button>
              </div>
            ) : (
              <button 
                type="submit" 
                className="flex-1 py-3 bg-cyan-900/50 border border-cyan-500 text-cyan-400 orbitron text-xs font-bold hover:bg-cyan-500 hover:text-black transition-all shadow-[0_0_10px_rgba(0,243,255,0.1)] uppercase tracking-[0.2em]"
              >{t('setup.establish_link')}
              </button>
            )}
          </div>
        </form>

        {isInitial && !showNoaHackedScreen && (
            <p className="mt-4 text-[10px] text-gray-600 text-center font-mono uppercase tracking-widest">{t('setup.k007')} 
                {!noaUnlocked && <span className="block text-red-900 font-bold mt-1 animate-pulse">{t('setup.k008')}</span>}
            </p>
        )}
        </div>
      </div>
      <style>{`
        input[type='range']::-webkit-slider-runnable-track {
          background: #111;
          height: 6px;
          border-radius: 3px;
          border: 1px solid #333;
        }
        input[type='range']::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 16px;
          height: 16px;
          background: #a855f7;
          border-radius: 50%;
          cursor: pointer;
          margin-top: -6px;
          box-shadow: 0 0 10px #a855f7;
        }
        input[type='range']:disabled::-webkit-slider-thumb {
          background: #333;
          box-shadow: none;
        }
        .neural-glitch {
           animation: neural-distort 0.2s infinite;
        }
        @keyframes neural-distort {
           0% { clip-path: inset(0 0 0 0); transform: translate(0); }
           20% { clip-path: inset(10% 0 20% 0); transform: translate(-1px, 1px); }
           40% { clip-path: inset(30% 0 10% 0); transform: translate(1px, -1px); }
           60% { clip-path: inset(5% 0 15% 0); transform: translate(-1px, -1px); }
           80% { clip-path: inset(20% 0 5% 0); transform: translate(1px, 1px); }
           100% { clip-path: inset(0 0 0 0); transform: translate(0); }
        }
        @keyframes scan-vertical { 0% { top: -100%; } 100% { top: 100%; } }
        .animate-scan-vertical { animation: scan-vertical 2s linear infinite; }
        @keyframes glitch-negative {
          0%, 95% { transform: translate(0); filter: drop-shadow(0 0 0 rgba(220,38,38,0)); }
          96% { transform: translate(-3px, 2px); filter: drop-shadow(3px 0 0 rgba(220,38,38,0.9)); }
          97% { transform: translate(3px, -2px); filter: drop-shadow(-3px 0 0 rgba(0,0,0,0.9)); }
          98% { transform: translate(-2px, 3px); filter: drop-shadow(3px 0 0 rgba(220,38,38,0.9)); }
          99% { transform: translate(2px, -3px); filter: drop-shadow(-3px 0 0 rgba(0,0,0,0.9)); }
          100% { transform: translate(0); filter: drop-shadow(0 0 0 rgba(220,38,38,0)); }
        }
        .animate-glitch-negative { animation: glitch-negative 3s infinite; }
        .glitch-hover:hover { animation: glitch-negative 0.5s infinite; }
        @keyframes extreme-shake {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          10%, 30%, 50%, 70%, 90% { transform: translate(-5px, 5px) rotate(-1deg); }
          20%, 40%, 60%, 80% { transform: translate(5px, -5px) rotate(1deg); }
          25%, 75% { transform: translate(-10px, -10px) rotate(-2deg); }
          45%, 95% { transform: translate(10px, 10px) rotate(2deg); }
        }
        .animate-extreme-shake { animation: extreme-shake 0.2s infinite; }
        @keyframes flicker {
          0%, 19.999%, 22%, 62.999%, 64%, 64.999%, 70%, 100% { opacity: 0.99; }
          20%, 21.999%, 63%, 63.999%, 65%, 69.999% { opacity: 0.4; }
        }
        .animate-flicker { animation: flicker 3s infinite; }
      `}</style>
    </div>
  );
};

export default PlayerSetup;
