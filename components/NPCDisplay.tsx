import React from 'react';
import { NPC, Relationship, PlayerProfile, CoreDataEntry } from '../types';
import NoiseText from './NoiseText';
import { useGate } from '../gate/GateContext';
import { t } from '../ui/textStore';

/** NPCDisplay 속성 */
interface NPCDisplayProps {
  npcs: NPC[];
  relationships?: Relationship[];
  playerProfile: PlayerProfile; // 플레이어 카드 판별용
  seenMilestones: string[];
  isRowanEasterEggActive?: boolean;
  liveCoreData?: CoreDataEntry[];
}

/**
 * [1] 조우 인물 카드 목록 (숨김 인물은 gate 플래그에 따라 노이즈 처리)
 *
 * 플레이어 필터링은 하지 않는다. 플레이어 카드가 필요하면 npcs 에 포함해서 전달할 것.
 */
const NPCDisplay: React.FC<NPCDisplayProps> = ({ npcs, relationships = [], playerProfile, seenMilestones, isRowanEasterEggActive = false, liveCoreData = [] }) => {
  const displayedNpcs = npcs;

  if (displayedNpcs.length === 0) return null;

  // 숨김 인물의 공개 범위는 서버가 결정
  const gate = useGate();

  return (
    <div className="flex flex-col gap-3 mt-6">
      <h3 className="orbitron text-[10px] text-pink-500 font-bold tracking-widest flex items-center gap-2">
        <span className="w-1.5 h-1.5 bg-pink-500 rounded-full animate-pulse"></span>{t('npc.encountered_entities')}
      </h3>
      <div className="space-y-3">
        {displayedNpcs.map((npc, idx) => {
          /** [2] 이름 비교용 정규화 (앞뒤 기호/공백, 괄호 표기, 내부 공백 제거) */
          const normalizeName = (name: string) => name.replace(/^[-*•_[\s]+|[-*•_\]\s]+$/g, '').replace(/\([^)]+\)/g, '').replace(/\s/g, '').trim();
          const coreEntry = npc.id ? liveCoreData.find(c => c.id === npc.id) : liveCoreData.find(c => normalizeName(c.name) === normalizeName(npc.name));
          
          const isNoa = !!npc.hiddenChar || !!npc.locked;
          const isPlayer = playerProfile && (npc.id === 'player' || normalizeName(npc.name) === normalizeName(playerProfile.name));
          
          // Rowan 이스터에그 활성 시에는 gate 잠금 대신 삭제 데이터 화면(노란 노이즈)으로 표시
          const isNameLocked = isNoa && !gate.noaName && !isRowanEasterEggActive;
          const isStatsLocked = isNoa && !gate.noaStats && !isRowanEasterEggActive;

          const noiseColor = (isRowanEasterEggActive && isNoa) ? 'yellow' : 'red';
          const finalIsNameLocked = isNameLocked || (isRowanEasterEggActive && isNoa);
          const finalIsStatsLocked = isStatsLocked || (isRowanEasterEggActive && isNoa);

          const displayName = <NoiseText text={coreEntry ? (coreEntry.displayName ?? coreEntry.name) : npc.name} isLocked={finalIsNameLocked && isRowanEasterEggActive} className={isNameLocked ? 'text-red-500' : ''} color={noiseColor} />;
          const displayTier = <NoiseText text={coreEntry ? coreEntry.tier : npc.tier} isLocked={finalIsStatsLocked} color={noiseColor} />;
          const displayStats = <NoiseText text={coreEntry ? `${coreEntry.age} / ${coreEntry.gender} / ${coreEntry.job}` : `${npc.age} / ${npc.gender} / ${npc.specialty}`} isLocked={finalIsStatsLocked} color={noiseColor} />;

          return (
            <div key={idx} className={`group p-3 border rounded-md relative overflow-hidden transition-all ${isRowanEasterEggActive && isNoa ? 'border-yellow-500/50 bg-yellow-950/20 shadow-[0_0_10px_rgba(252,238,10,0.2)]' : 'border-pink-900/30 bg-black/60 hover:border-pink-500/50'}`}>
              {/* 플레이어 표식 */}
              {isPlayer && (
                <div className="absolute top-0 left-0 px-2 py-0.5 bg-cyan-900/50 text-white text-[9px] orbitron font-bold border-r border-b border-cyan-900/30">{t('npc.player_unit')}
                </div>
              )}
              {/* 티어 배지 */}
              <div className={`absolute top-0 right-0 px-2 py-0.5 text-white text-[9px] orbitron font-bold border-l border-b ${isRowanEasterEggActive && isNoa ? 'bg-yellow-900/50 border-yellow-900/30' : 'bg-pink-900/50 border-pink-900/30'}`}>
                {displayTier}
              </div>

              <div className="flex justify-between items-start mb-2">
                <div>
                  <span className={`block text-sm font-bold transition-colors ${isRowanEasterEggActive && isNoa ? 'text-yellow-400' : 'text-white group-hover:text-pink-400'}`}>
                    {displayName}
                  </span>
                  <span className="text-[9px] text-gray-500 uppercase tracking-tighter">
                    {displayStats}
                  </span>
                </div>
              </div>

              {/* 스캔 라인 애니메이션 */}
              <div className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-10 transition-opacity">
                <div className="w-full h-px bg-pink-500 shadow-[0_0_5px_#ff0055] absolute top-0 animate-[scan_2s_linear_infinite]"></div>
              </div>
            </div>
          );
        })}
      </div>

      <style>{`
        @keyframes scan {
          from { top: 0; }
          to { top: 100%; }
        }
      `}</style>
    </div>
  );
};

export default NPCDisplay;