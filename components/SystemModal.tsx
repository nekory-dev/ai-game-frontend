
import { useSlotsTick } from '../sync/slotsTick';
import React, { useState } from 'react';
import { gameApi, SLOT_COUNT, ExtraNpcView, ManualView } from '../api/gameApi';
import { PlayerProfile, NPC, Relationship, CoreDataEntry, Message } from '../types';
import CharacterRegistryDisplay from './CharacterRegistryDisplay';
import CustomNPCCreator from './CustomNPCCreator';
import SaveLoadScreen from './SaveLoadScreen';
import NPCManual from './NPCManual';
import RelationshipDisplay from './RelationshipDisplay';
import DevCharactersPanel from './DevCharactersPanel';
import LoreCatalogue from './LoreCatalogue';
import GalleryDisplay from './GalleryDisplay';
import ExtraNPCManual from './ExtraNPCManual';
import { playSound } from '../audio';
import { downloadChatHistory } from '../utils/exportUtils';
import { useCatalog } from '../catalog/useCatalog';
import { t } from '../ui/textStore';

/** SystemModal 속성 */
interface SystemModalProps {
  liveCoreData: CoreDataEntry[];
  extraNpcs: ExtraNpcView[];
  manual: ManualView | null;
  playerProfile: PlayerProfile;
  npcs: NPC[]; // 전체 인물 통합 목록
  allEncounteredNPCs?: NPC[];
  relationships: Relationship[];
  npcMemory?: Record<string, string>;
  isCreatingNPC: boolean;
  onAddCustomNPC: (profile: PlayerProfile) => void;
  onPromoteNPC: (npcName: string) => void;
  onClose: () => void;
  onReset: () => void;
  onSave: (slotId: number) => void;
  onLoad: (slotId: number) => void;
  onDelete: (slotId: number) => void;
  onDeleteNPCFromMemory: (npcName: string) => void;
  isEasterEggActive: boolean;
  isRowanEasterEggActive?: boolean;
  isNeuralSynced: boolean;
  messages: Message[];
  compressedMemories?: string[];
  narrativeLog?: string[];
  fullNarrativeLog?: string[];
  isDevModeActive?: boolean;
  gameId: string;
  getCurrentCacheNames?: () => { narrative: string | null, status: string | null };
  seenMilestones?: string[];
}

/** 시스템 모달 탭 식별자 (EXP, CHARS 는 개발자 모드 전용) */
type Tab = 'CORE_DB' | 'EXTRA_DB' | 'SCAN_LOGS' | 'RELATIONS' | 'NPC_CREATE' | 'MEMORY' | 'CATALOGUE' | 'GALLERY' | 'ARCHIVE' | 'EXPORT' | 'ABOUT' | 'LOGOUT' | 'EXP' | 'CHARS';
/** 아카이브 탭 보기 방식 */
type ArchiveView = 'RECENT' | 'ARCHIVED' | 'ALL';

/**
 * [1] 시스템 모달 (탭별 DB, 관계, 저장 슬롯, 아카이브, 내보내기, 개발자 모니터)
 *
 * 인물 데이터와 공개 범위는 서버가 준 값을 그대로 전달하고, 여기서는 탭 전환과 개발자 통계 조회만 처리한다.
 */
const SystemModal: React.FC<SystemModalProps> = ({ 
    liveCoreData, extraNpcs, manual, playerProfile, npcs, allEncounteredNPCs = [], relationships, npcMemory, isCreatingNPC, onAddCustomNPC, onPromoteNPC, onClose, onReset, onSave, onLoad, onDelete, onDeleteNPCFromMemory, isEasterEggActive, isRowanEasterEggActive, isNeuralSynced, messages, compressedMemories, narrativeLog, fullNarrativeLog, isDevModeActive, gameId, getCurrentCacheNames, seenMilestones = []
}) => {
  const slotsTick = useSlotsTick();   // 저장 슬롯이 다른 기기에서 바뀔 수 있어 변경 신호를 구독
  const catalog = useCatalog(false);   // ABOUT 탭에 표시할 모델명 (서버가 준 값)
  const [activeTab, setActiveTab] = useState<Tab>('CORE_DB');
  // 인물 카드의 외모 더보기: 갤러리로 넘어가 해당 인물의 상세를 연다
  const [galleryFocus, setGalleryFocus] = useState<string | null>(null);
  const openLook = (characterId: string) => { setGalleryFocus(characterId); setActiveTab('GALLERY'); };
  const [archiveView, setArchiveView] = useState<ArchiveView>('RECENT');
  const [caches, setCaches] = useState<any[]>([]);
  const [vectorStats, setVectorStats] = useState<{ count: number, modelCount: number, userCount: number, totalSize: number } | null>(null);
  const [globalVectorStats, setGlobalVectorStats] = useState<{ count: number, modelCount: number, userCount: number, totalSize: number } | null>(null);
  const [vectorRecords, setVectorRecords] = useState<any[]>([]);
  const [globalVectorRecords, setGlobalVectorRecords] = useState<any[]>([]);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [isRecordsExpanded, setIsRecordsExpanded] = useState(false);
  const [isGlobalRecordsExpanded, setIsGlobalRecordsExpanded] = useState(false);
  const [expandedRecordId, setExpandedRecordId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [storageUsage, setStorageUsage] = useState<{ used: number, total: number, percent: number }>({ used: 0, total: SLOT_COUNT, percent: 0 });
  const [exportInfo, setExportInfo] = useState<{
    timestamp: string;
    size: string;
    chars: number;
    status: 'IDLE' | 'COMPLETED';
  } | null>(null);

  // EXP 탭(개발자 모드)에서 통계 조회, 메모리/EXP/내보내기 탭에서 슬롯 사용량 갱신
  React.useEffect(() => {
    if (activeTab === 'EXP' && isDevModeActive) {
      /** [2] 캐시, 벡터 통계, 벡터 레코드 일괄 조회 (현재 세션 / 전체) */
      const loadStats = async () => {
        setIsLoadingStats(true);
        try {
          const { fetchCaches, fetchVectorStats, fetchAllVectors } = await import('../services/geminiService');
          const [cacheData, vectorData, globalData, allVectors, allGlobalVectors] = await Promise.all([
            fetchCaches(), 
            fetchVectorStats(gameId), 
            fetchVectorStats(), 
            fetchAllVectors(gameId),
            fetchAllVectors()
          ]);
          setCaches(cacheData);
          setVectorStats(vectorData);
          setGlobalVectorStats(globalData);
          setVectorRecords(allVectors);
          // 전체 벡터에서 현재 세션 항목 제외
          setGlobalVectorRecords(allGlobalVectors.filter(v => v.gameId !== gameId));
        } catch (e) {
          console.error(e);
        } finally {
          setIsLoadingStats(false);
        }
      };
      loadStats();
    }
    
    // 해당 탭이 열릴 때마다 사용 중인 슬롯 수 재조회
    if (activeTab === 'MEMORY' || activeTab === 'EXP' || activeTab === 'EXPORT') {
        // 저장본은 서버에 있으므로 슬롯 목록으로 사용량 계산
        gameApi.slots().then(slots => {
            const used = slots.filter(p => p.slot >= 1).length;
            setStorageUsage({ used, total: SLOT_COUNT, percent: (used / SLOT_COUNT) * 100 });
        }).catch(() => undefined);
    }
  }, [activeTab, isDevModeActive, gameId, slotsTick]);

  const tabs: { id: Tab; label: string; color: string; icon: string }[] = [
    { id: 'CORE_DB', label: t('system.core_db'), color: 'purple', icon: '⟡' },
    { id: 'EXTRA_DB', label: t('system.extra_db'), color: 'orange', icon: '▤' },
    { id: 'SCAN_LOGS', label: t('system.scan_logs'), color: 'emerald', icon: '⌖' },
    { id: 'RELATIONS', label: t('system.relations'), color: 'pink', icon: '⋈' },
    { id: 'NPC_CREATE', label: t('system.npc_reg'), color: 'green', icon: '⊕' },
    { id: 'MEMORY', label: t('system.memory'), color: 'orange', icon: '▧' },
    { id: 'CATALOGUE', label: t('system.catalogue'), color: 'yellow', icon: '■' },
    { id: 'GALLERY', label: t('system.gallery'), color: 'sky', icon: '◰' },
    { id: 'ARCHIVE', label: t('system.archive'), color: 'slate', icon: '◫' },
    { id: 'EXPORT', label: t('system.export'), color: 'emerald', icon: '⤓' },
    { id: 'ABOUT', label: t('system.about'), color: 'violet', icon: '©' },
    { id: 'LOGOUT', label: t('system.logout'), color: 'red', icon: '✕' }
  ];

  if (isDevModeActive) {
    // 인물 설정 탭은 EXTRA_DB 바로 옆에 둔다
    tabs.splice(tabs.findIndex(tab => tab.id === 'EXTRA_DB') + 1, 0, { id: 'CHARS', label: t('dev.chars.tab'), color: 'yellow', icon: '◈' });
    tabs.push({ id: 'EXP', label: t('system.exp'), color: 'cyan', icon: '⚙' });
  }

  /** [3] 탭 버튼 스타일 클래스 반환 (색상별 활성/비활성, 미등록 색상은 cyan) */
  const getTabStyle = (color: string, isActive: boolean) => {
    const base = "px-3 md:px-5 py-3 text-[10px] md:text-xs font-bold orbitron border-b-2 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer uppercase tracking-widest whitespace-nowrap shrink-0";
    
    const styles: Record<string, { active: string; inactive: string }> = {
      purple: {
        active: "text-purple-400 border-purple-400 bg-purple-900/20 shadow-[0_0_10px_rgba(192,132,252,0.3)]",
        inactive: "text-purple-600/60 border-transparent hover:text-purple-400 hover:bg-purple-900/10"
      },
      emerald: {
        active: "text-emerald-400 border-emerald-400 bg-emerald-900/20 shadow-[0_0_10px_rgba(52,211,153,0.3)]",
        inactive: "text-emerald-600/60 border-transparent hover:text-emerald-400 hover:bg-emerald-900/10"
      },
      pink: {
        active: "text-pink-400 border-pink-400 bg-pink-900/20 shadow-[0_0_10px_rgba(244,114,182,0.3)]",
        inactive: "text-pink-600/60 border-transparent hover:text-pink-400 hover:bg-pink-900/10"
      },
      green: {
        active: "text-green-400 border-green-400 bg-green-900/20 shadow-[0_0_10px_rgba(74,222,128,0.3)]",
        inactive: "text-green-600/60 border-transparent hover:text-green-400 hover:bg-green-900/10"
      },
      orange: {
        active: "text-orange-400 border-orange-400 bg-orange-900/20 shadow-[0_0_10px_rgba(251,146,60,0.3)]",
        inactive: "text-orange-600/60 border-transparent hover:text-orange-400 hover:bg-orange-900/10"
      },
      yellow: {
        active: "text-yellow-400 border-yellow-400 bg-yellow-900/20 shadow-[0_0_10px_rgba(250,204,21,0.3)]",
        inactive: "text-yellow-600/60 border-transparent hover:text-yellow-400 hover:bg-yellow-900/10"
      },
      cyan: {
        active: "text-cyan-400 border-cyan-400 bg-cyan-900/20 shadow-[0_0_10px_rgba(34,211,238,0.3)]",
        inactive: "text-cyan-600/60 border-transparent hover:text-cyan-400 hover:bg-cyan-900/10"
      },
      sky: {
        active: "text-sky-400 border-sky-400 bg-sky-900/20 shadow-[0_0_10px_rgba(56,189,248,0.3)]",
        inactive: "text-sky-600/60 border-transparent hover:text-sky-400 hover:bg-sky-900/10"
      },
      slate: {
        active: "text-slate-200 border-slate-200 bg-slate-700/20 shadow-[0_0_10px_rgba(226,232,240,0.25)]",
        inactive: "text-slate-400/60 border-transparent hover:text-slate-200 hover:bg-slate-700/10"
      },
      violet: {
        active: "text-violet-400 border-violet-400 bg-violet-900/20 shadow-[0_0_10px_rgba(167,139,250,0.3)]",
        inactive: "text-violet-500/60 border-transparent hover:text-violet-400 hover:bg-violet-900/10"
      },
      red: {
        active: "text-red-500 border-red-500 bg-red-900/20 shadow-[0_0_10px_rgba(239,68,68,0.3)]",
        inactive: "text-red-700/60 border-transparent hover:text-red-500 hover:bg-red-900/10"
      }
    };

    const style = styles[color] || styles.cyan;
    return `${base} ${isActive ? style.active : style.inactive}`;
  };

  /** [4] 탭 클릭 처리 (LOGOUT 은 초기화 호출, 신경 동기화 전 RELATIONS 는 오류음) */
  const handleTabClick = (tabId: Tab) => {
    if (tabId === 'LOGOUT') {
      handleLogout();
      return;
    }

    if (tabId === 'RELATIONS' && !isNeuralSynced) {
        playSound('error');
    } else {
        playSound('click');
    }
    setActiveTab(tabId);
  };

  /** [5] 모달 닫기 (클릭음 재생 후 onClose 호출) */
  const handleClose = () => {
    playSound('click');
    onClose();
  };

  /** [6] 로그아웃 (오류음 재생 후 onReset 호출) */
  const handleLogout = () => {
    playSound('error');
    onReset();
  };

  /** [7] 이름 비교용 정규화 (기호, 괄호 이후, 공백 제거) */
  const normalizeName = (name: string) => {
    return name
      .replace(/[*_]/g, '')
      .split('(')[0]
      .replace(/^[-*•\s]+/, '')
      .replace(/\s/g, '')
      .trim();
  };

  /** [8] 벡터 레코드 카드 (클릭 시 펼침, 삭제 버튼은 펼침 토글과 분리) */
  const RecordCard = ({ rect, isExpanded, onToggle, isDeleting, onDelete, showGameId }: any) => {
    return (
      <div 
          onClick={onToggle}
          className={`p-2 bg-gray-900/40 border rounded cursor-pointer transition-all ${isExpanded ? 'border-cyan-500 bg-gray-900/60 shadow-[0_0_15px_rgba(34,211,238,0.1)]' : 'border-gray-800 hover:border-cyan-800'}`}
      >
          <div className="flex justify-between items-center mb-1">
              <span className={`text-[8px] font-black orbitron ${rect.role === 'user' ? 'text-cyan-500' : 'text-pink-500'}`}>
                  {rect.role === 'user' ? t('system.user_input') : t('system.model_response')}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[8px] text-gray-600">{new Date(rect.timestamp).toLocaleTimeString()}</span>
                <button 
                  onClick={(e) => { e.stopPropagation(); onDelete(e); }}
                  disabled={isDeleting}
                  className="bg-red-900/40 border border-red-500/50 text-red-500 hover:bg-red-500 hover:text-white px-1.5 py-0.5 rounded text-[8px] transition-all disabled:opacity-50"
                >
                  {isDeleting ? '...' : t('system.del')}
                </button>
              </div>
          </div>
          
          <div className={`text-[10px] text-gray-400 font-mono leading-relaxed mb-1 ${isExpanded ? '' : 'line-clamp-1'}`}>
              {rect.content}
          </div>
          {isExpanded && (
              <div className="mt-2 pt-2 border-t border-gray-800 space-y-2 animate-fade-in">
                  {showGameId && (
                    <div>
                      <div className="text-[8px] text-gray-600 mb-1">{t('system.origin_session')}</div>
                      <div className="text-[10px] font-mono text-gray-400 break-all">{rect.gameId}</div>
                    </div>
                  )}
                  <div>
                      <div className="text-[8px] text-gray-600 mb-1">{t('system.role_identity')}</div>
                      <div className={`text-[10px] font-bold ${rect.role === 'user' ? 'text-cyan-400' : 'text-pink-400'}`}>
                          {rect.role === 'user' ? t('system.k001') : t('system.k002')}
                      </div>
                  </div>
                  <div>
                      <div className="text-[8px] text-gray-600 mb-1">{t('system.embedding_vector_d', { v: rect.embedding?.length || 0 })}</div>
                      <div className="text-[9px] text-gray-500 bg-black/40 p-2 rounded break-all whitespace-pre-wrap font-mono leading-tight">
                          [{rect.embedding?.join(', ')}]
                      </div>
                  </div>
              </div>
          )}
          
          {!isExpanded && (
              <div className="text-[8px] text-gray-700 truncate opacity-30">{t('system.click_to_expand_vector_data')}
              </div>
          )}
      </div>
    );
  };
  
  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl h-[90vh] bg-gray-900/80 border border-cyan-900 rounded-lg flex flex-col shadow-[0_0_50px_rgba(0,243,255,0.15)] relative overflow-hidden">
        
        <div className="flex border-b border-cyan-900 bg-black/50 relative shrink-0">
          <div className="flex-1 flex overflow-x-auto custom-scrollbar-horizontal pr-12">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab.id)}
                className={getTabStyle(tab.color, activeTab === tab.id)}
              >
                <span className="text-[10px] md:text-xs pb-0.5 mr-1">{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </div>
          
          <button onClick={handleClose} className="absolute right-0 top-0 bottom-0 w-12 bg-black/90 border-l border-cyan-900 text-gray-500 hover:text-red-500 hover:bg-red-900/20 transition-colors flex items-center justify-center z-10">✕</button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 bg-black/20">
          {activeTab === 'CORE_DB' && <NPCManual onOpenLook={openLook} coreData={liveCoreData} isEasterEggActive={isEasterEggActive} isRowanEasterEggActive={isRowanEasterEggActive} relationships={relationships} isNeuralSynced={isNeuralSynced} playerProfile={playerProfile} npcs={npcs} npcMemory={npcMemory} onPromoteNPC={onPromoteNPC} isCreatingNPC={isCreatingNPC} seenMilestones={seenMilestones} />}

          {activeTab === 'EXTRA_DB' && <ExtraNPCManual extraNpcs={extraNpcs} relationships={relationships} onOpenLook={openLook} />}

          {activeTab === 'SCAN_LOGS' && (
            <div className="animate-fade-in space-y-8">
              <CharacterRegistryDisplay 
                npcs={npcs}
                allEncounteredNPCs={allEncounteredNPCs}
                playerProfile={playerProfile} 
                relationships={relationships} 
                onDeleteNpc={onDeleteNPCFromMemory}
                liveCoreData={liveCoreData}
                isRowanEasterEggActive={isRowanEasterEggActive}
              />
            </div>
          )}

          {activeTab === 'RELATIONS' && (
            <div className="animate-fade-in h-full flex flex-col">
              {!isNeuralSynced ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 border-2 border-red-900/30 bg-red-950/5 rounded-lg animate-pulse">
                    <div className="text-5xl mb-6">⚠️</div>
                    <h3 className="orbitron text-2xl font-black text-red-600 mb-4 tracking-widest">{t('system.access_denied_neural_sync_required')}</h3>
                    <p className="text-gray-400 font-mono text-sm max-w-md leading-relaxed">{t('system.k003')} <br/><br/>{t('system.k004')}
                    </p>
                    <div className="mt-10 h-1 w-64 bg-red-900/20 relative overflow-hidden">
                        <div className="absolute inset-0 bg-red-600 animate-scan"></div>
                    </div>
                </div>
              ) : (
                <>
                    <div className="mb-4 p-3 bg-pink-950/10 border border-pink-900/30 rounded text-[10px] text-pink-500 font-mono">{t('system.k005')}<br/>{t('system.k006', { relationshipsCount: relationships.length })}
                    </div>
                    <RelationshipDisplay relationships={relationships} playerProfile={playerProfile} npcs={allEncounteredNPCs} isRowanEasterEggActive={isRowanEasterEggActive} />
                </>
              )}
            </div>
          )}

          {activeTab === 'NPC_CREATE' && (
            <div className="animate-fade-in h-full">
              <CustomNPCCreator isCreating={isCreatingNPC} onCreateNPC={onAddCustomNPC} onClose={onClose} />
            </div>
          )}

          {activeTab === 'MEMORY' && (
            <div className="animate-fade-in h-full flex flex-col pt-0">
                {/* 메모리 뱅크 사용량 헤더 */}
                <div className="mb-6 bg-black/40 border border-orange-900/30 p-4 rounded-lg flex items-center justify-between">
                    <div>
                        <div className="orbitron text-[10px] text-orange-500 font-black mb-2 tracking-widest flex items-center gap-2">
                             <span className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-pulse"></span>{t('system.memory_bank_metrics')}
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="text-xl font-black text-white orbitron">
                                {storageUsage.used} <span className="text-[10px] text-gray-500 font-normal">{t('system.banks_used')}</span>
                            </div>
                            <div className="h-4 w-px bg-gray-800"></div>
                            <div className="text-xl font-black text-gray-400 orbitron">
                                {storageUsage.total - storageUsage.used} <span className="text-[10px] text-gray-500 font-normal">{t('system.banks_free')}</span>
                            </div>
                        </div>
                    </div>
                    <div className="w-32 h-2 bg-gray-900 rounded-full overflow-hidden border border-white/5">
                        <div 
                            className={`h-full transition-all duration-500 ${storageUsage.percent > 90 ? 'bg-red-500 shadow-[0_0_10px_#ef4444]' : 'bg-orange-500 shadow-[0_0_10px_#f97316]'}`}
                            style={{ width: `${storageUsage.percent}%` }}
                        ></div>
                    </div>
                </div>
                
                <div className="flex-1 -m-6 p-6 mt-0">
                    <SaveLoadScreen mode="manage" onSave={onSave} onLoad={(slotId) => { onLoad(slotId); onClose(); }} onDelete={onDelete} onClose={onClose} embedded={true} />
                </div>
            </div>
          )}

          {activeTab === 'CATALOGUE' && <LoreCatalogue manual={manual} isEasterEggActive={isEasterEggActive} isRowanEasterEggActive={isRowanEasterEggActive} playerProfile={playerProfile} liveCoreData={liveCoreData} />}

          {activeTab === 'GALLERY' && <GalleryDisplay focusCharacterId={galleryFocus} onFocusDone={() => setGalleryFocus(null)} gameId={gameId} relationships={relationships} isRowanEasterEggActive={isRowanEasterEggActive} encounteredNPCs={allEncounteredNPCs.map(n => n.id || n.name)} seenMilestones={seenMilestones} />}

          {activeTab === 'CHARS' && isDevModeActive && <DevCharactersPanel gameId={gameId} />}

          {activeTab === 'EXP' && isDevModeActive && (
            <div className="animate-fade-in h-full flex flex-col p-4 border-2 border-cyan-900/30 bg-cyan-950/5 rounded-lg overflow-hidden">
                <h3 className="orbitron text-xl font-black text-cyan-400 mb-4 tracking-widest flex items-center justify-between">
                  <span>{t('system.exp_system_monitor')}</span>
                  <button onClick={() => {
                    // 통계와 레코드 재조회
                    setIsLoadingStats(true);
                    import('../services/geminiService').then(({ fetchCaches, fetchVectorStats, fetchAllVectors }) => 
                      Promise.all([fetchCaches(), fetchVectorStats(gameId), fetchVectorStats(), fetchAllVectors(gameId), fetchAllVectors()])
                    ).then(([c, v, g, allv, allgv]) => { 
                      setCaches(c); 
                      setVectorStats(v); 
                      setGlobalVectorStats(g);
                      setVectorRecords(allv); 
                      setGlobalVectorRecords(allgv.filter(vec => vec.gameId !== gameId));
                    }).finally(() => setIsLoadingStats(false));
                  }} className="text-xs px-3 py-1 bg-cyan-900/50 border border-cyan-500 rounded hover:bg-cyan-500 hover:text-black transition-colors">{t('system.refresh')}</button>
                </h3>
                
                {isLoadingStats ? (
                  <div className="flex-1 flex items-center justify-center text-cyan-500/50 font-mono animate-pulse">{t('system.synchronizing_exp_data')}</div>
                ) : (
                  <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-8">
                    {/* 현재 세션 벡터 통계 */}
                    <div className="space-y-4">
                        <div className="flex flex-col gap-1">
                            <div className="flex justify-between items-center w-full">
                                <span className="orbitron text-cyan-600 tracking-[0.1em] text-[10px] font-bold">{t('system.vector_neural_database')}</span>
                            </div>
                            <span className="orbitron text-cyan-600/40 text-[8px] uppercase tracking-wider">{t('system.k007')}</span>
                        </div>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="bg-black/40 border border-cyan-900/50 p-3 rounded">
                                <div className="text-[9px] text-gray-500 mb-1">{t('system.total_memories')}</div>
                                <div className="text-xl font-black text-cyan-400">{vectorStats?.count || 0}</div>
                            </div>
                            <div className="bg-black/40 border border-cyan-900/50 p-3 rounded">
                                <div className="text-[9px] text-gray-500 mb-1">{t('system.user_vectors')}</div>
                                <div className="text-xl font-black text-white">{vectorStats?.userCount || 0}</div>
                            </div>
                            <div className="bg-black/40 border border-cyan-900/50 p-3 rounded">
                                <div className="text-[9px] text-gray-500 mb-1">{t('system.model_vectors')}</div>
                                <div className="text-xl font-black text-white">{vectorStats?.modelCount || 0}</div>
                            </div>
                            <div className="bg-black/40 border border-cyan-900/50 p-3 rounded">
                                <div className="text-[9px] text-gray-500 mb-1">{t('system.storage_size')}</div>
                                <div className="text-xl font-black text-yellow-500">
                                    {vectorStats && vectorStats.totalSize > 1024 * 1024 
                                        ? (vectorStats.totalSize / (1024 * 1024)).toFixed(2) + t('system.mb')
                                        : ((vectorStats?.totalSize || 0) / 1024).toFixed(2) + t('system.kb')}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 전체 DB 합계 */}
                    <div className="space-y-4">
                        <div className="orbitron text-red-500 tracking-[0.2em] flex flex-col">
                            <span className="text-[10px] font-bold flex items-center gap-2">
                                <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></span>{t('system.global_database_monitor')}
                            </span>
                            <span className="text-[8px] opacity-40 mt-1">{t('system.all_neural_sessions_combined')}</span>
                        </div>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="bg-black/40 border border-red-900/50 p-3 rounded">
                                <div className="text-[9px] text-gray-500 mb-1">{t('system.total_memories')}</div>
                                <div className="text-xl font-black text-red-400">{globalVectorStats?.count || 0}</div>
                            </div>
                            <div className="bg-black/40 border border-red-900/50 p-3 rounded">
                                <div className="text-[9px] text-gray-500 mb-1">{t('system.user_vectors')}</div>
                                <div className="text-xl font-black text-white">{globalVectorStats?.userCount || 0}</div>
                            </div>
                            <div className="bg-black/40 border border-red-900/50 p-3 rounded">
                                <div className="text-[9px] text-gray-500 mb-1">{t('system.model_vectors')}</div>
                                <div className="text-xl font-black text-white">{globalVectorStats?.modelCount || 0}</div>
                            </div>
                            <div className="bg-black/40 border border-red-900/50 p-3 rounded">
                                <div className="text-[9px] text-gray-500 mb-1">{t('system.storage_size')}</div>
                                <div className="text-xl font-black text-red-500">
                                    {globalVectorStats && globalVectorStats.totalSize > 1024 * 1024 
                                        ? (globalVectorStats.totalSize / (1024 * 1024)).toFixed(2) + t('system.mb')
                                        : ((globalVectorStats?.totalSize || 0) / 1024).toFixed(2) + t('system.kb')}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 레코드 미리보기 */}
                    <div className="space-y-4">
                        {/* 현재 세션 레코드 */}
                        <div className="border border-cyan-900/30 rounded bg-black/20 overflow-hidden">
                            <button 
                                onClick={() => setIsRecordsExpanded(!isRecordsExpanded)}
                                className="w-full bg-cyan-900/20 px-3 py-2 text-[9px] orbitron font-bold text-cyan-500 border-b border-cyan-900/30 flex justify-between items-center hover:bg-cyan-900/30 transition-colors"
                            >
                                <span className="flex items-center gap-2">
                                    <span className={`transform transition-transform duration-200 ${isRecordsExpanded ? 'rotate-90' : ''}`}>▶</span>{t('system.session_records_preview')}
                                </span>
                                <span>{isRecordsExpanded ? t('system.hide') : t('system.show')}</span>
                            </button>
                            
                            {isRecordsExpanded && (
                                <div className="max-h-[300px] overflow-y-auto custom-scrollbar p-2 space-y-2 animate-fade-in">
                                    {vectorRecords.length === 0 ? (
                                        <div className="text-center py-4 text-gray-600 font-mono text-[10px]">{t('system.no_records_for_this_session')}</div>
                                    ) : (
                                        vectorRecords.map((rect, i) => (
                                            <RecordCard 
                                                key={`session-${rect.id || i}`}
                                                rect={rect} 
                                                isExpanded={expandedRecordId === (rect.id || i)}
                                                onToggle={() => setExpandedRecordId(expandedRecordId === (rect.id || i) ? null : (rect.id || i))}
                                                isDeleting={isDeleting === rect.id}
                                                onDelete={async (e: any) => {
                                                    // 확인 후 벡터 삭제, 통계와 레코드 재조회
                                                    e.stopPropagation();
                                                    if (confirm(t('system.k008'))) {
                                                        const targetId = rect.id;
                                                        const targetGameId = rect.gameId || gameId;
                                                        setIsDeleting(targetId);
                                                        try {
                                                            const { removeVector, fetchVectorStats, fetchAllVectors } = await import('../services/geminiService');
                                                            await removeVector(targetGameId, targetId);
                                                            const [v, g, allv, allgv] = await Promise.all([
                                                                fetchVectorStats(gameId),
                                                                fetchVectorStats(),
                                                                fetchAllVectors(gameId),
                                                                fetchAllVectors()
                                                            ]);
                                                            setVectorStats(v);
                                                            setGlobalVectorStats(g);
                                                            setVectorRecords(allv);
                                                            setGlobalVectorRecords(allgv.filter(v => v.gameId !== gameId));
                                                            playSound('click');
                                                        } catch (err) {
                                                            alert(t('system.delete_error', { message: err instanceof Error ? err.message : String(err) }));
                                                        } finally {
                                                            setIsDeleting(null);
                                                        }
                                                    }
                                                }}
                                            />
                                        ))
                                    )}
                                </div>
                            )}
                        </div>

                        {/* 다른 세션 레코드 */}
                        <div className="border border-red-900/30 rounded bg-black/20 overflow-hidden">
                            <button 
                                onClick={() => setIsGlobalRecordsExpanded(!isGlobalRecordsExpanded)}
                                className="w-full bg-red-900/20 px-3 py-2 text-[9px] orbitron font-bold text-red-500 border-b border-red-900/30 flex justify-between items-center hover:bg-red-900/30 transition-colors"
                            >
                                <span className="flex items-center gap-2">
                                    <span className={`transform transition-transform duration-200 ${isGlobalRecordsExpanded ? 'rotate-90' : ''}`}>▶</span>{t('system.k009')}
                                </span>
                                <span>{isGlobalRecordsExpanded ? t('system.hide') : t('system.show')}</span>
                            </button>
                            
                            {isGlobalRecordsExpanded && (
                                <div className="max-h-[300px] overflow-y-auto custom-scrollbar p-2 space-y-2 animate-fade-in">
                                    {globalVectorRecords.length === 0 ? (
                                        <div className="text-center py-4 text-gray-600 font-mono text-[10px]">{t('system.no_global_records_from_other')}</div>
                                    ) : (
                                        globalVectorRecords.map((rect, i) => (
                                            <RecordCard 
                                                key={`global-${rect.gameId}-${rect.id}`}
                                                rect={rect} 
                                                isExpanded={expandedRecordId === `global-${rect.gameId}-${rect.id}`}
                                                onToggle={() => setExpandedRecordId(expandedRecordId === `global-${rect.gameId}-${rect.id}` ? null : `global-${rect.gameId}-${rect.id}`)}
                                                isDeleting={isDeleting === rect.id}
                                                onDelete={async (e: any) => {
                                                    // 확인 후 다른 세션 벡터 삭제, 통계와 레코드 재조회
                                                    e.stopPropagation();
                                                    if (confirm(t('system.k010'))) {
                                                        const targetId = rect.id;
                                                        const targetGameId = rect.gameId;
                                                        setIsDeleting(targetId);
                                                        try {
                                                            const { removeVector, fetchVectorStats, fetchAllVectors } = await import('../services/geminiService');
                                                            await removeVector(targetGameId, targetId);
                                                            const [v, g, allv, allgv] = await Promise.all([
                                                                fetchVectorStats(gameId),
                                                                fetchVectorStats(),
                                                                fetchAllVectors(gameId),
                                                                fetchAllVectors()
                                                            ]);
                                                            setVectorStats(v);
                                                            setGlobalVectorStats(g);
                                                            setVectorRecords(allv);
                                                            setGlobalVectorRecords(allgv.filter(v => v.gameId !== gameId));
                                                            playSound('click');
                                                        } catch (err) {
                                                            alert(t('system.delete_error', { message: err instanceof Error ? err.message : String(err) }));
                                                        } finally {
                                                            setIsDeleting(null);
                                                        }
                                                    }
                                                }}
                                                showGameId
                                            />
                                        ))
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* 캐시 목록 */}
                    <div className="space-y-3">
                        <div className="text-[10px] orbitron text-cyan-600 tracking-[0.2em]">{t('system.active_narrative_caches')}</div>
                        <div className="space-y-2">
                            {caches.length === 0 ? (
                            <div className="text-center text-gray-700 font-mono py-8 border border-dashed border-gray-800 rounded">{t('system.no_active_caches_found')}</div>
                            ) : (
                            caches.map((cache, idx) => {
                                const currentNames = getCurrentCacheNames ? getCurrentCacheNames() : { narrative: null, status: null };
                                const isNarrative = cache.name === currentNames.narrative;
                                const isStatus = cache.name === currentNames.status;
                                const isUsed = isNarrative || isStatus;
                                
                                return (
                                <div key={cache.name || idx} className={`p-3 rounded border font-mono text-xs ${isUsed ? 'bg-cyan-900/20 border-cyan-500' : 'bg-gray-900/30 border-gray-800'}`}>
                                    <div className="flex justify-between items-start mb-2 gap-2 overflow-hidden">
                                    <span className={`font-bold truncate break-all shrink min-w-0 ${isUsed ? 'text-cyan-400' : 'text-gray-500'}`}>{cache.name}</span>
                                    {isUsed && (
                                        <span className="px-2 py-0.5 bg-cyan-100 text-black font-black rounded-sm text-[8px] orbitron shrink-0">{t('system.live')}{isNarrative ? t('system.narrative') : t('system.status')})
                                        </span>
                                    )}
                                    </div>
                                    <div className="text-gray-500 grid grid-cols-2 gap-x-4 gap-y-1 text-[10px]">
                                    <div>{t('system.model')} <span className="text-gray-300">{cache.model}</span></div>
                                    <div>{t('system.tokens')} <span className="text-yellow-500 font-bold">{(cache.usageMetadata?.totalTokenCount || 0).toLocaleString()}</span></div>
                                    <div>{t('system.created')} <span className="text-gray-300">{new Date(cache.createTime).toLocaleString()}</span></div>
                                    <div>{t('system.expire')} <span className="text-gray-300">{new Date(cache.expireTime).toLocaleString()}</span></div>
                                    </div>
                                </div>
                                );
                            })
                            )}
                        </div>
                    </div>
                  </div>
                )}
            </div>
          )}

          {activeTab === 'ABOUT' && (
            <div className="animate-fade-in h-full flex flex-col items-center justify-center p-8 border-2 border-cyan-900/30 bg-cyan-950/5 rounded-lg text-center">
              <h3 className="orbitron text-3xl font-black tracking-tighter neon-text-pink">{t('system.game')} <span className="text-cyan-400 tracking-[0.2em]">{t('title.logo.year')}</span></h3>
              <div className="mt-8 w-full max-w-sm space-y-2 font-mono text-[11px] text-left">
                <div className="orbitron text-[10px] tracking-[0.3em] text-cyan-600 mb-2">{t('system.ai_module')}</div>
                <div className="flex justify-between border-b border-gray-800 pb-1"><span className="text-gray-500">{t('system.narrative')}</span><span className="text-gray-200">{catalog.models.narrative || '-'}</span></div>
                <div className="flex justify-between border-b border-gray-800 pb-1"><span className="text-gray-500">{t('system.status')}</span><span className="text-gray-200">{catalog.models.status || '-'}</span></div>
              </div>
              <p className="mt-10 max-w-md text-[10px] font-mono leading-relaxed text-gray-600">{t('system.k011')}<br />{t('system.k012')}
              </p>
            </div>
          )}

          {activeTab === 'EXPORT' && (
            <div className="animate-fade-in h-full flex flex-col items-center justify-center p-8 border-2 border-emerald-900/30 bg-emerald-950/5 rounded-lg">
                <div className={`text-5xl mb-6 transition-all duration-500 ${exportInfo?.status === 'COMPLETED' ? 'text-emerald-400 scale-110' : 'text-emerald-500 animate-pulse'}`}>
                  {exportInfo?.status === 'COMPLETED' ? '✓' : '⤓'}
                </div>
                <h3 className="orbitron text-2xl font-black text-emerald-400 mb-4 tracking-widest">{t('system.export_neural_log')}</h3>
                <p className="text-gray-400 font-mono text-sm max-w-md leading-relaxed text-center mb-8">{t('system.k013')}<br/><br/>{t('system.k014')}
                </p>

                {exportInfo && (
                  <div className="mb-8 p-4 border border-emerald-900/50 bg-black/40 rounded-md w-full max-w-sm animate-fade-in">
                    <div className="flex justify-between items-center mb-2">
                       <span className="text-[10px] orbitron text-emerald-600">{t('system.status')}</span>
                       <span className="text-[10px] orbitron text-emerald-400">{t('system.k015')}</span>
                    </div>
                    <div className="space-y-1 font-mono text-[11px]">
                      <div className="flex justify-between text-gray-500">
                        <span>{t('system.timestamp')}</span>
                        <span className="text-gray-300">{exportInfo.timestamp}</span>
                      </div>
                      <div className="flex justify-between text-gray-500">
                        <span>{t('system.file_size')}</span>
                        <span className="text-gray-300">{exportInfo.size}</span>
                      </div>
                      <div className="flex justify-between text-gray-500">
                        <span>{t('system.char_count')}</span>
                        <span className="text-gray-300">{exportInfo.chars.toLocaleString()}{t('system.chars')}</span>
                      </div>
                    </div>
                  </div>
                )}

                <button 
                  onClick={async () => { 
                    // 서버 메시지를 우선 내보내고, 실패 시 화면의 메시지로 대체. 완료 정보 갱신
                    playSound('click'); 
                    let exported: Message[] = messages;
                    try {
                      exported = (await gameApi.exportMessages(gameId)) as Message[];
                    } catch { /* 오프라인 또는 미로그인: 화면에 있는 메시지로 내보내기 */ }
                    const text = downloadChatHistory(exported, playerProfile.name);
                    if (text) {
                      const sizeInBytes = new Blob([text]).size;
                      const sizeStr = sizeInBytes > 1024 * 1024 
                        ? (sizeInBytes / (1024 * 1024)).toFixed(2) + ' MB'
                        : (sizeInBytes / 1024).toFixed(2) + ' KB';
                        
                      setExportInfo({
                        timestamp: new Date().toLocaleString(),
                        size: sizeStr,
                        chars: text.length,
                        status: 'COMPLETED'
                      });
                    }
                  }}
                  className="px-8 py-4 bg-emerald-600 hover:bg-emerald-500 text-black font-black orbitron text-sm tracking-[0.2em] rounded shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all transform hover:scale-105"
                >
                  {exportInfo?.status === 'COMPLETED' ? t('system.re_download_log_txt') : t('system.download_log_txt')}
                </button>
            </div>
          )}

          {activeTab === 'ARCHIVE' && (
            <div className="animate-fade-in h-full flex flex-col">
              <div className="mb-6 p-4 bg-cyan-950/20 border border-cyan-900/50 rounded-lg">
                <h3 className="orbitron text-cyan-400 font-bold tracking-widest mb-2 flex items-center gap-2">
                  <span className="text-xl">◫</span>{t('system.neural_archive')}
                </h3>
                <p className="text-gray-400 font-mono text-xs leading-relaxed mb-4">{t('system.k016')}
                </p>
                <div className="flex gap-2">
                  <button 
                    onClick={() => { playSound('click'); setArchiveView('RECENT'); }}
                    className={`px-3 py-1 text-[10px] font-bold orbitron border rounded transition-colors ${archiveView === 'RECENT' ? 'bg-cyan-900/50 border-cyan-400 text-cyan-400' : 'border-cyan-900/50 text-cyan-700 hover:border-cyan-600 hover:text-cyan-500'}`}
                  >{t('system.recent_logs')}
                  </button>
                  <button 
                    onClick={() => { playSound('click'); setArchiveView('ARCHIVED'); }}
                    className={`px-3 py-1 text-[10px] font-bold orbitron border rounded transition-colors ${archiveView === 'ARCHIVED' ? 'bg-cyan-900/50 border-cyan-400 text-cyan-400' : 'border-cyan-900/50 text-cyan-700 hover:border-cyan-600 hover:text-cyan-500'}`}
                  >{t('system.compressed')}
                  </button>
                  <button 
                    onClick={() => { playSound('click'); setArchiveView('ALL'); }}
                    className={`px-3 py-1 text-[10px] font-bold orbitron border rounded transition-colors ${archiveView === 'ALL' ? 'bg-cyan-900/50 border-cyan-400 text-cyan-400' : 'border-cyan-900/50 text-cyan-700 hover:border-cyan-600 hover:text-cyan-500'}`}
                  >{t('system.all_combined')}
                  </button>
                </div>
              </div>
              
              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-2">
                {archiveView === 'RECENT' && (
                  narrativeLog && narrativeLog.length > 0 ? (
                    narrativeLog.map((log, idx) => (
                      <div key={`recent-${idx}`} className="bg-black/60 border border-cyan-900/30 p-4 rounded-md relative overflow-hidden group hover:border-cyan-700 transition-colors">
                        <div className="absolute top-0 left-0 w-1 h-full bg-cyan-600/50 group-hover:bg-cyan-400 transition-colors"></div>
                        <div className="text-[10px] text-cyan-600 font-mono mb-2 tracking-widest flex justify-between">
                          <span>{t('system.recent_log')}{String(idx + 1).padStart(3, '0')}</span>
                          <span className="opacity-50">{t('system.uncompressed')}</span>
                        </div>
                        <div className="text-sm text-gray-300 leading-relaxed break-keep font-sans" dangerouslySetInnerHTML={{ __html: log }} />
                      </div>
                    ))
                  ) : (
                    <div className="flex flex-col items-center justify-center h-40 border-2 border-dashed border-cyan-900/30 rounded-lg text-cyan-900/50 font-mono">
                      <span className="text-3xl mb-2">◫</span>
                      <span>{t('system.no_recent_logs_found')}</span>
                    </div>
                  )
                )}

                {archiveView === 'ARCHIVED' && (
                  compressedMemories && compressedMemories.length > 0 ? (
                    compressedMemories.map((mem, idx) => (
                      <div key={`archived-${idx}`} className="bg-black/60 border border-cyan-900/30 p-4 rounded-md relative overflow-hidden group hover:border-cyan-700 transition-colors">
                        <div className="absolute top-0 left-0 w-1 h-full bg-cyan-600/50 group-hover:bg-cyan-400 transition-colors"></div>
                        <div className="text-[10px] text-cyan-600 font-mono mb-2 tracking-widest flex justify-between">
                          <span>{t('system.archive_file')}{String(idx + 1).padStart(3, '0')}</span>
                          <span className="opacity-50">{t('system.encrypted_log')}</span>
                        </div>
                        <div className="text-sm text-gray-300 leading-relaxed break-keep font-sans" dangerouslySetInnerHTML={{ __html: mem }} />
                      </div>
                    ))
                  ) : (
                    <div className="flex flex-col items-center justify-center h-40 border-2 border-dashed border-cyan-900/30 rounded-lg text-cyan-900/50 font-mono">
                      <span className="text-3xl mb-2">◫</span>
                      <span>{t('system.no_archived_memories_found')}</span>
                    </div>
                  )
                )}

                {archiveView === 'ALL' && (
                  <>
                    {fullNarrativeLog && fullNarrativeLog.length > 0 ? (
                      fullNarrativeLog.map((log, idx) => (
                        <div key={`all-log-${idx}`} className="bg-black/60 border border-cyan-900/30 p-4 rounded-md relative overflow-hidden group hover:border-cyan-700 transition-colors">
                          <div className="absolute top-0 left-0 w-1 h-full bg-cyan-600/50 group-hover:bg-cyan-400 transition-colors"></div>
                          <div className="text-[10px] text-cyan-600 font-mono mb-2 tracking-widest flex justify-between">
                            <span>{t('system.raw_log')}{String(idx + 1).padStart(3, '0')}</span>
                            <span className="opacity-50">{t('system.uncompressed')}</span>
                          </div>
                          <div className="text-sm text-gray-300 leading-relaxed break-keep font-sans" dangerouslySetInnerHTML={{ __html: log }} />
                        </div>
                      ))
                    ) : (
                      <div className="flex flex-col items-center justify-center h-40 border-2 border-dashed border-cyan-900/30 rounded-lg text-cyan-900/50 font-mono">
                        <span className="text-3xl mb-2">◫</span>
                        <span>{t('system.no_raw_logs_found')}</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="h-2 bg-gradient-to-r from-cyan-900 via-black to-cyan-900"></div>
      </div>
      
      <style>{`
        @keyframes fade-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fade-in { animation: fade-in 0.3s ease-out forwards; }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        @keyframes scan { 0% { left: -100%; } 100% { left: 100%; } }
        .animate-scan { animation: scan 1.5s linear infinite; }
        @keyframes glitch-text { 
          0% { transform: translate(0); text-shadow: 2px 0 red, -2px 0 blue; } 
          20% { transform: translate(-2px, 2px); } 
          40% { transform: translate(2px, -2px); text-shadow: -2px 0 red, 2px 0 blue; } 
          100% { transform: translate(0); } 
        }
        .animate-glitch-text { animation: glitch-text 0.15s infinite linear; }
      `}</style>
    </div>
  );
};

export default SystemModal;
