import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { Relationship } from '../types';
import { ExtraNpcView } from '../api/gameApi';
import { playSound } from '../audio';
import GlitchText from './GlitchText';
import { t } from '../ui/textStore';

/** ExtraNPCManual 속성 */
interface ExtraNPCManualProps {
  extraNpcs: ExtraNpcView[];   // 서버가 공개 범위를 걸러 확정한 목록 (화면에서 추가 필터링 금지)
  relationships: Relationship[];
  /** 외모 더보기: 갤러리에서 해당 인물의 상세(사진과 외형)를 연다 */
  onOpenLook?: (characterId: string) => void;
}

/**
 * [1] 엑스트라 NPC 매뉴얼 (좌측 목록 + 상세 패널)
 *
 * 서버가 준 view 를 그대로 표시한다. echo 잠금 해제 여부와 사망 여부도 서버 값을 따른다.
 */
const ExtraNPCManual: React.FC<ExtraNPCManualProps> = ({ extraNpcs, relationships, onOpenLook }) => {
  const visibleNPCs = extraNpcs;

  const [selectedId, setSelectedId] = useState<string | null>(visibleNPCs[0]?.id || null);

  const selected = visibleNPCs.find(n => n.id === selectedId) || visibleNPCs[0];
  
  const echoAffinity = relationships.find(r => r.targetId === 'echo')?.affinity || 0;
  const isEchoUnlock = !!selected?.echo?.unlocked;
  const isVictorDeceased = !!selected?.deceased;
  const displayJob = selected?.displayJob;
  const displayTier = selected?.displayTier;

  /** [2] NPC 선택 (호버음 재생 후 선택 id 갱신) */
  const handleSelect = (id: string) => {
    playSound('hover');
    setSelectedId(id);
  };

  if (!selected) return <div className="text-center text-gray-500 py-10">{t('extra.k001')}</div>;

  return (
    <div className="flex flex-col md:flex-row h-full gap-4 overflow-hidden">
      {/* 사이드바: NPC 목록 */}
      <div className="w-full md:w-48 flex flex-row md:flex-col gap-2 overflow-x-auto md:overflow-y-auto pb-2 md:pb-0 border-b md:border-b-0 md:border-r border-orange-900/30 pr-0 md:pr-4 shrink-0">
        {visibleNPCs.map(npc => {
          const isDead = npc.deceased;
          return (
            <button
              key={npc.id}
              onClick={() => handleSelect(npc.id)}
              className={`px-3 py-3 text-[11px] orbitron font-bold text-left transition-all border shrink-0 md:shrink flex items-center justify-between ${
                selectedId === npc.id
                  ? 'bg-orange-900/40 border-orange-400 text-white shadow-[0_0_10px_#fb923c44]'
                  : 'bg-black/40 border-orange-900/20 text-gray-500 hover:text-orange-400 hover:border-orange-800'
              }`}
            >
              <span>{npc.displayName ?? npc.name.split(' (')[0]}</span>
              {isDead && <span className="text-[9px] text-red-500 font-mono font-bold">{t('extra.k002')}</span>}
            </button>
          );
        })}
      </div>

      {/* 선택 NPC 상세 */}
      <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 animate-fade-in">
        <div className="mb-6">
          <h3 className="orbitron text-2xl font-black text-white tracking-tighter mb-1">
            {selected.displayName ?? selected.name}
            {selected.englishName && <span className="ml-2 text-xs font-normal text-gray-500 tracking-widest">· {selected.englishName}</span>}
          </h3>
          <div className="flex items-center gap-3">
            {isVictorDeceased ? (
              <span className="text-red-500 font-bold orbitron text-xs flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping"></span>{t('extra.k003')}
              </span>
            ) : (
              <span className="text-orange-500 font-bold orbitron text-xs">{t('extra.extra_personnel')}</span>
            )}
            <span className="w-1 h-1 bg-gray-700 rounded-full"></span>
            <span className="text-[10px] text-gray-500 uppercase tracking-widest">{displayJob}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-orange-600 orbitron block mb-0.5 tracking-tighter">{t('npc.age_gender')}</label>
                <p className="text-sm text-gray-300">{selected.age} / {selected.gender}</p>
                {selected.ageNote && <p className="text-[11px] text-gray-500">{selected.ageNote}</p>}
              </div>
              <div>
                <label className="text-[10px] text-orange-600 orbitron block mb-0.5 tracking-tighter">{t('extra.tier')}</label>
                <p className="text-sm text-gray-300">{displayTier}</p>
              </div>
            </div>
            <div>
              <label className="text-[10px] text-orange-600 orbitron block mb-0.5 tracking-tighter">{t('extra.cyberware')}</label>
              <p className="text-sm text-gray-300 leading-tight">{selected.cyberware}</p>
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <label className="text-[10px] text-orange-600 orbitron tracking-tighter">{t('npc.appearance')}</label>
              {onOpenLook && <button type="button" onClick={() => onOpenLook(selected.id)} className="px-1.5 py-px text-[9px] orbitron tracking-wider border border-cyan-700/60 text-cyan-400 hover:bg-cyan-500/10 rounded-sm">{t('npc.look_more')}</button>}
            </div>
            <p className="text-sm text-gray-400 leading-tight"><GlitchText text={selected.appearance} isLocked={false} /></p>
          </div>
        </div>

        <div className="bg-black/60 border border-orange-900/30 p-4 rounded-md relative min-h-[200px] overflow-hidden">
          <label className="text-[10px] text-orange-500 orbitron block mb-3 tracking-[0.2em] border-b border-orange-950 pb-1">{t('extra.background_log')}</label>
          
          <div className="space-y-4">
            <p className="text-sm text-gray-300 leading-relaxed font-mono whitespace-pre-wrap">
              <GlitchText text={selected.background} isLocked={false} />
            </p>

            {selected.echo && !isEchoUnlock && (
              <div className="mt-6 border-t border-red-900/50 pt-6 relative group">
                <div className="absolute inset-0 bg-red-950/10 pointer-events-none" />
                <div className="flex flex-col items-center justify-center p-4 space-y-3">
                  {selected.echo?.hesitation && (
                    <div className="w-full mb-6 p-4 bg-orange-950/20 border border-orange-500/40 rounded-lg flex items-start gap-4 animate-pulse relative overflow-hidden group">
                      <div className="absolute inset-0 bg-gradient-to-r from-orange-500/5 to-transparent skew-x-[-20deg] group-hover:animate-scan"></div>
                      <div className="shrink-0 mt-1">
                        <div className="w-3 h-3 bg-orange-500 rounded-full shadow-[0_0_12px_#f97316] animate-ping" />
                      </div>
                      <div className="flex-1">
                        <div className="text-xs orbitron font-black text-orange-400 mb-2 tracking-[0.2em] flex items-center gap-2">
                          <span className="w-2 h-[2px] bg-orange-500"></span>{t('secret.echo.neural_log_hesitation_detected')}
                        </div>
                        <p className="text-xs text-orange-200/90 font-mono leading-relaxed bg-black/40 p-3 border border-orange-900/30 rounded italic">
                          "{selected.echo.hesitation}"
                        </p>
                        <p className="text-[10px] text-orange-500/60 mt-2 font-mono uppercase tracking-widest">{t('secret.echo.k004')}
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="w-10 h-10 border border-red-600 rounded flex items-center justify-center animate-pulse">
                    <Lock className="w-5 h-5 text-red-600" />
                  </div>
                  <div className="text-center">
                    <h4 className="text-red-600 font-bold orbitron text-xs tracking-widest mb-1">{t('secret.echo.vantor_secret_encryption')}</h4>
                    <p className="text-[10px] text-red-500/70 font-mono">{t('secret.echo.k005')}</p>
                  </div>
                  <div className="px-3 py-1 bg-red-900/30 border border-red-600/50 rounded text-[9px] font-mono text-red-400 uppercase tracking-widest orbitron">{t('secret.echo.k006')} {echoAffinity}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ExtraNPCManual;
