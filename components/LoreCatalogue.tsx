
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useCatalog } from '../catalog/useCatalog';
import { useCast } from '../gate/GateContext';
import { ManualView, ManualSegment } from '../api/gameApi';
import { playSound } from '../audio';

import { PlayerProfile, CoreDataEntry } from '../types';
import { t } from '../ui/textStore';

interface LoreCatalogueProps {
  isEasterEggActive?: boolean;
  isRowanEasterEggActive?: boolean;
  playerProfile: PlayerProfile;
  liveCoreData?: CoreDataEntry[];
  /** 현재 모드의 시스템 매뉴얼 (서버 제공) */
  manual?: ManualView | null;
}

// 매뉴얼 variant 별 Tailwind 색상 클래스
const MANUAL_STYLE: Record<ManualView['variant'], { title: string; bar: string; item: string; outro: string }> = {
  ROWAN: { title: 'text-yellow-500', bar: 'bg-yellow-500 shadow-[0_0_10px_rgba(234,179,8,0.5)]', item: 'text-yellow-400', outro: 'border-yellow-900/30 text-yellow-400' },
  NOA: { title: 'text-pink-500', bar: 'bg-pink-500 shadow-[0_0_10px_rgba(236,72,153,0.5)]', item: 'text-pink-400', outro: 'border-pink-900/30 text-pink-400' },
  DEFAULT: { title: 'text-red-500', bar: 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]', item: '', outro: 'border-red-900/30 text-red-400' },
};

/** [1] 매뉴얼 본문 조각 렌더링 (b 는 굵게, s 는 취소선, 그 외는 일반 텍스트) */
const renderSegments = (segments: ManualSegment[]) => segments.map((seg, i) =>
  seg.b ? <strong key={i}>{seg.t}</strong>
  : seg.s ? <s key={i} className="text-red-500/50">{seg.t}</s>
  : <React.Fragment key={i}>{seg.t}</React.Fragment>);

/** [2] 세계관 도감 (인물 목록, 보육원 설명, 시스템 매뉴얼, 인물 상세 모달) */
const LoreCatalogue: React.FC<LoreCatalogueProps> = ({ isEasterEggActive = false, isRowanEasterEggActive = false, playerProfile, liveCoreData = [], manual = null }) => {
  const playerName = playerProfile.name;
  const { lore: LEGACY_LORE_DATA, orphanage: ORPHANAGE_LORE } = useCatalog(false);
  const { rowanInsults } = useCast();

  // 도감 인물 목록은 세계관 로어 데이터 기준
  const allCharacters = LEGACY_LORE_DATA.characters.map(entry => {
      return {
          ...entry,
          isSpecial: entry.isSpecial || false
      };
  });

  const [selectedChar, setSelectedChar] = useState<any>(null);

  /** [3] 인물 선택 (상세 모달 열기) */
  const handleCharClick = (char: any) => {
    playSound('click');
    setSelectedChar(char);
  };

  /** [4] 텍스트 안의 PLAYER_NAME 자리표시자를 플레이어 이름으로 치환 */
  const processDynamicContent = (text: string) => {
      if (!text) return "";
      return text.replace(/{{PLAYER_NAME}}/g, playerName);
  };

  /**
   * [5] 인물 호칭 계산
   *
   * 플레이어 본인이 해당 인물이면 본인 호칭 반환, Jules는 플레이어 나이가 24 미만이면 꼬맹이로 치환.
   * @param char 도감 인물 항목
   * @returns 표시할 호칭 (호칭이 없으면 null)
   */
  const getDynamicCallSign = (char: any) => {
    // 플레이어 이름과 인물 ID 로 본인 여부 판단
    const normalizedPlayerName = playerProfile.name.trim();
    if (char.id === 'jules' && (normalizedPlayerName === 'Jules' || normalizedPlayerName === 'Jules')) return t('lore.callsign_self');
    if (char.id === 'wren' && (normalizedPlayerName === 'Wren' || normalizedPlayerName === 'Wren')) return t('lore.callsign_self');
    if (char.id === 'rowan' && (normalizedPlayerName === 'Rowan' || normalizedPlayerName === 'Rowan')) return t('lore.callsign_rowan');

    if (!char.callSign) return null;
    let sign = char.callSign.replace(/{{PLAYER_NAME}}/g, playerName);

    if (char.id === 'jules') {
        const playerAge = parseInt(playerProfile.age.replace(/[^0-9]/g, '')) || 20;
        const julesAge = 24;
        if (playerAge < julesAge) {
            sign = sign.replace('{{JULES_CALLSIGN}}', t('lore.callsign_kid'));
        } else {
            sign = sign.replace('{{JULES_CALLSIGN}}', playerName);
        }
    }
    return sign;
  };

  return (
    <div className="animate-fade-in flex flex-col gap-6">
      {/* 인물 목록 */}
      <section className="flex flex-col">
        <h3 className="orbitron text-[10px] text-yellow-600 font-bold tracking-[0.3em] mb-4 uppercase flex items-center gap-2">
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor"><path d="M21 4H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zM3 18V6h5v12H3zm18 0h-5V6h5v12zm-3-8h-2V8h2v2zm0 4h-2v-2h2v2z"/></svg>{t('lore.world_lore_registry_archive')}
        </h3>
        
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {allCharacters.map((char, idx) => {
            return (
            <button
              key={idx}
              onClick={() => handleCharClick(char)}
              className={`p-3 border text-left transition-all relative group flex flex-col gap-2 ${
                selectedChar?.name === char.name 
                  ? (char.isSpecial ? 'bg-yellow-900/30 border-yellow-400 shadow-[0_0_15px_rgba(234,179,8,0.15)]' : 'bg-cyan-900/30 border-cyan-400 shadow-[0_0_15px_rgba(0,243,255,0.15)]')
                  : (char.isSpecial 
                      ? 'bg-yellow-950/5 border-yellow-900/20 hover:border-yellow-600 hover:bg-yellow-900/10 shadow-[inset_0_0_5px_rgba(234,179,8,0.05)]' 
                      : 'bg-black/60 border-gray-800 hover:border-cyan-800 hover:bg-cyan-950/5')
              }`}
            >
              <div className={`text-[10px] orbitron font-bold transition-colors ${char.isSpecial ? 'text-yellow-600 group-hover:text-yellow-400' : 'text-cyan-600 group-hover:text-cyan-400'}`}>{t('lore.tier')} {char.tier.split(' ')[0]}
              </div>
              <div className="text-sm font-black text-white group-hover:translate-x-1 transition-transform truncate">
                {char.name.split(' (')[0]}
              </div>
              <div className={`text-[9px] uppercase font-bold tracking-tighter ${char.dead ? 'text-red-500' : (char.isSpecial ? 'text-yellow-500' : 'text-cyan-500')}`}>
                {char.status}
              </div>
              {char.isSpecial && (
                <div className="absolute top-1 right-1">
                   <div className="w-1.5 h-1.5 bg-yellow-500 rounded-full animate-pulse shadow-[0_0_5px_#eab308]"></div>
                </div>
              )}
            </button>
          )})}
        </div>
      </section>

      {/* 보육원 'The Harbor' 섹션 */}
      <section className="bg-yellow-950/10 border border-yellow-900/30 p-5 rounded-lg relative overflow-hidden group mt-4">
        <div className="absolute top-0 right-0 w-32 h-32 bg-yellow-500/5 rounded-full -mr-16 -mt-16 blur-3xl group-hover:bg-yellow-500/10 transition-colors"></div>
        <h2 className="orbitron text-yellow-500 font-black text-xl mb-4 flex items-center gap-3">
            <span className="w-2 h-6 bg-yellow-500 rounded-sm shadow-[0_0_10px_rgba(234,179,8,0.5)]"></span>
            {ORPHANAGE_LORE.title}
        </h2>
        <p className="text-gray-300 text-sm leading-relaxed font-mono whitespace-pre-line mb-4">
            {processDynamicContent(ORPHANAGE_LORE.content)}
        </p>
        
        {/* 팸(Abandoned) 상세 */}
        <div className="bg-black/40 border border-yellow-900/20 p-4 rounded text-xs text-gray-400 font-mono leading-relaxed space-y-3">
            <h3 className="orbitron text-yellow-600 font-bold tracking-widest uppercase mb-2 border-b border-yellow-900/20 pb-1">{t('lore.k001')}
            </h3>
            <div className="grid grid-cols-1 gap-3">
                <div>
                    <span className="text-yellow-500 font-bold block mb-1">{t('lore.k002')}</span>
                    <p className="pl-2 border-l-2 border-yellow-900/30">
                        <span className="text-gray-300">{t('lore.k004')}</span>{t('lore.k003')}
                    </p>
                </div>
                <div>
                    <span className="text-yellow-500 font-bold block mb-1">{t('lore.k005')}</span>
                    <p className="pl-2 border-l-2 border-yellow-900/30">
                        <span className="text-gray-300">{processDynamicContent(t('lore.k009'))}{t('lore.k008')}</span>{t('lore.k006')} {processDynamicContent(t('lore.k009'))}{t('lore.k007')}
                    </p>
                </div>
                
                <div className="mt-2 space-y-2 text-[11px] text-gray-500 border-t border-gray-800/50 pt-2">
                    <p>
                        <span className="text-cyan-600 font-bold">{t('lore.k013')}</span>{t('lore.k010')} <span className="text-gray-400">{t('lore.k014')}</span>{t('lore.k011')} <span className="text-gray-400">{t('lore.k015')}</span>{t('lore.k012')}
                    </p>
                    <p>
                        <span className="text-cyan-600 font-bold">{t('lore.k018')}</span> : 
                        <span className="text-gray-400">{t('lore.k019')}</span>{t('lore.k016')} <span className="text-gray-400">{processDynamicContent(t('lore.k009'))}</span>{t('lore.k017')}
                    </p>
                    <p>
                        <span className="text-cyan-600 font-bold">{t('lore.k023')} {processDynamicContent(t('lore.k009'))})"</span>{t('lore.k020')} {processDynamicContent(t('lore.k009'))}{t('lore.k021')} {processDynamicContent(t('lore.k009'))}{t('lore.k022')} <span className="text-gray-600 italic">{t('lore.k024')}</span>
                    </p>
                    <p>
                        <span className="text-cyan-600 font-bold">{t('lore.k027')}</span> : 
                        <span className="text-gray-400">{t('lore.k015')}</span>{t('lore.k025')} {processDynamicContent(t('lore.k009'))}{t('lore.k026')}
                    </p>
                </div>
            </div>
            <p className="text-gray-500 italic pt-2 border-t border-gray-800 mt-2">{t('lore.k028')}<br/>{t('lore.k029')}
            </p>
        </div>
      </section>

      {/* 시스템 매뉴얼 섹션 */}
      <section className={`border p-5 rounded-lg relative overflow-hidden group mt-4 ${isRowanEasterEggActive ? 'bg-yellow-950/20 border-yellow-500/50' : (isEasterEggActive ? 'bg-red-950/10 border-red-900/30' : 'bg-red-950/10 border-red-900/30')}`}>
        <div className={`absolute top-0 right-0 w-32 h-32 rounded-full -mr-16 -mt-16 blur-3xl transition-colors ${isRowanEasterEggActive ? 'bg-yellow-500/10 group-hover:bg-yellow-500/20' : (isEasterEggActive ? 'bg-red-500/5 group-hover:bg-red-500/10' : 'bg-red-500/5 group-hover:bg-red-500/10')}`}></div>
        
        {manual && (
          <>
            <h2 className={`orbitron font-black text-xl mb-1 flex items-center gap-3 ${MANUAL_STYLE[manual.variant].title}`}>
              <span className={`w-2 h-6 rounded-sm ${MANUAL_STYLE[manual.variant].bar}`}></span>
              {manual.title}
            </h2>
            <div className="text-xs text-gray-400 font-mono mb-4 pl-8">
              {manual.credits.map((line, i) => <p key={i}>{line}</p>)}
            </div>
            <div className="text-gray-300 text-sm leading-relaxed font-mono space-y-4">
              <p>{manual.intro}</p>
              <ol className="list-decimal list-inside space-y-2 pl-2">
                {manual.items.map((item, i) => (
                  <li key={i}>
                    <strong className={MANUAL_STYLE[manual.variant].item}>{item.title}</strong><br/>
                    {renderSegments(item.body)}
                  </li>
                ))}
              </ol>
              <p className={`border-t pt-3 mt-4 italic ${MANUAL_STYLE[manual.variant].outro}`}>
                {renderSegments(manual.outro)}
              </p>
            </div>
          </>
        )}
      </section>

      {/* 인물 상세 모달 (body 에 포털 렌더링) */}
      {selectedChar && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
            <div className="w-full max-w-2xl bg-black border border-gray-800 rounded-lg shadow-2xl flex flex-col max-h-[90vh] overflow-hidden relative animate-slide-up ring-1 ring-white/10">
               
               {/* 헤더 */}
               <div className={`p-5 border-b flex justify-between items-start shrink-0 ${selectedChar.isSpecial ? 'bg-yellow-950/10 border-yellow-900/30' : 'bg-cyan-950/10 border-cyan-900/30'}`}>
                  <div className="flex-1 mr-4">
                    <h2 className={`orbitron text-2xl font-black tracking-tighter mb-2 leading-none ${selectedChar.isSpecial ? 'text-yellow-500 drop-shadow-[0_0_10px_rgba(234,179,8,0.3)]' : 'text-cyan-400 drop-shadow-[0_0_10px_rgba(0,243,255,0.3)]'}`}>
                        {selectedChar.name}
                    </h2>
                    
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-mono uppercase tracking-widest text-gray-500 items-center">
                        <span className={`px-1.5 py-0.5 border rounded-sm ${selectedChar.isSpecial ? 'bg-yellow-900/20 border-yellow-900/50 text-yellow-500' : 'bg-cyan-900/20 border-cyan-900/50 text-cyan-400'}`}>{t('lore.tier')} {selectedChar.tier}
                        </span>
                        <span>{t('lore.age')} {selectedChar.age}</span>
                        <span>{t('lore.sex')} {selectedChar.gender}</span>
                        <span className={selectedChar.dead ? 'text-red-500' : 'text-cyan-500'}>{selectedChar.status}</span>
                        
                        {/* 호칭 표시 */}
                        {selectedChar.callSign && (
                            /** [6] 호칭 표시 문자열 계산 (본인 프로필이면 본인 이름이 든 호칭 제외) */
                            (() => {
                                let displaySign = getDynamicCallSign(selectedChar);
                                // 본인 프로필이면 본인 이름이 포함된 호칭 제거 (예: "Rowan (angry)")
                                if (selectedChar.name.includes(playerName) || playerName.includes(selectedChar.name.split(' ')[0])) {
                                    displaySign = displaySign.split(',')
                                        .map((s: string) => s.trim())
                                        .filter((s: string) => !s.includes(playerName))
                                        .join(', ');
                                }
                                if (displaySign) {
                                    return (
                                        <>
                                            <span className="w-px h-3 bg-gray-800 mx-1"></span>
                                            <span className="text-gray-400">{t('lore.callsign')} <span className="text-gray-300 font-bold">{displaySign}</span></span>
                                        </>
                                    );
                                }
                                return null;
                            })()
                        )}
                    </div>

                    {/* Rowan의 경고 문구 (서버가 대상 선정) */}
                    {rowanInsults.lore[selectedChar.name] && (
                        <div className="mt-3 text-red-500 text-xs italic font-serif border-l-2 border-red-600 pl-2 leading-tight">
                            <span className="text-[9px] font-bold not-italic text-red-700 mr-2 orbitron tracking-widest inline-block mb-0.5">{t('secret.rowan.k030')}</span>
                            "{rowanInsults.lore[selectedChar.name]}"
                        </div>
                    )}
                  </div>
                  
                  <button 
                    onClick={() => { playSound('click'); setSelectedChar(null); }}
                    className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all shrink-0 ${selectedChar.isSpecial ? 'border-yellow-900/50 text-yellow-500 hover:bg-yellow-500 hover:text-black' : 'border-cyan-900/50 text-cyan-400 hover:bg-cyan-500 hover:text-black'}`}
                  >
                    ✕
                  </button>
               </div>
               
               {/* 스크롤 본문 */}
               <div className="p-5 overflow-y-auto custom-scrollbar bg-black/40">
                 <div className={`p-4 rounded border ${selectedChar.isSpecial ? 'bg-yellow-950/5 border-yellow-900/10' : 'bg-cyan-950/5 border-cyan-900/10'}`}>
                     <label className={`text-[9px] orbitron block mb-2 tracking-[0.2em] border-b pb-1 opacity-50 ${selectedChar.isSpecial ? 'text-yellow-600 border-yellow-950/50' : 'text-cyan-600 border-cyan-950/50'}`}>{t('lore.encryption_key_0x')}{Math.random().toString(16).slice(2, 10).toUpperCase()}
                     </label>
                     <p className="text-gray-300 text-sm leading-relaxed font-mono whitespace-pre-wrap">
                       {processDynamicContent(selectedChar.background)}
                     </p>
                 </div>
               </div>
               
               {/* 푸터 */}
               <div className="p-4 border-t border-gray-800 bg-gray-900/30 flex justify-center shrink-0">
                 <button 
                    onClick={() => setSelectedChar(null)}
                    className={`px-6 py-2 border orbitron font-bold text-xs transition-all ${selectedChar.isSpecial ? 'border-yellow-600 text-yellow-600 hover:bg-yellow-600 hover:text-black' : 'border-cyan-600 text-cyan-600 hover:bg-cyan-600 hover:text-black'}`}
                 >{t('lore.close_archive')}
                 </button>
               </div>
            </div>
        </div>,
        document.body
      )}

      <style>{`
        @keyframes slide-up {
            from { transform: translateY(100%); }
            to { transform: translateY(0); }
        }
        .animate-slide-up {
            animation: slide-up 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}</style>
    </div>
  );
};

export default LoreCatalogue;
