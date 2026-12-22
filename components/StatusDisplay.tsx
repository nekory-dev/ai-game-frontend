import React from 'react';
import { GameStatus, PlayerProfile, NPC, CoreDataEntry } from '../types';
import NPCDisplay from './NPCDisplay';
import { useCast } from '../gate/GateContext';
import { t } from '../ui/textStore';

/** StatusDisplay 속성 */
interface StatusDisplayProps {
  status: GameStatus;
  playerProfile: PlayerProfile;
  seenMilestones: string[];
  liveCoreData?: CoreDataEntry[];
  isRowanEasterEggActive?: boolean;
}

/**
 * [1] 상태 패널 (생존 수치, 바이탈, 부상/위협, 조우 인물 목록)
 *
 * 조우 인물은 플레이어, 핵심/커스텀 인물, 나머지(이름순) 순으로 정렬해 NPCDisplay 에 전달한다.
 */
const StatusDisplay: React.FC<StatusDisplayProps> = ({ status, playerProfile, seenMilestones, liveCoreData = [], isRowanEasterEggActive = false }) => {
  /** [2] 수치별 막대 색상 클래스 반환 (70 초과 시안, 30 초과 노랑, 이하 경고 점멸) */
  const getBarColor = (val: number) => {
    if (val > 70) return 'bg-cyan-500';
    if (val > 30) return 'bg-yellow-500';
    return 'bg-red-600 animate-pulse';
  };

  const displayTier = status.tier === 0 ? "???" : `T${status.tier}`;
  
  /** [3] 이름 비교용 정규화 (앞뒤 기호/공백, 괄호 표기, 내부 공백 제거) */
  const normalizeName = (name: string) => name.replace(/^[-*•_[\s]+|[-*•_\]\s]+$/g, '').replace(/\([^)]+\)/g, '').replace(/\s/g, '').trim();

  const encounteredNpcs: NPC[] = [];
  const { coreIds: coreCharacterIds, nameToId: NAME_TO_ID_MAP } = useCast();
  const addedNpcs = new Set<string>(); // encounteredNpcs 중복 방지
  const playerNormalizedName = normalizeName(playerProfile.name);
  
  // 1. 플레이어 캐릭터를 맨 앞에 추가
  const playerNpcInStatus = status.npcs.find(npc => normalizeName(npc.name) === playerNormalizedName);
  if (playerNpcInStatus) {
    encounteredNpcs.push(playerNpcInStatus);
    addedNpcs.add(playerNormalizedName);
  }

  // 2. status.npcs 의 나머지 인물 추가
  const noaAffinity = status.relationships.find(r => r.hiddenChar)?.affinity ?? 0;

  let hiddenAdded = false;   // 숨김 인물이 이미 장면에 있음 (이름 미공개 상태로)
  status.npcs.forEach(npc => {
    const normNpcName = normalizeName(npc.name);
    if (normNpcName === playerNormalizedName) return; // 플레이어는 이미 추가됨

    // 사망 인물은 현재 장면 목록에서 제외
    if (npc.dead) return;

    // "???" 인물은 Noa 호감도가 150 미만이면 Noa로 간주
    if (npc.name === '???' && noaAffinity < 150) {
        hiddenAdded = true;
    }
    
    if (!addedNpcs.has(normNpcName)) {
      encounteredNpcs.push(npc);
      addedNpcs.add(normNpcName);
    }
  });

  // 3. 실제 등장한 인물(status.npcs)만 목록에 올린다. 예외: Rowan 이스터에그 활성 중에는 Noa 슬롯(삭제 데이터)이
  // 화면의 일부이므로 장면에 없어도 추가.
  const specialEntries = isRowanEasterEggActive ? liveCoreData.filter(c => c.hiddenChar) : [];
  specialEntries.forEach(coreEntry => {
    {
      const normName = normalizeName(coreEntry.name);
      if (!addedNpcs.has(normName) && !hiddenAdded) {
        const fallbackNPC: NPC = {
          id: coreEntry.id,
          name: coreEntry.name.split(' (')[0], // 영문 병기 이름 제거
          age: coreEntry.age,
          gender: coreEntry.gender,
          tier: coreEntry.tier,
          specialty: coreEntry.job,
          status: t('status.unknown'),
          action: t('status.idle')
        };
        
        encounteredNpcs.push(fallbackNPC);
        addedNpcs.add(normName);
      }
    }
  });

  // 정렬: 플레이어, 핵심/커스텀 인물, 나머지(이름순)
  encounteredNpcs.sort((a, b) => {
    const normA = normalizeName(a.name);
    const normB = normalizeName(b.name);

    const isPlayerA = normA === playerNormalizedName;
    const isPlayerB = normB === playerNormalizedName;
    const isACoreOrCustom = liveCoreData.some(c => normalizeName(c.name) === normA && (coreCharacterIds.includes(c.id) || c.id?.startsWith('custom_')));
    const isBCoreOrCustom = liveCoreData.some(c => normalizeName(c.name) === normB && (coreCharacterIds.includes(c.id) || c.id?.startsWith('custom_')));

    if (isPlayerA && !isPlayerB) return -1;
    if (!isPlayerA && isPlayerB) return 1;
    if (isACoreOrCustom && !isBCoreOrCustom) return -1;
    if (!isACoreOrCustom && isBCoreOrCustom) return 1;
    return a.name.localeCompare(b.name);
  });

  return (
    <div className="flex flex-col h-full orbitron text-xs space-y-6">
      {/* 신경 링크 상태 */}
      <div className="p-4 border border-cyan-900/50 bg-black/40 backdrop-blur-md rounded-lg">
        <div className="flex justify-between items-center border-b border-cyan-900 pb-2 mb-4">
          <span className="neon-text-cyan font-bold tracking-widest">{t('status.neural_link_active')}</span>
          <span className="text-gray-500 text-[9px]">{t('status.ver_2_1_4_r')}</span>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div>
            <label className="text-gray-600 block mb-1 text-[9px] tracking-widest">{t('status.unit_tier')}</label>
            <div className="text-xl text-white font-black">{displayTier}</div>
          </div>
          <div>
            <label className="text-gray-600 block mb-1 text-[9px] tracking-widest">{t('status.survival')}</label>
            <div className="text-xl text-pink-500 font-black">{status.survivalChance}%</div>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex justify-between mb-1.5">
              <span className="text-gray-400 tracking-tighter">{t('status.vitality_core')}</span>
              <span className={status.vitality < 30 ? 'text-red-500 animate-pulse' : 'text-cyan-400 font-bold'}>{status.vitality}%</span>
            </div>
            <div className="w-full bg-gray-900 h-2 rounded-full overflow-hidden border border-white/5">
              <div className={`h-full ${getBarColor(status.vitality)} transition-all duration-700`} style={{ width: `${status.vitality}%` }}></div>
            </div>
          </div>

          <div>
            <div className="flex justify-between mb-1.5">
              <span className="text-gray-400 tracking-tighter">{t('status.neural_stability')}</span>
              <span className="text-pink-400 font-bold">{status.neuralStability}%</span>
            </div>
            <div className="w-full bg-gray-900 h-2 rounded-full overflow-hidden border border-white/5">
              <div className={`h-full bg-pink-500 transition-all duration-700 shadow-[0_0_10px_#ec4899]`} style={{ width: `${status.neuralStability}%` }}></div>
            </div>
          </div>
        </div>
        
        {status.cyberware && (
          <div className="mt-6 pt-4 border-t border-cyan-900/30">
            <span className="text-cyan-400 block text-[9px] font-bold mb-1 tracking-widest flex items-center gap-2">{t('status.cyberware_system')}
            </span>
            <div className="text-orange-700/90 text-xs font-mono pl-2 border-l-2 border-orange-700/50">
              {status.cyberware}
            </div>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-cyan-900/30 space-y-4">
          <div>
            <span className="text-cyan-600 block text-[9px] font-bold mb-1 tracking-widest">{t('status.injury_report')}</span>
            <p className="text-gray-300 text-[11px] leading-relaxed font-mono">{status.injuries}</p>
          </div>
          <div>
            <span className="text-yellow-600 block text-[9px] font-bold mb-1 tracking-widest">{t('status.threat_level')}</span>
            <p className="text-gray-100 font-mono text-xs">{status.threatLevel}</p>
          </div>
        </div>
      </div>

      <NPCDisplay npcs={encounteredNpcs} relationships={status.relationships} playerProfile={playerProfile} seenMilestones={seenMilestones} isRowanEasterEggActive={isRowanEasterEggActive} liveCoreData={liveCoreData} />
    </div>
  );
};

export default StatusDisplay;