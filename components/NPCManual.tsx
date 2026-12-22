import React, { useState, useEffect } from 'react';
import { playSound } from '../audio';
import { Relationship, CoreDataEntry, PlayerProfile, NPC } from '../types';
import NoiseText from './NoiseText';
import { useGate, useCast } from '../gate/GateContext';
import GlitchText from './GlitchText';
import { t } from '../ui/textStore';

/** NPCManual 속성 */
interface NPCManualProps {
  coreData: CoreDataEntry[]; // 기본 인물과 커스텀 NPC 모두 포함
  isEasterEggActive?: boolean;
  isRowanEasterEggActive?: boolean;
  relationships: Relationship[];
  /** 외모 더보기: 갤러리에서 해당 인물의 상세(사진과 외형)를 연다 */
  onOpenLook?: (characterId: string) => void;
  isNeuralSynced?: boolean;
  playerProfile: PlayerProfile;
  npcs?: NPC[];
  npcMemory?: Record<string, string>;
  onPromoteNPC?: (npcName: string) => void;
  isCreatingNPC?: boolean;
  seenMilestones?: string[];
}

/** [1] 짧은 항목 표시 (라벨 위, 값 아래, 좌측 강조선) */
const Fact: React.FC<{ label: string; labelClass: string; className?: string; children: React.ReactNode }> = ({ label, labelClass, className = '', children }) => (
  <div className={`border-l-2 border-cyan-900/40 pl-3 min-w-0 ${className}`}>
    <span className={`text-[10px] orbitron block mb-0.5 tracking-tighter ${labelClass}`}>{label}</span>
    <div className="text-sm text-gray-200 leading-snug break-keep">{children}</div>
  </div>
);

/** [2] 긴 텍스트 한 줄 표시 (넓은 화면에서는 좌측 라벨, 우측 본문) */
const Passage: React.FC<{ label: string; labelClass: string; action?: React.ReactNode; children: React.ReactNode }> = ({ label, labelClass, action, children }) => (
  <div className="grid grid-cols-1 md:grid-cols-[8.5rem_1fr] gap-x-4 gap-y-1 py-3 border-b border-cyan-950">
    <span className={`text-[10px] orbitron tracking-tighter pt-0.5 flex items-center gap-2 ${labelClass}`}>{label}{action}</span>
    <p className="text-sm text-gray-300 leading-relaxed break-keep">{children}</p>
  </div>
);

/**
 * [3] 코어 DB 매뉴얼 (좌측 인물 목록, 우측 상세, 승급 후보 화면)
 *
 * 숨김 인물(Noa)의 각 항목은 서버가 준 gate 플래그가 열려 있을 때만 원문을 보여주고, 아니면 노이즈로 가린다.
 */
const NPCManual: React.FC<NPCManualProps> = ({ coreData, isEasterEggActive = false, isRowanEasterEggActive = false, relationships, isNeuralSynced = true, playerProfile, npcs = [], npcMemory = {}, onPromoteNPC, isCreatingNPC = false, seenMilestones = [], onOpenLook }) => {
  /** [4] 이름 비교용 정규화 (기호, 괄호 이후, 공백 제거) */
  const normalizeName = (name: string) => name.replace(/[*_]/g, '').split('(')[0].replace(/^[-*•\s]+/, '').replace(/\s/g, '').trim();
  // 기억은 키가 정확히 같으면 우선 쓰고, 없으면 괄호와 띄어쓰기만 다른 이름의 키에서 찾는다 (서버와 같은 기준)
  const memoryOf = (name: string): string | undefined =>
    npcMemory[name] ?? Object.entries(npcMemory).find(([key]) => normalizeName(key) === normalizeName(name))?.[1];

  // 엑스트라 NPC 제외 (Victor, Dana, Echo는 EXTRA_DB 탭에서만 표시)
  const { coreIds, extraIds, selfIsHidden, rowanEvaluations } = useCast();
  const extraNpcIds = new Set(extraIds);
  const mainCoreData = coreData.filter(c => !extraNpcIds.has(c.id));

  // 기본 선택은 첫 번째 코어 인물
  const initialSelectedId = mainCoreData.length > 0 ? mainCoreData[0].id : null;
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [showPromoteList, setShowPromoteList] = useState(false);

  useEffect(() => {
    // 선택한 인물이 목록에서 사라졌으면 첫 인물로 재선택 (승급 화면은 유지)
    if (!selectedId || (!mainCoreData.some(c => c.id === selectedId) && selectedId !== 'promote_view')) {
      setSelectedId(mainCoreData.length > 0 ? mainCoreData[0].id : null);
    }
  }, [mainCoreData, selectedId]);

  const selected = mainCoreData.find(c => c.id === selectedId) || (mainCoreData.length > 0 ? mainCoreData[0] : null);

  /** [5] 목록 항목 선택 (호버음 재생, 승급 화면 전환 여부 갱신) */
  const handleSelect = (id: string) => {
    playSound('hover');
    setSelectedId(id);
    setShowPromoteList(id === 'promote_view');
  };

  // 승급 후보: 기억(10자 초과) 또는 호감도(절댓값 10 초과)가 있는 NPC. 이미 코어 DB 에 있으면 배경 갱신 대상
  const eligibleNPCs = npcs.filter(npc => {
    const hasMemory = (memoryOf(npc.name)?.length ?? 0) > 10;
    const hasRelation = relationships.some(r => normalizeName(r.targetName) === normalizeName(npc.name) && Math.abs(r.affinity) > 10);
    return hasMemory || hasRelation;
  });

  if (!selected) {
    return <div className="text-center text-gray-500">{t('npc.k001')}</div>;
  }

  /** [6] 호칭 결정 (플레이어 본인이면 본인 표기, 치환 토큰 적용) */
  const getDynamicCallSign = (char: CoreDataEntry) => {
    // 플레이어 이름이 해당 인물과 같으면 본인 호칭 반환
    const normalizedPlayerName = playerProfile.name.trim();
    if (char.id === 'jules' && (normalizedPlayerName === 'Jules' || normalizedPlayerName === 'Jules')) return t('npc.callsign_self');
    if (char.id === 'wren' && (normalizedPlayerName === 'Wren' || normalizedPlayerName === 'Wren')) return t('npc.callsign_self');
    if (char.hiddenChar && selfIsHidden) return t('npc.callsign_self');
    if (char.id === 'rowan' && (normalizedPlayerName === 'Rowan' || normalizedPlayerName === 'Rowan')) return t('npc.callsign_rowan');

    if (!char.callSign) return null;
    let sign = char.callSign.replace(/{{PLAYER_NAME}}/g, playerProfile.name);

    if (char.id === 'jules') {
        const playerAge = parseInt(playerProfile.age.replace(/[^0-9]/g, '')) || 20;
        const julesAge = 24;
        if (playerAge < julesAge) {
            sign = sign.replace('{{JULES_CALLSIGN}}', t('npc.callsign_kid'));
        } else {
            sign = sign.replace('{{JULES_CALLSIGN}}', playerProfile.name);
        }
    }
    return sign;
  };

  const dynamicCallSign = getDynamicCallSign(selected);

  /** [7] 본문 내 플레이어 이름 토큰 치환 */
  const processDynamicContent = (text: string) => {
      return text.replace(/{{PLAYER_NAME}}/g, playerProfile.name);
  };

  const gate = useGate();   // 숨김 인물의 공개 범위는 서버가 결정
  const rowanAffinity = relationships.find(r => r.targetId === 'rowan')?.affinity || 0;
  const isTargetNoa = !!selected.hiddenChar || !!selected.locked;
  const isVictorDeceased = selected.id === 'rowan_lover' && seenMilestones.includes('victorDeceased');

  const displayJob = selected.job;
  const displayTier = (selected.tier || '???');
  const displayBackground = selected.background;

  // 기본 제공 코어 인물 여부 (사용자 생성 커스텀 제외)
  const isPredefinedCore = coreIds.includes(selected.id);

  // 항목별 잠금 여부는 gate 플래그 기준. Rowan 이스터에그 중 Noa는 노란 노이즈
  const isPlayerNoa = selfIsHidden;
  const isNameUnlocked = !isTargetNoa || gate.noaName;
  const isStatsUnlocked = !isTargetNoa || gate.noaStats;
  const isPersonalityUnlocked = !isTargetNoa || gate.noaPersonality;
  const isJobGearUnlocked = !isTargetNoa || gate.noaJobGear;
  const isOriginUnlocked = !isTargetNoa || gate.noaOrigin;
  const isFullUnlocked = !isTargetNoa || gate.noaFull;
  const noiseColor = (isTargetNoa && isRowanEasterEggActive) ? 'yellow' : 'red';

  const displayRelation = ((isEasterEggActive && selected.relation)
      ? selected.relation.replace('???', t('secret.noa.destiny'))
      : selected.relation);

  // 신경 동기화 전에는 커스텀 생성 NPC 의 관계 정보를 가림
  const isRelationMasked = !isNeuralSynced && selected.id.startsWith('custom_npc_');

  return (
    <div className="flex flex-col md:flex-row h-full gap-4 overflow-hidden">
      <div className="w-full md:w-48 flex flex-row md:flex-col gap-2 overflow-x-auto md:overflow-y-auto pb-2 md:pb-0 border-b md:border-b-0 md:border-r border-cyan-900/30 pr-0 md:pr-4 shrink-0">
        {mainCoreData.map(char => {
          const isCustom = char.id.startsWith('custom_npc_') || char.id.startsWith('custom_fallback_');
          const isPredefined = coreIds.includes(char.id);

          return (
            <button
              key={char.id}
              onClick={() => handleSelect(char.id)}
              className={`px-3 py-3 text-[11px] orbitron font-bold text-left transition-all border shrink-0 md:shrink ${
                selectedId === char.id
                  ? (isCustom 
                      ? 'bg-purple-900/40 border-purple-400 text-white shadow-[0_0_10px_#a855f744]'
                      : 'bg-cyan-900/40 border-cyan-400 text-white shadow-[0_0_10px_#00f3ff44]')
                  : (isCustom
                      ? 'bg-black/40 border-purple-900/20 text-purple-600 hover:text-purple-400 hover:border-purple-800'
                      : 'bg-black/40 border-cyan-900/20 text-gray-500 hover:text-cyan-400 hover:border-cyan-800')
              }`}
            >
              <NoiseText 
                text={char.displayName ?? char.name.split(' (')[0]} 
                isLocked={(!!char.hiddenChar || !!char.locked) && !gate.noaName && isRowanEasterEggActive} className={(!!char.hiddenChar || !!char.locked) && !gate.noaName ? 'text-red-500' : ''} 
                color={(!!char.hiddenChar && isRowanEasterEggActive) ? 'yellow' : 'red'}
              />
            </button>
          );
        })}
        
        {eligibleNPCs.length > 0 && (
          <button
            onClick={() => handleSelect('promote_view')}
            className={`px-3 py-3 text-[11px] orbitron font-bold text-left transition-all border shrink-0 md:shrink mt-auto ${
              selectedId === 'promote_view'
                ? 'bg-emerald-900/40 border-emerald-400 text-white shadow-[0_0_10px_#10b98144]'
                : 'bg-black/40 border-emerald-900/20 text-emerald-600 hover:text-emerald-400 hover:border-emerald-800'
            }`}
          >{t('npc.new_core_db')}
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 animate-fade-in">
        {showPromoteList ? (
          <div className="space-y-4">
            <h3 className="orbitron text-xl font-black text-emerald-400 tracking-tighter mb-4 border-b border-emerald-900/50 pb-2">{t('npc.promote_to_core_db_update')}
            </h3>
            <p className="text-sm text-gray-400 mb-6">{t('npc.k002')}
            </p>
            {eligibleNPCs.length === 0 ? (
              <div className="text-center text-gray-500 py-10">{t('npc.k003')}</div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {eligibleNPCs.map(npc => {
                  const isCore = coreData.some(c => normalizeName(c.name) === normalizeName(npc.name));
                  const memory = memoryOf(npc.name) || t('npc.no_memory');
                  const relation = relationships.find(r => normalizeName(r.targetName) === normalizeName(npc.name));
                  return (
                    <div key={npc.name} className={`bg-black/40 border p-4 rounded-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${isCore ? 'border-cyan-900/30' : 'border-emerald-900/30'}`}>
                      <div className="flex-1">
                        <h4 className={`font-bold orbitron text-lg ${isCore ? 'text-cyan-300' : 'text-emerald-300'}`}>{npc.name} {isCore && <span className="text-[10px] text-cyan-600 ml-2">{t('npc.k004')}</span>}</h4>
                        <div className={`text-xs mb-2 ${isCore ? 'text-cyan-600/70' : 'text-emerald-600/70'}`}>
                          {npc.specialty || t('npc.k006')}{t('npc.k005')} {relation?.affinity || 0}
                        </div>
                        <div className="bg-black/30 p-2 rounded border border-emerald-900/20 mt-1">
                          <p className="text-sm text-gray-400 line-clamp-2 italic">"{memory}"</p>
                        </div>
                      </div>
                      <button
                        onClick={() => onPromoteNPC && onPromoteNPC(npc.name)}
                        disabled={isCreatingNPC}
                        className={`px-4 py-2 bg-black/40 border transition-colors rounded orbitron text-xs font-bold whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${
                          isCore 
                            ? 'border-cyan-500/50 text-cyan-400 hover:bg-cyan-800/60 hover:text-white' 
                            : 'border-emerald-500/50 text-emerald-400 hover:bg-emerald-800/60 hover:text-white'
                        }`}
                      >
                        {isCreatingNPC ? t('npc.processing') : (isCore ? t('npc.update_background') : t('npc.generate_core_db'))}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="mb-6">
              <h3 className="orbitron text-2xl font-black text-white tracking-tighter mb-1">
                <NoiseText text={selected.displayName ?? selected.name} isLocked={!isNameUnlocked && isRowanEasterEggActive} className={!isNameUnlocked ? 'text-red-500' : ''} color={(isTargetNoa && isRowanEasterEggActive) ? 'yellow' : 'red'} />
                {selected.englishName && <span className="ml-2 text-xs font-normal text-gray-500 tracking-widest">· {selected.englishName}</span>}
                {selected.kanjiName && <span className="ml-2 text-xs font-normal text-gray-500 tracking-widest">· {selected.kanjiName}</span>}
              </h3>
              <div className="flex items-center gap-3">
            <span className="text-pink-500 font-bold orbitron text-xs">
              <NoiseText text={selected.title} isLocked={!isNameUnlocked} color={(isTargetNoa && isRowanEasterEggActive) ? 'yellow' : 'red'} />
            </span>
            <span className="w-1 h-1 bg-gray-700 rounded-full"></span>
            <span className="text-[10px] text-gray-500 uppercase tracking-widest">
              <NoiseText text={selected.origin} isLocked={!isOriginUnlocked} color={(isTargetNoa && isRowanEasterEggActive) ? 'yellow' : 'red'} />
            </span>
            {selected.id === 'rowan_lover' && gate.victorDeceased && (
              <>
                <span className="w-1 h-1 bg-gray-700 rounded-full"></span>
                <span className="text-[10px] text-red-600 font-bold orbitron animate-pulse">{t('npc.deceased')}</span>
              </>
            )}
          </div>
          {rowanEvaluations[selected.id] && (
            <div className="mt-2 text-[10px] text-red-600 font-bold animate-pulse whitespace-pre-wrap">
              {rowanEvaluations[selected.id]}
            </div>
          )}
        </div>

        {isVictorDeceased ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 border-2 border-red-600/50 bg-red-950/20 rounded-lg animate-pulse">
            <div className="text-red-500 mb-4">
              <svg viewBox="0 0 24 24" className="w-16 h-16" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h4 className="text-red-600 orbitron font-bold text-xl mb-4 tracking-widest">{t('npc.critical_data_corruption')}</h4>
            <div className="text-center space-y-4 max-w-md">
              <p className="text-red-400 font-mono text-sm leading-relaxed">{t('secret.rowan.k007')} <br/>{t('secret.rowan.k008')} <br/>{t('secret.rowan.k009')} {playerProfile.name}."
              </p>
              <div className="pt-4 border-t border-red-900/50">
                <p className="text-[10px] text-red-700 uppercase tracking-[0.3em]">{t('secret.rowan.k010')}</p>
              </div>
            </div>
          </div>
        ) : (
          <>
        {/* 짧은 항목 나란히 배치 */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 mb-5">
          <Fact label={t('npc.age_gender')} labelClass="text-cyan-600">
            <NoiseText text={`${selected.age} / ${selected.gender || '???'}`} isLocked={!isStatsUnlocked} color={noiseColor} />
            {selected.ageNote && isStatsUnlocked && <span className="block text-[11px] text-gray-500">{selected.ageNote}</span>}
          </Fact>
          <Fact label={t('npc.operational_tier')} labelClass="text-pink-600">
            <NoiseText text={displayTier} isLocked={!isStatsUnlocked} color={noiseColor} />
          </Fact>
          <Fact label={t('npc.job')} labelClass="text-cyan-600" className="col-span-2 lg:col-span-1">
            <NoiseText text={displayJob} isLocked={!isJobGearUnlocked} color={noiseColor} />
          </Fact>
          {displayRelation && (
            <Fact label={t('npc.relationships')} labelClass="text-yellow-600" className="col-span-2">
              <span className={(selected.id === 'alex' || selected.hiddenChar) && isEasterEggActive ? 'text-[#00ff9d] font-bold animate-pulse' : ''}>
                <GlitchText text={processDynamicContent(displayRelation)} isLocked={!isFullUnlocked || isRelationMasked} color={noiseColor} />
              </span>
            </Fact>
          )}
          {selected.callSign && (
            <Fact label={t('npc.call_sign')} labelClass="text-orange-500" className="col-span-2 lg:col-span-1">
              <GlitchText text={dynamicCallSign} isLocked={!isNameUnlocked || isRelationMasked} color={noiseColor} />
            </Fact>
          )}
          {selected.gear && (
            <Fact label={t('npc.core_equipment')} labelClass="text-red-600" className="col-span-2 lg:col-span-3">
              <NoiseText text={selected.gear} isLocked={!isJobGearUnlocked} color={noiseColor} />
            </Fact>
          )}
        </div>

        {/* 긴 텍스트 두 개, 배경 바로 위 */}
        <div className="mb-5 border-t border-cyan-950">
          <Passage label={t('npc.appearance')} labelClass="text-cyan-600"
            action={onOpenLook && isPersonalityUnlocked ? <button type="button" onClick={() => onOpenLook(selected.id)} className="px-1.5 py-px text-[9px] orbitron tracking-wider border border-cyan-700/60 text-cyan-400 hover:bg-cyan-500/10 rounded-sm">{t('npc.look_more')}</button> : undefined}>
            <GlitchText text={selected.appearance} isLocked={!isPersonalityUnlocked} color={noiseColor} />
          </Passage>
          {selected.personality && (
            <Passage label={t('npc.personality')} labelClass="text-purple-600">
              <GlitchText text={processDynamicContent(selected.personality)} isLocked={!isPersonalityUnlocked} color={noiseColor} />
            </Passage>
          )}
        </div>

        <div className="bg-black/60 border border-cyan-900/30 p-4 rounded-md">
          <label className="text-[10px] text-cyan-500 orbitron block mb-3 tracking-[0.2em] border-b border-cyan-950 pb-1">{t('npc.deep_file_access_background')}</label>
          <div className="text-sm text-gray-300 leading-relaxed whitespace-pre-wrap font-mono">
            {(isTargetNoa && isRowanEasterEggActive) ? (
                <div dangerouslySetInnerHTML={{ __html: processDynamicContent(displayBackground) }} />
            ) : isTargetNoa && !isOriginUnlocked ? (
                <NoiseText text={processDynamicContent(displayBackground)} isLocked={true} color="red" />
            ) : isTargetNoa && !isFullUnlocked ? (
                <>
                    {processDynamicContent(displayBackground).slice(0, 150)}
                    <NoiseText text={processDynamicContent(displayBackground).slice(150)} isLocked={true} color="red" />
                </>
            ) : (
                processDynamicContent(displayBackground).split('\n\n').map((para, i) => (
                    <p key={i} className="mb-4 last:mb-0"><GlitchText text={para} isLocked={false} color={noiseColor} html /></p>
                ))
            )}
          </div>
        </div>
        </>
        )}
      </>
      )}
      </div>
    </div>
  );
};

export default NPCManual;