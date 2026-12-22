
import React from 'react';
import { Relationship, PlayerProfile, NPC } from '../types';
import NoiseText from './NoiseText';
import { useGate } from '../gate/GateContext';
import { Mail } from 'lucide-react';
import { playSound } from '../audio';
import { t } from '../ui/textStore';

/** [1] Rowan 비밀 메일 아이콘 (클릭 시 암호화 메시지 팝업 토글) */
const RowanSecretMail: React.FC = () => {
  const [isOpen, setIsOpen] = React.useState(false);
  
  return (
    <div className="inline-block relative ml-2">
      <button 
        onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); playSound('click'); }}
        className="text-[#fcee0a] hover:text-white animate-bounce transition-colors cursor-pointer"
        title={t('secret.mail.relation_incoming_encrypted_mail')}
      >
        <Mail size={12} strokeWidth={3} />
      </button>
      
      {isOpen && (
        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 z-[100] bg-black/95 border border-[#fcee0a] p-3 rounded-md shadow-[0_0_25px_#fcee0a66] w-[240px] animate-fade-in pointer-events-auto">
          <div className="text-[#fcee0a] text-[10px] font-black orbitron mb-1 border-b border-[#fcee0a]/30 pb-1 flex justify-between">
            <span>{t('secret.mail.relation_secret_link_rowan')}</span>
            <span className="text-[8px] animate-pulse">{t('secret.mail.relation_encrypted')}</span>
          </div>
          <div className="text-gray-200 text-[11px] font-mono leading-relaxed italic">{t('secret.mail.relation_k001')}
          </div>
        </div>
      )}
    </div>
  );
};

interface RelationshipDisplayProps {
  relationships: Relationship[];
  playerProfile: PlayerProfile;
  npcs: NPC[];
  isRowanEasterEggActive?: boolean;
}

/** [2] 호감도 목록 (중복 제거, 표시 대상 필터링, 호감도 단계별 라벨/게이지, 숨겨진 인물 노이즈 처리) */
const RelationshipDisplay: React.FC<RelationshipDisplayProps> = ({ relationships, playerProfile, npcs, isRowanEasterEggActive = false }) => {
  const gate = useGate();   // 숨겨진 인물의 공개 범위는 서버가 결정
  /** [3] 이름 비교용 정규화 (앞뒤 기호/공백, 괄호 부가 표기, 내부 공백 제거) */
  const normalizeName = (name: string) => name.replace(/^[-*•_[\s]+|[-*•_\]\s]+$/g, '').replace(/\([^)]+\)/g, '').replace(/\s/g, '').trim();
  
  // 코어 캐릭터 ID 목록
  const coreCharacterIds = ['alex', 'rowan', 'jules', 'wren'];

  /**
   * [4] 정규화한 targetName 기준 중복 제거
   *
   * NPC 승격으로 ID 가 바뀌어도 중복 표시 방지, 같은 이름이면 실제 ID 를 가진 항목 우선.
   */
  const uniqueRelationships = React.useMemo(() => {
    const map = new Map<string, Relationship>();

    relationships.forEach(rel => {
      const nameKey = normalizeName(rel.targetName);
      const existing = map.get(nameKey);

      /** [5] 실제 ID 여부 판정 (이름과 같거나 placeholder 값이거나 공백 포함이면 아님) */
      const isRealId = (id?: string) => id &&
        !['unknown', 'error', 'null', 'none', nameKey.toLowerCase()].includes(id.toLowerCase()) &&
        !id.includes(' ');

      if (!existing || (!isRealId(existing.targetId) && isRealId(rel.targetId))) {
        map.set(nameKey, rel);
      }
    });
    
    return Array.from(map.values());
  }, [relationships]);

  /** [6] 표시 대상 필터링 (본인 제외, 코어/숨겨진 인물이거나 현재 장면 NPC 목록에 있는 인물만) */
  const visibleRelationships = uniqueRelationships.filter(rel => {
    // 1. 주인공 본인은 호감도 목록에서 제외
    if (playerProfile && normalizeName(rel.targetName) === normalizeName(playerProfile.name)) {
      return false;
    }
    
    // 2. 코어 캐릭터인지 확인
    const isCoreCharacter = coreCharacterIds.includes(rel.targetId) || !!rel.hiddenChar;

    // 3. 현재 장면에 스캔된 인물인지 확인
    const npc = npcs?.find(npc => normalizeName(npc.name) === normalizeName(rel.targetName));
    const isInMasterList = !!npc;
    const isDead = npc?.dead === true;

    // 코어 캐릭터이거나 마스터 목록에 있으면 표시 (사망자도 일단 목록에는 유지하되 아래에서 시각적 처리)
    return isCoreCharacter || isInMasterList;
  });


  if (visibleRelationships.length === 0) return (
    <div className="text-center py-10 text-gray-600 font-mono text-xs italic">{t('relation.k002')}
    </div>
  );

  /** [7] 호감도 구간별 관계 라벨 색상 클래스 */
  const getTypeColor = (affinity: number) => {
    if (affinity <= -500) return 'text-red-600 animate-pulse';
    if (affinity < 0) return 'text-red-400';
    if (affinity === 0) return 'text-gray-500';
    if (affinity < 300) return 'text-cyan-400';
    if (affinity < 700) return 'text-pink-500';
    if (affinity < 1000) return 'text-fuchsia-400';
    return 'text-[#00ff9d] animate-pulse';
  };

  /** [8] 호감도 수치 텍스트 색상 클래스 (100 단위 구간) */
  const getAffinityTextColor = (affinity: number) => {
    if (affinity <= -500) return 'text-red-600 font-bold drop-shadow-[0_0_8px_rgba(255,0,0,0.8)] animate-pulse'; 
    if (affinity < 0) return 'text-red-400 font-bold drop-shadow-[0_0_5px_rgba(255,0,0,0.3)]'; 
    if (affinity === 0) return 'text-gray-500';
    if (affinity <= 100) return 'text-cyan-400';
    if (affinity <= 200) return 'text-blue-400';
    if (affinity <= 300) return 'text-green-400';
    if (affinity <= 400) return 'text-yellow-400';
    if (affinity <= 500) return 'text-orange-400';
    if (affinity <= 600) return 'text-red-400';
    if (affinity <= 700) return 'text-pink-400';
    if (affinity <= 800) return 'text-purple-400';
    if (affinity <= 900) return 'text-fuchsia-400 animate-pulse';
    return 'text-[#00ff9d] font-black animate-pulse drop-shadow-[0_0_8px_rgba(0,255,157,0.8)]';
  };

  /** [9] 호감도 구간별 관계 라벨 (경멸부터 운명까지) */
  const getAffinityLabel = (affinity: number) => {
    // -1000 이하부터 -100 이하까지 10단계(이하 기준), 이후 100 미만부터 1000 미만까지 10단계, 그 위는 마지막 단계. 단계별 문구는 서버(relation.affinity_NN)
    let bucket = [-1000, -900, -800, -700, -600, -500, -400, -300, -200, -100].findIndex(edge => affinity <= edge);
    if (bucket === -1) {
      const up = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000].findIndex(edge => affinity < edge);
      bucket = up === -1 ? 20 : 10 + up;
    }
    return t(`relation.affinity_${String(bucket).padStart(2, '0')}`);
  };

  /**
   * [10] 호감도 단계 게이지 렌더링
   *
   * 100 단위로 단계를 나눠 바탕색은 이전 단계, 채움색은 현재 단계 색상 사용.
   * 절댓값 1000 이상이면 게이지를 가득 채우고 강조 효과 추가.
   */
  const renderTieredBar = (affinity: number) => {
    let baseColor = 'bg-gray-900';
    let overlayColor = 'bg-cyan-500';
    let overlayWidth = 0;

    if (affinity < 0) {
      const level = Math.floor(Math.abs(affinity) / 100);
      const progress = Math.abs(affinity) % 100;
      overlayWidth = level >= 10 ? 100 : progress;

      const colors = [
        'bg-red-900',
        'bg-red-800',
        'bg-red-700',
        'bg-red-600',
        'bg-red-500',
        'bg-orange-600',
        'bg-orange-700',
        'bg-amber-800',
        'bg-amber-900',
        'bg-black'
      ];
      baseColor = level > 0 ? colors[Math.min(level - 1, colors.length - 1)] : 'bg-gray-900';
      overlayColor = colors[Math.min(level, colors.length - 1)];
      
      if (affinity <= -1000) {
        overlayColor = 'bg-red-600 animate-pulse shadow-[0_0_15px_#dc2626]';
      }
    } else {
      // 100 단위 단계 색상과 게이지 폭 계산
      const level = Math.floor(affinity / 100);
      const progress = affinity % 100;
      overlayWidth = level >= 10 ? 100 : progress; // 1000 이상이면 꽉 참

      const colors = [
        'bg-cyan-500',   // 0-100
        'bg-blue-500',   // 100-200
        'bg-green-500',  // 200-300
        'bg-yellow-500', // 300-400
        'bg-orange-500', // 400-500
        'bg-red-500',    // 500-600
        'bg-pink-500',   // 600-700
        'bg-purple-500', // 700-800
        'bg-fuchsia-500',// 800-900
        'bg-[#00ff9d]'   // 900-1000+
      ];

      baseColor = level > 0 ? colors[Math.min(level - 1, colors.length - 1)] : 'bg-gray-900';
      overlayColor = colors[Math.min(level, colors.length - 1)];
      
      // 1000 이상이면 펄스/글로우 효과
      if (affinity >= 1000) {
        overlayColor = 'bg-violet-500 animate-pulse shadow-[0_0_15px_#8b5cf6]';
      }
    }

    return (
      <div className="w-full h-2 rounded-full overflow-hidden border border-white/5 relative bg-black shadow-[inset_0_0_5px_rgba(1,1,1,0.5)]">
        <div className={`absolute inset-0 ${baseColor} transition-colors duration-1000`}></div>
        <div 
          className={`h-full ${overlayColor} transition-all duration-1000 ease-out relative z-10`} 
          style={{ width: `${overlayWidth}%` }}
        >
          {Math.abs(affinity) >= 1000 && (
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent animate-scan-fast mix-blend-overlay"></div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4 mt-4">
      <h3 className="orbitron text-[10px] text-pink-500 font-bold tracking-widest flex items-center gap-2">
        <span className="w-1.5 h-1.5 bg-pink-500 rounded-full animate-pulse"></span>{t('relation.social_bond_matrix')}
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleRelationships.map((rel, idx) => {
          const npc = npcs?.find(n => normalizeName(n.name) === normalizeName(rel.targetName));
          const isDead = npc?.dead === true;
          const isNoa = !!rel.locked || !!rel.hiddenChar;
          const isNameLocked = isNoa && (!gate.noaName || isRowanEasterEggActive);
          const isDataLocked = isNoa && !gate.noaStats && !isRowanEasterEggActive;
          const noiseColor = (isNoa && isRowanEasterEggActive) ? 'yellow' : 'red';

          const isExtreme = Math.abs(rel.affinity) >= 800;
          const extremeClass = isExtreme ? (rel.affinity >= 800 ? 'animate-glitch-positive border-fuchsia-500/50 shadow-[0_0_15px_rgba(217,70,239,0.3)]' : 'animate-glitch-negative border-red-600/50 shadow-[0_0_15px_rgba(220,38,38,0.4)]') : '';

          return (
            <div key={idx} className={`bg-black/40 border p-3 rounded group transition-all overflow-hidden relative ${isDead ? 'border-red-950 opacity-60 grayscale-[0.5]' : (rel.affinity < 0 ? 'border-red-950 shadow-[inset_0_0_20px_rgba(255,0,0,0.05)] hover:border-pink-900/50' : 'border-gray-800 hover:border-pink-900/50')} ${extremeClass}`}>
              {isExtreme && (
                <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-white/5 to-transparent animate-scan-vertical mix-blend-overlay"></div>
              )}
              {isDead && (
                <div className="absolute inset-0 bg-red-950/5 pointer-events-none z-0"></div>
              )}
              <div className="flex justify-between items-center mb-2 relative z-10">
                <span className={`text-sm font-bold transition-colors flex items-center gap-1 ${isDead ? 'text-red-600 line-through' : (rel.affinity < 0 ? 'text-red-100 group-hover:text-red-400' : 'text-white group-hover:text-pink-400')}`}>
                    <NoiseText text={rel.targetName} isLocked={isNameLocked && isRowanEasterEggActive} className={isNameLocked && !isRowanEasterEggActive ? 'text-red-500' : ''} color={noiseColor} />
                    {isDead && (
                      <span className="text-[7px] orbitron font-black text-red-600 no-underline ml-1 border border-red-600/50 px-1 py-0 shadow-[0_0_5px_rgba(220,38,38,0.3)] bg-black/40 leading-tight">{t('relation.deceased')}</span>
                    )}
                    {!isDead && rel.affinity < 0 && <span className="ml-2 text-[8px] opacity-70">💀</span>}
                    {isRowanEasterEggActive && isNoa && <RowanSecretMail />}
                </span>
                <span className={`text-[10px] orbitron font-bold ${getTypeColor(rel.affinity)}`}>
                  <NoiseText text={getAffinityLabel(rel.affinity)} isLocked={isDataLocked} color={noiseColor} />
                </span>
              </div>
              
              <div className="space-y-1.5">
                <div className="flex justify-between text-[9px] font-mono">
                  <span className="text-gray-500 uppercase tracking-tighter">{rel.affinity < 0 ? t('relation.hostility_level') : t('relation.affinity_link')}</span>
                  <span className={`font-bold ${getAffinityTextColor(rel.affinity)} flex items-center`}>
                    <NoiseText text={`${rel.affinity}`} isLocked={isDataLocked} color={noiseColor} />
                    {rel.targetId === 'rowan' && rel.affinity === 299 && <RowanSecretMail />}
                  </span>
                </div>
                {renderTieredBar(rel.affinity)}
              </div>
            </div>
          );
        })}
      </div>
      <style>{`
        @keyframes scan-fast { 0% { left: -100%; } 100% { left: 100%; } }
        .animate-scan-fast { animation: scan-fast 0.6s linear infinite; }
        @keyframes scan-vertical { 0% { top: -100%; } 100% { top: 100%; } }
        .animate-scan-vertical { animation: scan-vertical 2s linear infinite; }
        @keyframes glitch-positive {
          0%, 95% { transform: translate(0); filter: drop-shadow(0 0 0 rgba(217,70,239,0)); }
          96% { transform: translate(-2px, 1px); filter: drop-shadow(2px 0 0 rgba(217,70,239,0.8)); }
          97% { transform: translate(2px, -1px); filter: drop-shadow(-2px 0 0 rgba(0,255,157,0.8)); }
          98% { transform: translate(-1px, 2px); filter: drop-shadow(2px 0 0 rgba(217,70,239,0.8)); }
          99% { transform: translate(1px, -2px); filter: drop-shadow(-2px 0 0 rgba(0,255,157,0.8)); }
          100% { transform: translate(0); filter: drop-shadow(0 0 0 rgba(217,70,239,0)); }
        }
        @keyframes glitch-negative {
          0%, 95% { transform: translate(0); filter: drop-shadow(0 0 0 rgba(220,38,38,0)); }
          96% { transform: translate(-3px, 2px); filter: drop-shadow(3px 0 0 rgba(220,38,38,0.9)); }
          97% { transform: translate(3px, -2px); filter: drop-shadow(-3px 0 0 rgba(0,0,0,0.9)); }
          98% { transform: translate(-2px, 3px); filter: drop-shadow(3px 0 0 rgba(220,38,38,0.9)); }
          99% { transform: translate(2px, -3px); filter: drop-shadow(-3px 0 0 rgba(0,0,0,0.9)); }
          100% { transform: translate(0); filter: drop-shadow(0 0 0 rgba(220,38,38,0)); }
        }
        .animate-glitch-positive { animation: glitch-positive 4s infinite; }
        .animate-glitch-negative { animation: glitch-negative 3s infinite; }
      `}</style>
    </div>
  );
};

export default RelationshipDisplay;
