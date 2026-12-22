import React from 'react';
import { NPC, Relationship, PlayerProfile, CoreDataEntry } from '../types';
import NoiseText from './NoiseText';
import { useGate, useCast } from '../gate/GateContext';
import { t } from '../ui/textStore';

interface CharacterRegistryDisplayProps {
  npcs: NPC[]; // 현재 장면 NPC
  allEncounteredNPCs?: NPC[]; // 지금까지 만난 전체 NPC
  playerProfile: PlayerProfile;
  relationships?: Relationship[];
  onDeleteNpc?: (npcName: string) => void; // 전체 목록 카드의 삭제 콜백
  liveCoreData?: CoreDataEntry[]; // 사용자 생성(커스텀) 인물 식별용
  isRowanEasterEggActive?: boolean;
}

/** [1] 인물 등록부 (현재 장면 인물과 전체 조우 인물 카드 목록, 숨겨진 인물 노이즈 처리) */
const CharacterRegistryDisplay: React.FC<CharacterRegistryDisplayProps> = ({
  npcs,
  allEncounteredNPCs = [],
  playerProfile, 
  relationships = [], 
  onDeleteNpc,
  liveCoreData = [],
  isRowanEasterEggActive = false
}) => {
  /** [2] 이름 비교용 정규화 (앞뒤 기호/공백, 괄호 부가 표기, 내부 공백 제거) */
  const normalizeName = (name: string) => name.replace(/^[-*•_[\s]+|[-*•_\]\s]+$/g, '').replace(/\([^)]+\)/g, '').replace(/\s/g, '').trim();
  const { coreIds: coreCharacterIds, nameToId: NAME_TO_ID_MAP, rowanInsults } = useCast();
  const playerNormalizedName = normalizeName(playerProfile.name);

  const gate = useGate();   // 숨겨진 인물의 공개 범위는 서버가 결정

  /**
   * [3] NPC 카드 렌더링
   *
   * 사망자는 사망 표시, 숨겨진 인물은 gate 상태에 따라 이름/능력치를 노이즈 처리.
   * 삭제 버튼은 허용 영역의 카드이면서 플레이어, 코어, 커스텀 인물이 아닐 때만 노출.
   * @param npc 표시할 NPC
   * @param isDeletable 삭제 허용 영역 여부 (전체 목록만 true)
   */
  const renderNpcCard = (npc: NPC, isDeletable: boolean) => {
    const coreEntry = npc.id ? liveCoreData.find(c => c.id === npc.id) : liveCoreData.find(c => normalizeName(c.name) === normalizeName(npc.name));
    
    const isNoa = !!npc.hiddenChar || !!npc.locked;
    const isPlayer = playerProfile && (npc.id === 'player' || normalizeName(npc.name) === playerNormalizedName);
    const isCoreCharacter = npc.id ? coreCharacterIds.includes(npc.id) : coreCharacterIds.includes(NAME_TO_ID_MAP[normalizeName(npc.name)] || ''); 
    // liveCoreData 의 사용자 생성 인물 여부 (ID 접두사 custom_ 또는 custom_fallback_)
    const isCustomCharacter = npc.id ? (npc.id.startsWith('custom_') || npc.id.startsWith('custom_fallback_')) : liveCoreData.some(c => (c.id?.startsWith('custom_') || c.id?.startsWith('custom_fallback_')) && normalizeName(c.name) === normalizeName(npc.name));

    // 삭제는 플레이어, 기본 코어, 사용자 생성 인물이 아닐 때만 허용. Rowan 모드에서는 Noa도 삭제 불가.
    const canDelete = isDeletable && onDeleteNpc && !isPlayer && !isCoreCharacter && !isCustomCharacter && !(isRowanEasterEggActive && isNoa);

    const isDead = npc.dead === true;

    const isNameLocked = isNoa && !gate.noaName && !isRowanEasterEggActive;
    const isStatsLocked = isNoa && !gate.noaStats && !isRowanEasterEggActive;

    const noiseColor = isDead ? 'red' : ((isRowanEasterEggActive && isNoa) ? 'yellow' : 'red');
    const finalIsNameLocked = isNameLocked || (isRowanEasterEggActive && isNoa);
    const finalIsStatsLocked = isStatsLocked || (isRowanEasterEggActive && isNoa);

    const displayTierText = isDead ? t('extra.k002') : (coreEntry ? coreEntry.tier : npc.tier);
    const displayStatsText = isDead ? t('extra.k002') : (coreEntry ? `${coreEntry.age} / ${coreEntry.gender} / ${coreEntry.job}` : `${npc.age} / ${npc.gender} / ${npc.specialty}`);

    const displayName: React.ReactNode = <NoiseText text={coreEntry ? (coreEntry.displayName ?? coreEntry.name) : npc.name} isLocked={finalIsNameLocked && isRowanEasterEggActive} className={isNameLocked ? 'text-red-500' : ''} color={noiseColor} mode="single" />;
    const displayTier: React.ReactNode = <NoiseText text={displayTierText} isLocked={finalIsStatsLocked} color={noiseColor} mode="single" />;
    const displayStats: React.ReactNode = <NoiseText text={displayStatsText} isLocked={finalIsStatsLocked} color={noiseColor} mode="single" />;

    // 해당 인물에 대한 Rowan의 코멘트 (대상은 서버가 결정)
    const rowanComment: string | null = rowanInsults.npc[npc.id || npc.name] ?? null;

    return (
      <div key={npc.name} className={`group p-3 border rounded-md relative overflow-hidden transition-all ${isDead ? 'border-red-900/50 bg-red-950/20 grayscale-[0.5]' : (isRowanEasterEggActive && isNoa ? 'border-yellow-500/50 bg-yellow-950/20 shadow-[0_0_10px_rgba(252,238,10,0.2)]' : 'border-pink-900/30 bg-black/60 hover:border-pink-500/50')}`}>
        {/* 플레이어 표시 */}
        {isPlayer && (
          <div className="absolute top-0 left-0 px-2 py-0.5 bg-cyan-900/50 text-white text-[9px] orbitron font-bold border-r border-b border-cyan-900/30">
            PLAYER_UNIT
          </div>
        )}
        {/* 티어 배지 */}
        <div className={`absolute top-0 right-0 px-2 py-0.5 text-white text-[9px] orbitron font-bold border-l border-b ${isDead ? 'bg-red-900/80 border-red-900/50 text-red-200' : (isRowanEasterEggActive && isNoa ? 'bg-yellow-900/50 border-yellow-900/30' : 'bg-pink-900/50 border-pink-900/30')}`}>
          {displayTier}
        </div>

        <div className="flex justify-between items-start mb-2">
          <div>
            <span className={`block text-sm font-bold transition-colors ${isDead ? 'text-red-500 line-through opacity-80' : (isRowanEasterEggActive && isNoa ? 'text-yellow-400' : 'text-white group-hover:text-pink-400')}`}>
              {displayName}
            </span>
            <span className={`text-[9px] uppercase tracking-tighter ${isDead ? 'text-red-600 font-bold' : 'text-gray-500'}`}>
              {displayStats}
            </span>
          </div>
        </div>
        
        {/* Rowan 코멘트 (사망자 제외) */}
        {rowanComment && !isDead && (
            <div className="mt-2 pt-2 border-t border-red-900/30">
                <div className="text-[9px] font-bold text-red-500 orbitron tracking-widest mb-1">[ ROWAN'S_NOTE ]</div>
                <div className="text-[10px] text-red-400 italic font-serif leading-tight">"{rowanComment}"</div>
            </div>
        )}

        {/* 사망 도장 애니메이션 */}
        {isDead && (
          <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none bg-red-950/30">
            <div className="text-red-600 font-bold text-xl orbitron tracking-widest border-2 border-red-600 px-2 py-1 transform -rotate-12 animate-[stamp_0.5s_ease-in-out_forwards] opacity-80 shadow-[0_0_15px_rgba(220,38,38,0.5)] bg-black/40">
              DECEASED
            </div>
          </div>
        )}

        {/* 삭제 버튼 (코어, 플레이어, 커스텀 인물 제외) */}
        {canDelete && (
          <button
            onClick={() => onDeleteNpc(npc.name)}
            className="absolute top-1 right-1 w-5 h-5 bg-red-950/50 border border-red-900/30 text-red-500 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-red-700 hover:text-white transition-all text-xs z-30"
            aria-label={`Delete ${npc.name}`}
            title={`Delete ${npc.name}`}
          >
            ✕
          </button>
        )}

        {/* 호버 시 스캔 라인 */}
        {!isDead && (
          <div className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-10 transition-opacity">
            <div className="w-full h-px bg-pink-500 shadow-[0_0_5px_#ff0055] absolute top-0 animate-[scan_2s_linear_infinite]"></div>
          </div>
        )}
      </div>
    );
  };

  /** [4] 현재 장면 NPC 목록 (사망자 제외, ID 우선 없으면 정규화한 이름 기준 중복 제거) */
  const uniqueCurrentNpcs = React.useMemo(() => {
    const map = new Map<string, NPC>();

    npcs.forEach(npc => {
      const isDead = npc.dead === true;
      if (isDead) return;

      // ID 우선, 없으면 정규화한 이름을 키로 사용
      const key = npc.id || normalizeName(npc.name);
      if (!map.has(key)) {
        map.set(key, npc);
      }
    });
    
    return Array.from(map.values());
  }, [npcs]);

  /**
   * [5] 전체 조우 NPC 목록 (정규화한 이름 기준 중복 제거)
   *
   * NPC 승격으로 custom_npc_ ID 가 새로 부여돼도 중복 방지, 같은 이름이면 실제 ID 를 가진 항목 우선.
   */
  const uniqueAllNpcs = React.useMemo(() => {
    const map = new Map<string, NPC>();

    allEncounteredNPCs.forEach(npc => {
      const nameKey = normalizeName(npc.name);
      const existing = map.get(nameKey);

      /** [6] 실제 ID 여부 판정 (이름과 같거나 placeholder 값이거나 공백 포함이면 아님) */
      const isRealId = (id?: string) => id && 
        !['unknown', 'error', 'null', 'none', nameKey.toLowerCase()].includes(id.toLowerCase()) && 
        !id.includes(' ');

      if (!existing || (!isRealId(existing.id) && isRealId(npc.id))) {
        map.set(nameKey, npc);
      }
    });
    
    return Array.from(map.values());
  }, [allEncounteredNPCs]);

  return (
    <div className="flex flex-col gap-8">
      {/* 현재 장면 인물 */}
      <div>
        <h3 className="orbitron text-[10px] text-cyan-500 font-bold tracking-[0.3em] flex items-center gap-2 mb-4">
          <span className="w-1.5 h-1.5 bg-cyan-500 rounded-full shadow-[0_0_5px_#06b6d4]"></span>
          CURRENT_SCENE_ENTITIES :: ACTIVE_TOTAL_{uniqueCurrentNpcs.length}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {uniqueCurrentNpcs.length > 0 ? (
            uniqueCurrentNpcs.map(npc => renderNpcCard(npc, false)) // 현재 장면 목록은 삭제 불가
          ) : (
            <div className="col-span-full text-gray-700 italic text-[10px] text-center py-4">[ NO ACTIVE ENTITIES DETECTED ]</div>
          )}
        </div>
      </div>

      {/* 전체 조우 인물 */}
      <div>
        <h3 className="orbitron text-[10px] text-yellow-600 font-bold tracking-[0.3em] flex items-center gap-2 mb-4">
          <span className="w-1.5 h-1.5 bg-yellow-600 rounded-full shadow-[0_0_5px_#ca8a04]"></span>
          ALL_KNOWN_ENTITIES :: ARCHIVE_TOTAL_{uniqueAllNpcs.length}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {uniqueAllNpcs.length > 0 ? (
            uniqueAllNpcs.map(npc => renderNpcCard(npc, true)) // 삭제 가능 여부는 카드 안에서 판정
          ) : (
            <div className="col-span-full text-gray-700 italic text-[10px] text-center py-4">[ ARCHIVE EMPTY ]</div>
          )}
        </div>
      </div>
      
      <style>{`
        @keyframes scan {
          from { top: 0; }
          to { top: 100%; }
        }
        @keyframes stamp {
          0% {
            opacity: 0;
            transform: scale(3) rotate(-12deg);
          }
          50% {
            opacity: 1;
            transform: scale(0.8) rotate(-12deg);
          }
          100% {
            opacity: 0.8;
            transform: scale(1) rotate(-12deg);
          }
        }
      `}</style>
    </div>
  );
};

export default CharacterRegistryDisplay;