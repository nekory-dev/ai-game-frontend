
import { useSlotsTick } from '../sync/slotsTick';
import React, { useEffect, useState } from 'react';
import { SaveData, GameStatus, Message } from '../types';
import { gameApi, SlotPreview, maskTokens } from '../api/gameApi';
import { playSound } from '../audio';
import { useText } from '../ui/textStore';

interface SaveLoadScreenProps {
  mode: 'save' | 'load' | 'manage';
  onSave?: (slotId: number) => void | Promise<void>;
  onLoad?: (slotId: number) => void | Promise<void>;
  onDelete: (slotId: number) => void | Promise<void>;
  onClose: () => void;
  embedded?: boolean;
}

export const SLOT_COUNT = 10;

/**
 * [1] 서버 슬롯 미리보기를 화면용 SaveData 로 변환
 *
 * 미리보기는 서버가 가림 처리한 값이므로 messages 는 maskTokens 로 토큰 치환 후 사용할 것.
 */
const toSaveData = (p: SlotPreview): SaveData => ({
  gameId: p.sessionId,
  profile: p.profile,
  messages: maskTokens(p.messages) as Message[],
  status: { tier: p.status.tier, vitality: p.status.vitality, neuralStability: p.status.neuralStability } as GameStatus,
  timestamp: p.timestamp,
  liveCoreData: [],
  isEasterEggActive: p.isEasterEggActive,
  isRowanEasterEggActive: p.isRowanEasterEggActive,
});

/**
 * [1-1] 켜진 뒤 일정 시간이 지나도 계속 켜져 있을 때만 true 가 되는 값 (짧은 대기에서 표시가 깜빡이지 않게 함)
 */
const useDelayedFlag = (on: boolean, delayMs: number): boolean => {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!on) { setShown(false); return undefined; }
    const id = window.setTimeout(() => setShown(true), delayMs);
    return () => window.clearTimeout(id);
  }, [on, delayMs]);
  return shown;
};

/** [2] 세이브 슬롯 화면 (저장/불러오기/관리 모드, 슬롯 10개 + 자동저장 1개) */
const SaveLoadScreen: React.FC<SaveLoadScreenProps> = ({ mode, onSave, onLoad, onDelete, onClose, embedded = false }) => {
  const { t } = useText();
  const slotsTick = useSlotsTick();   // 다른 기기의 저장/삭제 반영용
  const [slots, setSlots] = useState<(SaveData | null)[]>([]);
  const [autoSave, setAutoSave] = useState<SaveData | null>(null);
  const [version, setVersion] = useState(0); 
  const [isProcessing, setIsProcessing] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'delete' | null>(null);   // 처리 중인 동작 (대기 표시 문구용)
  const [listLoading, setListLoading] = useState(true);                          // 슬롯 목록 조회 중
  const [storageUsage, setStorageUsage] = useState<{ used: number, total: number, percent: number }>({ used: 0, total: SLOT_COUNT, percent: 0 });
  
  // 확인 대기 중인 슬롯과 동작 (slotIndex -2 는 자동저장 삭제 확인)
  const [confirmState, setConfirmState] = useState<{
    slotIndex: number;
    action: 'overwrite' | 'delete';
  } | null>(null);

  /** [3] 서버에서 슬롯 미리보기와 자동저장 조회 (version, slotsTick 변경 시 재조회) */
  useEffect(() => {
    let cancelled = false;
    setListLoading(true);
    (async () => {
      const bySlot: (SaveData | null)[] = Array(SLOT_COUNT).fill(null);
      let auto: SaveData | null = null;
      try {
        for (const preview of await gameApi.slots()) {
          if (preview.slot === -1) auto = toSaveData(preview);
          else if (preview.slot >= 1 && preview.slot <= SLOT_COUNT) bySlot[preview.slot - 1] = toSaveData(preview);
        }
      } catch (e) {
        console.error('Could not read the save slots', e);
      }
      if (cancelled) return;
      setListLoading(false);
      setSlots(bySlot);
      setAutoSave(auto);
      const used = bySlot.filter(Boolean).length;
      setStorageUsage({ used, total: SLOT_COUNT, percent: (used / SLOT_COUNT) * 100 });
    })();
    return () => { cancelled = true; };
  }, [version, slotsTick]);

  /**
   * [4] 저장 버튼 클릭 처리
   *
   * 빈 슬롯이면 확인 없이 즉시 저장, 사용 중이면 덮어쓰기 확인 상태로 전환.
   */
  const handleSaveClick = (slotIndex: number) => {
    if (isProcessing) return;
    if (slots[slotIndex] === null) {
      performAction(slotIndex, 'save');
      return;
    }
    playSound('click');
    setConfirmState({ slotIndex, action: 'overwrite' });
  };

  /** [5] 슬롯 삭제 확인 상태로 전환 */
  const handleDeleteClick = (slotIndex: number) => {
    if (isProcessing) return;
    playSound('click');
    setConfirmState({ slotIndex, action: 'delete' });
  };

  /**
   * [6] 불러오기 버튼 클릭 처리
   *
   * slotIndex -1 은 자동저장(서버 슬롯 -1), 그 외는 0 기반 인덱스를 서버 슬롯 번호(+1)로 변환.
   */
  const handleLoadClick = (slotIndex: number) => {
    if (!onLoad || isProcessing) return;
    if (slotIndex === -1 && autoSave) {
        playSound('jack-in');
        onLoad(-1);
        return;
    }
    if (slots[slotIndex] === null) return;
    playSound('jack-in');
    onLoad(slotIndex + 1);
  };

  /** [7] 자동저장 삭제 확인 상태로 전환 (slotIndex -2) */
  const handleAutoDeleteClick = () => {
    if (isProcessing) return;
    playSound('click');
    setConfirmState({ slotIndex: -2, action: 'delete' });
  };

  /**
   * [8] 저장/삭제 실행
   *
   * 중복 실행 차단, 성공/실패와 무관하게 확인 상태 해제 후 슬롯 목록 재조회.
   * slotIndex -2 는 자동저장(서버 슬롯 -1)으로 변환.
   */
  const performAction = async (slotIndex: number, actionType: 'save' | 'delete') => {
    if (isProcessing) return;
    setIsProcessing(true);
    setBusyAction(actionType);
    const slotId = slotIndex === -2 ? -1 : slotIndex + 1;

    try {
        if (actionType === 'save' && onSave) {
            playSound('click');
            await onSave(slotId);
        } else if (actionType === 'delete') {
            playSound('error'); // 삭제 효과음
            await onDelete(slotId);
        }
    } catch (e) {
        console.error(`Storage action ${actionType} failed:`, e);
    } finally {
        setConfirmState(null);
        setIsProcessing(false);
        setBusyAction(null);
        setVersion(prev => prev + 1); // 슬롯 재조회 트리거
    }
  };

  // 목록 조회, 저장, 삭제 중에는 슬롯 영역 안에서만 대기 표시를 한다 (화면 전체를 막지 않으므로 다른 탭으로 이동할 수 있다).
  // 짧게 끝나는 경우에는 깜빡이지 않도록 잠시 지난 뒤에 보인다
  const waiting = listLoading || isProcessing;
  const showWait = useDelayedFlag(waiting, 250);
  const waitLabel = isProcessing ? t(busyAction === 'delete' ? 'slot.wait.delete' : 'slot.wait.save') : t('slot.wait.list');

  // embedded 면 부모 영역을 채우고, 아니면 전체 화면 모달로 표시
  const wrapperClass = embedded 
    ? "w-full h-full flex flex-col" 
    : "fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4 backdrop-blur-md";
    
  const containerClass = embedded
    ? "w-full h-full overflow-hidden flex flex-col"
    : "w-full max-w-5xl bg-gray-900 border border-cyan-900 rounded-lg shadow-2xl flex flex-col max-h-[90vh] relative overflow-hidden";

  return (
    <div className={wrapperClass}>
      <div className={containerClass}>
        
        {/* 배경 워터마크 */}
        {!embedded && (
          <div className="absolute top-[5%] left-[-2%] text-[20rem] font-black orbitron text-cyan-500/5 select-none pointer-events-none z-0 tracking-tighter leading-none uppercase">
            {t('slot.watermark')}
          </div>
        )}
        
        {/* 헤더 (embedded 가 아닐 때만) */}
        {!embedded && (
          <div className="flex flex-col border-b border-cyan-900 bg-black/80 relative z-20">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-3 md:p-6 gap-3">
              <h2 className="text-base md:text-2xl orbitron font-bold text-cyan-400 tracking-widest flex items-center gap-2 md:gap-4">
                <span className="w-3 h-3 md:w-4 md:h-4 bg-cyan-500 rounded-full shadow-[0_0_15px_#00f3ff] animate-pulse"></span>
                <span className="whitespace-pre-wrap sm:whitespace-nowrap">{t('slot.header.title')}</span>
              </h2>
              <button 
                onClick={() => { playSound('click'); onClose(); }}
                className="flex items-center gap-2 px-3 py-1.5 md:px-5 md:py-2.5 bg-red-950/30 border border-red-500/50 text-red-500 hover:bg-red-500 hover:text-black transition-all orbitron text-[9px] md:text-xs font-bold shadow-[0_0_10px_rgba(255,0,0,0.1)] hover:shadow-[0_0_20px_rgba(255,0,0,0.4)] whitespace-nowrap shrink-0"
              >
                <span className="text-xs md:text-sm">↩</span> 
                <span>{t('slot.back')}</span>
              </button>
            </div>
            {/* 슬롯 사용량 바 (70% 초과 노랑, 90% 초과 빨강) */}
            <div className="px-4 pb-3 flex items-center gap-3">
              <span className="text-[9px] orbitron text-gray-400 shrink-0">{t('slot.banks.label')}</span>
              <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden border border-white/5">
                <div 
                  className={`h-full transition-all duration-500 ${storageUsage.percent > 90 ? 'bg-red-500' : storageUsage.percent > 70 ? 'bg-yellow-500' : 'bg-cyan-500'}`}
                  style={{ width: `${storageUsage.percent}%` }}
                ></div>
              </div>
              <span className={`text-[9px] font-mono tracking-tighter shrink-0 ${storageUsage.percent > 90 ? 'text-red-400 animate-pulse' : 'text-gray-500'}`}>
                {storageUsage.used} / {storageUsage.total} {t('slot.banks.count')}
              </span>
            </div>
          </div>
        )}

        {/* 슬롯 그리드 (대기 표시는 이 영역 위에만 덮는다) */}
        <div className="relative flex-1 min-h-0 flex flex-col">
        {showWait && waiting && (
          <div className="absolute inset-0 z-30 bg-black/85 flex flex-col items-center justify-center p-6 font-mono" role="status" aria-live="polite">
            <div className="orbitron text-base md:text-2xl font-black tracking-tighter animate-pulse mb-4 text-cyan-400 text-center">{waitLabel}</div>
            <div className="w-64 h-2 bg-cyan-900/30 rounded-full overflow-hidden border border-cyan-500/30">
              <div className="h-full bg-cyan-500 animate-[loading_2s_ease-in-out_infinite]"></div>
            </div>
            {embedded && <div className="mt-4 text-[10px] orbitron tracking-[0.3em] text-cyan-700 text-center">{t('slot.wait.hint')}</div>}
          </div>
        )}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-3 gap-6 custom-scrollbar content-start">
          {/* 자동저장 슬롯 (데이터가 없어도 항상 표시) */}
          <div 
            className={`relative flex flex-col h-[320px] border-2 rounded-lg p-4 transition-all ${
                autoSave 
                ? 'border-orange-500 bg-orange-950/20 shadow-[0_0_15px_rgba(249,115,22,0.1)]' 
                : 'border-gray-800 bg-black/40 grayscale opacity-60'
            }`}
          >
            <div className={`absolute top-0 right-2 text-6xl font-black orbitron select-none z-0 ${autoSave ? 'text-white/5' : 'text-white/2'}`}>
              {t('slot.auto.badge')}
            </div>
            
            <div className="relative z-10 flex-1 flex flex-col">
              {confirmState?.slotIndex === -2 ? (
                 <div className="flex-1 flex flex-col items-center justify-center text-center animate-pulse">
                    <div className="text-red-500 text-4xl mb-2">⚠</div>
                    <h3 className="text-red-500 font-bold orbitron text-lg mb-1">{t('slot.auto.eraseTitle')}</h3>
                    <p className="text-gray-400 text-xs mb-6 px-2">{t('slot.auto.eraseBody')}</p>
                    <button
                        onClick={() => performAction(-2, 'delete')}
                        disabled={isProcessing}
                        className={`w-full py-3 font-bold orbitron text-sm shadow-[0_0_15px_#ff0000] mb-3 transition-all transform hover:scale-105 ${isProcessing ? 'bg-gray-700 text-gray-500' : 'bg-red-600 text-white hover:bg-red-500'}`}
                    >
                        {isProcessing ? t('common.processing') : t('common.confirm')}
                    </button>
                    <button
                        onClick={() => setConfirmState(null)}
                        disabled={isProcessing}
                        className="w-full py-2 border border-gray-600 text-gray-400 text-xs hover:border-gray-400 hover:text-white transition-colors disabled:opacity-30"
                    >{t('common.cancel')}</button>
                </div>
              ) : (
                autoSave ? (
                    <>
                        <div className="mb-4 pb-4 border-b border-orange-500/20">
                            <div className="flex justify-between items-start mb-1">
                                <span className="text-[10px] text-orange-500 font-bold tracking-wider">{t('slot.auto.title')}</span>
                                <span className="text-[10px] text-gray-500">{new Date(autoSave.timestamp).toLocaleTimeString()}</span>
                            </div>
                            <h3 className="text-xl font-bold text-white orbitron truncate">{autoSave.profile.name}</h3>
                            <div className="text-xs text-gray-400 mt-1">{t('slot.summary', { tier: autoSave.status.tier, age: autoSave.profile.age })}</div>
                        </div>
                        <div className="flex-1 mb-4">
                            <p className="text-[10px] text-gray-500 mb-1">{t('slot.auto.previous')}</p>
                            <p className="text-xs text-orange-100/70 italic line-clamp-4 leading-relaxed bg-black/30 p-2 rounded border border-orange-500/10">
                                "{autoSave.messages[autoSave.messages.length - 1]?.content.slice(0, 100).replace(/\n/g, ' ') || t('slot.noData')}..."
                            </p>
                        </div>
                        <div className="grid grid-cols-2 gap-2 mt-auto">
                            {(mode === 'load' || mode === 'manage') && (
                                <button
                                    onClick={() => handleLoadClick(-1)}
                                    className="col-span-2 py-3 bg-orange-500 text-black font-black text-[11px] hover:bg-orange-400 transition-all uppercase tracking-widest shadow-[0_0_15px_rgba(249,115,22,0.3)]"
                                >{t('slot.auto.resume')}</button>
                            )}
                            {mode === 'manage' && (
                                <button
                                    onClick={handleAutoDeleteClick}
                                    className="col-span-2 py-1.5 border border-red-900/30 text-red-600 text-[9px] hover:bg-red-900/50 hover:text-red-300 transition-all uppercase tracking-widest mt-1"
                                >{t('slot.auto.purge')}</button>
                            )}
                        </div>
                    </>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-gray-700">
                        <span className="text-4xl mb-4 opacity-20">⌛</span>
                        <span className="text-[10px] orbitron tracking-[0.2em] mb-1">{t('slot.auto.noneTitle')}</span>
                        <span className="text-[8px] text-gray-500 text-center px-4 leading-tight opacity-50">{t('slot.auto.noneBody')}</span>
                    </div>
                )
              )}
            </div>
          </div>

          {slots.map((data, idx) => {
            const isConfirming = confirmState?.slotIndex === idx;
            const confirmAction = confirmState?.action;

            return (
              <div 
                key={`${idx}-${version}`} 
                className={`relative flex flex-col h-[320px] border-2 rounded-lg p-4 transition-all ${
                  isConfirming 
                    ? 'border-red-500 bg-red-950/20 shadow-[0_0_20px_rgba(255,0,0,0.2)]'
                    : data 
                      ? 'border-cyan-700 bg-cyan-950/20 shadow-[0_0_15px_rgba(0,243,255,0.05)]' 
                      : 'border-gray-800 bg-black/40 border-dashed'
                }`}
              >
                {/* 슬롯 번호 배경 */}
                <div className={`absolute top-0 right-2 text-6xl font-black orbitron select-none z-0 ${isConfirming ? 'text-red-900/20' : 'text-white/5'}`}>
                  0{idx + 1}
                </div>

                {/* 슬롯 내용 */}
                <div className="relative z-10 flex-1 flex flex-col">
                  {/* 덮어쓰기/삭제 확인 화면 */}
                  {isConfirming ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center animate-pulse">
                      <div className="text-red-500 text-4xl mb-2">⚠</div>
                      <h3 className="text-red-500 font-bold orbitron text-lg mb-1">
                        {t(confirmAction === 'overwrite' ? 'slot.overwrite.title' : 'slot.erase.title')}
                      </h3>
                      <p className="text-gray-400 text-xs mb-6 px-2">
                        {t(confirmAction === 'overwrite' ? 'slot.overwrite.body' : 'slot.erase.body')}
                      </p>

                      <button
                        onClick={() => performAction(idx, confirmAction === 'overwrite' ? 'save' : 'delete')}
                        disabled={isProcessing}
                        className={`w-full py-3 font-bold orbitron text-sm shadow-[0_0_15px_#ff0000] mb-3 transition-all transform hover:scale-105 ${isProcessing ? 'bg-gray-700 text-gray-500' : 'bg-red-600 text-white hover:bg-red-500'}`}
                      >
                        {isProcessing ? t('common.processing') : t('common.confirm')}
                      </button>
                      <button
                        onClick={() => setConfirmState(null)}
                        disabled={isProcessing}
                        className="w-full py-2 border border-gray-600 text-gray-400 text-xs hover:border-gray-400 hover:text-white transition-colors disabled:opacity-30"
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  ) : (
                    /* 일반 화면 */
                    data ? (
                      <>
                        <div className="mb-4 pb-4 border-b border-white/10">
                          <div className="flex justify-between items-start mb-1">
                            <span className="text-[10px] text-cyan-500 font-bold tracking-wider">{t('slot.identity')}</span>
                            <span className="text-[10px] text-gray-500">{new Date(data.timestamp).toLocaleDateString()}</span>
                          </div>
                          <h3 className="text-xl font-bold text-white orbitron truncate">{data.profile.name}</h3>
                          <div className="flex items-center gap-2 mt-1">
                            <p className="text-xs text-gray-400">
                              {t('slot.summary', { tier: data.status.tier, age: data.profile.age })}
                            </p>
                            {data.isRowanEasterEggActive && (
                              <span className="text-[8px] bg-yellow-500 text-black px-1 font-black orbitron rounded-sm animate-pulse shadow-[0_0_5px_#fcee0a]">{t('secret.rowan.badge.rowan')}</span>
                            )}
                            {data.isEasterEggActive && (
                              <span className="text-[8px] bg-cyan-500 text-black px-1 font-black orbitron rounded-sm animate-pulse shadow-[0_0_5px_#00ff9d]">{t('secret.noa.badge.noa')}</span>
                            )}
                          </div>
                        </div>

                        <div className="flex-1 mb-4">
                          <p className="text-[10px] text-gray-500 mb-1">{t('slot.lastMemory')}</p>
                          <p className="text-xs text-cyan-100/80 italic line-clamp-4 leading-relaxed bg-black/30 p-2 rounded border border-white/5">
                            "{data.messages[data.messages.length - 1]?.content.slice(0, 100).replace(/\n/g, ' ') || t('slot.noData')}..."
                          </p>
                        </div>

                        {/* 모드별 동작 버튼 */}
                        <div className="grid grid-cols-2 gap-2 mt-auto">
                          {(mode === 'save' || mode === 'manage') && (
                            <button
                              onClick={() => handleSaveClick(idx)}
                              className={`${mode === 'manage' ? 'col-span-1' : 'col-span-2'} py-2 bg-cyan-900/40 border border-cyan-500 text-cyan-400 font-bold text-[10px] hover:bg-cyan-500 hover:text-black transition-all uppercase tracking-wider`}
                            >
                              {t('slot.save')}
                            </button>
                          )}
                          {(mode === 'load' || mode === 'manage') && (
                            <button
                              onClick={() => handleLoadClick(idx)}
                              className={`${mode === 'manage' ? 'col-span-1' : 'col-span-2'} py-2 bg-green-900/40 border border-green-500 text-green-400 font-bold text-[10px] hover:bg-green-500 hover:text-black transition-all uppercase tracking-wider`}
                            >
                              {t('slot.load')}
                            </button>
                          )}
                          
                          <button
                            onClick={() => handleDeleteClick(idx)}
                            className="col-span-2 py-1.5 border border-red-900/30 text-red-600 text-[9px] hover:bg-red-900/50 hover:text-red-300 hover:border-red-500 transition-all uppercase tracking-widest mt-1"
                          >
                            {t('slot.format')}
                          </button>
                        </div>
                      </>
                    ) : (
                      // 빈 슬롯
                      <div className="flex-1 flex flex-col items-center justify-center text-gray-600">
                        <span className="text-4xl mb-4 opacity-50">∅</span>
                        <span className="text-xs orbitron tracking-[0.2em] mb-8">{t('slot.empty')}</span>
                        
                        {mode === 'save' || mode === 'manage' ? (
                          <button
                            onClick={() => handleSaveClick(idx)}
                            className="w-full py-4 border border-dashed border-gray-600 text-gray-400 text-xs hover:border-cyan-500 hover:text-cyan-400 hover:bg-cyan-950/30 transition-all uppercase tracking-wider"
                          >
                            {t('slot.saveNew')}
                          </button>
                        ) : null}
                      </div>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
};

export default SaveLoadScreen;
