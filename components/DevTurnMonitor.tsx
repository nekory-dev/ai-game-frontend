import React, { useState, useEffect } from 'react';
import { Message } from '../types';
import { fetchVectorStats } from '../services/geminiService';
import { t } from '../ui/textStore';

interface DevTurnMonitorProps {
  lastMessage: Message | null;
  isDevModeActive: boolean;
  gameId: string;
}

/** [1] 개발자 모드 턴 모니터 (토큰 사용량, 패스별 비용 추정, 벡터 메모리 통계) */
const DevTurnMonitor: React.FC<DevTurnMonitorProps> = ({ lastMessage, isDevModeActive, gameId }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [vectorStats, setVectorStats] = useState<{ count: number, totalSize: number, quantizedCount: number } | null>(null);

  /** [2] 개발자 모드 + 펼침 상태일 때만 벡터 통계 5초 주기 조회 (조건 해제 시 타이머 정리) */
  useEffect(() => {
    if (isDevModeActive && isExpanded) {
      /** [3] 벡터 통계 1회 조회 (실패 시 로그만 남김) */
      const updateStats = async () => {
        try {
          const stats = await fetchVectorStats(gameId);
          setVectorStats({
            count: stats.count,
            totalSize: stats.totalSize,
            quantizedCount: (stats as any).quantizedCount || 0
          });
        } catch (e) {
          console.error("Failed to fetch vector stats:", e);
        }
      };
      updateStats();
      const interval = setInterval(updateStats, 5000);
      return () => clearInterval(interval);
    }
  }, [isDevModeActive, isExpanded, gameId, lastMessage]);

  if (!isDevModeActive || !lastMessage || !lastMessage.usage) return null;

  const { usage } = lastMessage;

  // 패스별 모델과 추정 비용은 서버가 단가표로 계산해 내려준다 (화면에는 단가표가 없다). 이전에 저장된 기록에는 없어 0 으로 표시
  const p1Krw = usage.pass1?.costKrw ?? 0;
  const p2Krw = usage.pass2?.costKrw ?? 0;
  const totalCostKrw = usage.totalCostKrw ?? 0;
  const totalCostUsd = usage.totalCostUsd ?? 0;
  const p1Cached = usage.pass1?.cached ?? usage.cachedTokens ?? 0;   // 이전 기록에는 패스별 값이 없어 합계로 대체
  const p2Cached = usage.pass2?.cached ?? 0;
  // 입력 막대: 캐시에서 읽은 토큰과 새로 보낸 토큰을 나눠 보여준다 (캐시 토큰은 입력 단가의 10% 로 계산됨)
  const cachedAll = usage.pass1?.cached !== undefined ? p1Cached + p2Cached : (usage.cachedTokens ?? 0);
  const freshInput = Math.max(0, usage.promptTokens - cachedAll);
  const barTotal = freshInput + cachedAll + usage.candidatesTokens + (usage.thoughtTokens ?? 0);
  const barSegments = [
    { n: freshInput, cls: 'bg-cyan-500 shadow-[0_0_8px_#06b6d4]' },
    { n: cachedAll, cls: 'bg-green-500 shadow-[0_0_8px_#22c55e]' },
    { n: usage.candidatesTokens, cls: 'bg-pink-500 shadow-[0_0_8px_#ec4899]' },
    { n: usage.thoughtTokens ?? 0, cls: 'bg-purple-500 shadow-[0_0_8px_#a855f7]' },
  ];

  return (
    <div className="animate-fade-in text-gray-200">
      <div className="border-t border-cyan-500/10 bg-black/40 overflow-hidden">
        <button 
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full px-3 py-2 flex flex-col gap-1.5 hover:bg-cyan-950/30 transition-colors text-left"
        >
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-2">
              <span className="text-[10px] orbitron font-black text-cyan-400 tracking-widest">{t('dev.k001')}</span>
              <span className="text-[9px] font-bold text-yellow-500/90 orbitron border border-yellow-500/30 px-1 rounded bg-yellow-500/5">
                ₩{totalCostKrw.toFixed(1)}
              </span>
            </div>
            <span className="text-cyan-500/50 text-[10px] font-bold orbitron border border-cyan-500/20 px-1.5 rounded bg-cyan-500/5">
              {isExpanded ? t('dev.close') : t('dev.open')}
            </span>
          </div>
          <div className="flex gap-1.5 overflow-hidden">
            <span className={`text-[8px] px-1.5 py-0.5 rounded-sm font-bold whitespace-nowrap ${usage.cacheUsed ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-gray-800 text-gray-500'}`}>
              {usage.cacheUsed ? t('dev.cache_hit') : t('dev.cache_miss')}
            </span>
            <span className={`text-[8px] px-1.5 py-0.5 rounded-sm font-bold whitespace-nowrap ${usage.vectorUsed ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' : 'bg-gray-800 text-gray-500'}`}>
              {usage.vectorUsed ? t('dev.rag', { relevantMemoriesCount: usage.relevantMemoriesCount }) : t('dev.rag_off')}
            </span>
            <span className={`text-[8px] px-1.5 py-0.5 rounded-sm font-bold whitespace-nowrap ${usage.prunedNpcsCount !== undefined ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30' : 'bg-gray-800 text-gray-500'}`}>
              {usage.prunedNpcsCount !== undefined ? t('dev.npc', { prunedNpcsCount: usage.prunedNpcsCount, totalNpcsCount: usage.totalNpcsCount }) : t('dev.npc_all')}
            </span>
            <span className="text-[8px] px-1.5 py-0.5 bg-purple-500/20 text-purple-400 border border-purple-500/30 rounded-sm font-bold whitespace-nowrap ml-auto">
              Σ {Math.round(usage.totalTokens/100)/10}{t('dev.k')}
            </span>
          </div>
        </button>

        {isExpanded && (
          <div className="p-3 bg-cyan-950/10 border-t border-cyan-500/20 animate-fade-in">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1패스: 서사 생성 */}
              <div className="space-y-2">
                 <div className="flex flex-wrap items-baseline justify-between gap-x-2 border-b border-gray-800 pb-0.5">
                   <div className="min-w-0 text-[9px] orbitron font-bold text-gray-500 uppercase">
                     {t('dev.pass_1_narrative')}
                     {usage.pass1?.model && <span className="ml-1 normal-case text-gray-600">{usage.pass1.model}</span>}
                   </div>
                   <span className="shrink-0 text-[9px] font-bold text-yellow-500/80">
                     ₩{p1Krw.toFixed(1)}
                     {(usage.pass1?.cacheSavedKrw ?? 0) > 0 && <span className="ml-1 text-green-500/70">-₩{(usage.pass1?.cacheSavedKrw ?? 0).toFixed(1)}</span>}
                   </span>
                 </div>
                 <div className="space-y-1.5 px-1">
                    <div className="flex justify-between items-center text-[10px] font-mono">
                      <span className="text-gray-400">{t('dev.input')}</span>
                      <span className="text-cyan-400">{(usage.pass1?.input || 0).toLocaleString()}{t('dev.t')}</span>
                    </div>
                    <div className="flex justify-between items-center text-[10px] font-mono">
                      <span className="text-gray-400">{t('dev.output')}</span>
                      <span className="text-pink-400">{(usage.pass1?.output || 0).toLocaleString()}{t('dev.t')}</span>
                    </div>
                    {usage.pass1?.thought !== undefined && usage.pass1.thought > 0 && (
                      <div className="flex justify-between items-center text-[10px] font-mono">
                        <span className="text-gray-400">{t('dev.thought')}</span>
                        <span className="text-purple-400">{usage.pass1.thought.toLocaleString()}{t('dev.t')}</span>
                      </div>
                    )}
                    {p1Cached > 0 && (
                      <div className="flex justify-between items-center text-[10px] font-mono">
                        <span className="text-green-500/80 italic text-[9px]">{t('dev.k002')}</span>
                        <span className="text-green-400">-{p1Cached.toLocaleString()}{t('dev.t')}</span>
                      </div>
                    )}
                 </div>
              </div>

              {/* 2패스: 상태 갱신 */}
              <div className="space-y-2">
                 <div className="flex flex-wrap items-baseline justify-between gap-x-2 border-b border-gray-800 pb-0.5">
                   <div className="min-w-0 text-[9px] orbitron font-bold text-gray-500 uppercase">
                     {t('dev.pass_2_status')}
                     {usage.pass2?.model && <span className="ml-1 normal-case text-gray-600">{usage.pass2.model}</span>}
                   </div>
                   <span className="shrink-0 text-[9px] font-bold text-yellow-500/80">
                     ₩{p2Krw.toFixed(1)}
                     {(usage.pass2?.cacheSavedKrw ?? 0) > 0 && <span className="ml-1 text-green-500/70">-₩{(usage.pass2?.cacheSavedKrw ?? 0).toFixed(1)}</span>}
                   </span>
                 </div>
                 <div className="space-y-1.5 px-1">
                    <div className="flex justify-between items-center text-[10px] font-mono">
                      <span className="text-gray-400">{t('dev.input')}</span>
                      <span className="text-cyan-400">{(usage.pass2?.input || 0).toLocaleString()}{t('dev.t')}</span>
                    </div>
                    <div className="flex justify-between items-center text-[10px] font-mono">
                      <span className="text-gray-400">{t('dev.output')}</span>
                      <span className="text-pink-400">{(usage.pass2?.output || 0).toLocaleString()}{t('dev.t')}</span>
                    </div>
                    {usage.pass2?.thought !== undefined && usage.pass2.thought > 0 && (
                      <div className="flex justify-between items-center text-[10px] font-mono">
                        <span className="text-gray-400">{t('dev.thought')}</span>
                        <span className="text-purple-400">{usage.pass2.thought.toLocaleString()}{t('dev.t')}</span>
                      </div>
                    )}
                    {p2Cached > 0 && (
                      <div className="flex justify-between items-center text-[10px] font-mono">
                        <span className="text-green-500/80 italic text-[9px]">{t('dev.k002')}</span>
                        <span className="text-green-400">-{p2Cached.toLocaleString()}{t('dev.t')}</span>
                      </div>
                    )}
                 </div>
              </div>
            </div>

            {/* 전체 지표 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 pt-3 border-t border-gray-800/50">
              {/* 토큰 구성 비율 바 */}
              <div className="space-y-2">
                 <div className="text-[9px] orbitron font-bold text-gray-500 mb-1 border-b border-gray-800 pb-0.5 uppercase tracking-tighter">{t('dev.usage_sum_vis')}</div>
                 <div className="space-y-1.5 px-1">
                    <div className="h-1.5 bg-gray-900 rounded-full overflow-hidden flex shadow-inner">
                      {barSegments.map((seg, i) => (
                        <div key={i} className={`h-full transition-all ${seg.cls}`} style={{ width: `${barTotal > 0 ? (seg.n / barTotal) * 100 : 0}%` }} />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[8px] orbitron font-bold mt-1">
                      <span className="text-cyan-500">{t('dev.legend.input', { n: freshInput.toLocaleString() })}</span>
                      <span className="text-green-500">{t('dev.legend.cached', { n: cachedAll.toLocaleString() })}</span>
                      <span className="text-pink-500">{t('dev.legend.output', { n: usage.candidatesTokens.toLocaleString() })}</span>
                      {usage.thoughtTokens !== undefined && <span className="text-purple-500">{t('dev.legend.thought', { n: usage.thoughtTokens.toLocaleString() })}</span>}
                      {(usage.totalCacheSavedKrw ?? 0) > 0 && <span className="text-green-400">{t('dev.legend.saved', { krw: (usage.totalCacheSavedKrw ?? 0).toFixed(1) })}</span>}
                    </div>
                 </div>
              </div>

              {/* 캐시, 엔티티 가지치기, 벡터 메모리 현황 */}
              <div className="space-y-2">
                 <div className="text-[9px] orbitron font-bold text-gray-500 mb-1 border-b border-gray-800 pb-0.5 uppercase tracking-tighter">{t('dev.efficiency_status')}</div>
                 <div className="grid grid-cols-2 gap-2">
                    <div className="p-1.5 bg-black/40 border border-gray-800 rounded">
                      <div className="text-[7px] text-gray-600 mb-0.5 uppercase">{t('dev.cache')}</div>
                      <div className={`text-[10px] font-bold font-mono ${usage.cacheUsed ? 'text-green-400' : 'text-gray-500'}`}>
                        {usage.cacheUsed ? t('dev.enabled') : t('dev.bypassed')}
                      </div>
                    </div>
                    <div className="p-1.5 bg-black/40 border border-gray-800 rounded">
                      <div className="text-[7px] text-gray-600 mb-0.5 uppercase">{t('dev.entity_pruning')}</div>
                      <div className={`text-[10px] font-bold font-mono ${usage.prunedNpcsCount !== undefined ? 'text-orange-400' : 'text-gray-500'}`}>
                        {usage.prunedNpcsCount !== undefined ? `${usage.prunedNpcsCount}/${usage.totalNpcsCount}` : t('dev.skip')}
                      </div>
                    </div>
                    {vectorStats && (
                      <div className="p-1.5 bg-black/40 border border-gray-800 rounded col-span-2">
                        <div className="flex justify-between items-center mb-0.5">
                          <div className="text-[7px] text-gray-600 uppercase">{t('dev.long_term_memory_int8')}</div>
                          <span className="text-[8px] text-blue-400 font-mono">
                            {Math.round(vectorStats.totalSize / 1024)}{t('dev.kb')}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <div className={`text-[9px] font-bold font-mono ${vectorStats.count > 0 ? 'text-blue-400' : 'text-gray-500'}`}>
                            {vectorStats.count}{t('dev.vectors')}
                          </div>
                        </div>
                      </div>
                    )}
                    {usage.embedding && (
                      <div className="p-1.5 bg-black/40 border border-gray-800 rounded col-span-2">
                        <div className="flex justify-between items-center">
                          <div className="text-[7px] text-gray-600 uppercase">{t('dev.embedding')}</div>
                          <span className="text-[9px] font-mono text-gray-400">
                            {(usage.embedding.queryTokens + usage.embedding.saveTokens).toLocaleString()}{t('dev.t')}
                            <span className="ml-1.5 text-yellow-500/80">₩{usage.embedding.costKrw.toFixed(1)}</span>
                          </span>
                        </div>
                      </div>
                    )}
                    <div className="p-1.5 bg-black/40 border border-gray-800 rounded col-span-2">
                      <div className="flex justify-between items-center mb-0.5">
                        <div className="text-[7px] text-gray-600 uppercase">{t('dev.memory_hits')}</div>
                        <span className="text-[8px] text-purple-400 font-mono">
                          {t('dev.compressed_memories')} {usage.compressedMemoriesCount ?? 0}
                        </span>
                      </div>
                      {(usage.memoryHits ?? []).length === 0 ? (
                        <div className="text-[9px] font-bold font-mono text-gray-500">{t('dev.memory_none')}</div>
                      ) : (
                        (usage.memoryHits ?? []).map(hit => (
                          <div key={hit.id} className="flex items-baseline gap-2 text-[9px] font-mono">
                            <span className="text-cyan-400 shrink-0">{hit.score.toFixed(3)}</span>
                            <span className="text-gray-400 truncate min-w-0 flex-1">{hit.preview}</span>
                            <span className="text-gray-600 shrink-0">{hit.chars.toLocaleString()}{t('dev.chars')}</span>
                          </div>
                        ))
                      )}
                    </div>
                 </div>
              </div>
            </div>
            
            <div className="mt-4 pt-2 border-t border-gray-800 flex justify-between items-center">
              <div className="flex flex-col">
                <span className="text-[8px] font-mono text-gray-700 tracking-tighter uppercase">{t('dev.k003')}
                </span>
                <div className="flex items-center gap-2 mt-1">
                   <div className="flex flex-col">
                      <span className="text-[10px] orbitron font-black text-yellow-500 tracking-widest leading-none">{t('dev.k004')}{totalCostKrw.toLocaleString()}
                      </span>
                      <span className="text-[7px] text-gray-600 font-mono mt-1 uppercase">{t('dev.k005', { m1: usage.pass1?.model ?? '-', m2: usage.pass2?.model ?? '-' })}{totalCostUsd.toFixed(6)}
                      </span>
                   </div>
                </div>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-[8px] font-mono text-cyan-900/50">
                  {lastMessage.timestamp || Date.now()}
                </span>
                <span className="text-[7px] font-mono text-gray-800 uppercase">{t('dev.aistudio_build_env_v1')}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};


export default DevTurnMonitor;
