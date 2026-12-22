import React, { useEffect, useState } from 'react';
import { useAppUpdate } from './update/useAppUpdate';
import UpdateBanner from './components/UpdateBanner';
import { getEasterEggTheme } from './utils/easterEggLogic';
import StatusDisplay from './components/StatusDisplay';
import ChatMessage from './components/ChatMessage';
import PlayerSetup from './components/PlayerSetup';
import SystemModal from './components/SystemModal';
import TitleScreen from './components/TitleScreen';
import SaveLoadScreen from './components/SaveLoadScreen';
import NoaMascot from './components/NoaMascot';
import ChoiceBar from './components/ChoiceBar';
import DevTurnMonitor from './components/DevTurnMonitor';
import { playSound } from './audio';
import { useServerGame } from './hooks/useServerGame';
import { GateProvider, CastProvider } from './gate/GateContext';
import { useIsDesktop } from './hooks/useIsDesktop';
import { CREDIT_REQUIRED_EVENT, OWN_KEY_PROBLEM_EVENT, OWN_KEY_REQUIRED_EVENT } from './api/client';
import { useCredits } from './shop/useCredits';
import CreditBadge from './components/CreditBadge';
import ProfileCard from './components/ProfileCard';
import AccountSettings from './components/AccountSettings';
import ShopScreen from './shop/ShopScreen';
import OwnKeyModal from './shop/OwnKeyModal';
import LoadingOverlay from './components/LoadingOverlay';
import SplashScreen from './components/SplashScreen';
import IndoorSplash from './components/IndoorSplash';
import Live2dSplash from './components/Live2dSplash';
import { t } from './ui/textStore';

// 모드 전환 연출에 쓰는 ASCII 아트 (Noa / 반토르 / 케스트럴)
const ASCII_NOA_BUNNY = `
      (\\__/)
      ( •ㅅ•)
      / 　 〉
     (  > < )
    NOA_OVERRIDE
`;

const ASCII_VANTOR = `
    VANTOR
   [=======]
    |  M  |
   [=======]
   OVERRIDE
`;

const ASCII_KESTREL_TREE = `
         / \\
        / | \\
       / / \\ \\
      /_/__ _\\_\\
         | |
    CORE_RESTORE
`;

/**
 * [1] 앱 루트 컴포넌트
 *
 * 서버가 준 view(useServerGame)를 그대로 그린다. 타이틀 화면이면 타이틀만 렌더링, 그 외에는 채팅/상태/오버레이 화면.
 */
const App: React.FC = () => {
  /** 포스터 진입 화면을 지났는지 (앱을 열 때마다 처음 한 번 보인다) */
  const [splashDone, setSplashDone] = useState(false);
  const [devModeClickCount, setDevModeClickCount] = useState(0);
  const [isDevModeActive, setIsDevModeActive] = useState(false);

  /** [2] 개발자 모드 토글 (제목의 2100 을 5회 클릭하면 켜짐/꺼짐, 효과음 구분) */
  const handleDevModeClick = () => {
    if (!progress.developer) return;   // 개발자 도구는 서버가 허용한 계정(관리자)만 사용 가능
    const newCount = devModeClickCount + 1;
    setDevModeClickCount(newCount);
    if (newCount >= 5) {
      if (isDevModeActive) {
        setIsDevModeActive(false);
        playSound('click');
      } else {
        setIsDevModeActive(true);
        playSound('jack-in');
      }
      setDevModeClickCount(0);
    }
  };

  const {
    messages,
    input,
    setInput,
    isLoading,
    isUpdatingStatus,
    isCreatingNPC,
    loadingProgress,
    currentStatus,
    isSidebarOpen,
    setIsSidebarOpen,
    isCompressingMemory,
    playerProfile,
    gameId,
    viewportHeight,
    showTitle,
    setShowTitle,
    showSetup,
    setShowSetup,
    showSystemModal,
    setShowSystemModal,
    isGameOver,
    gameOverReason,
    gameOverContext,
    showDeathDetail,
    setShowDeathDetail,
    pass2FailedData,
    isEasterEggUnlocked,
    isEasterEggActive,
    isRowanEasterEggUnlocked,
    isRowanEasterEggActive,
    isHackingTransition,
    transitionTarget,
    transitionType,
    noaMilestoneMessage,
    setNoaMilestoneMessage,
    milestoneSource,
    chatEndRef,
    derivedCoreData,
    extraNpcs,
    manual,
    remoteBusy,
    remoteTyping,
    syncNotice,
    handleInputChange,
    handleCompositionStart,
    handleCompositionEnd,
    cast,
    isCustomProfile,
    isNeuralSynced,
    seenMilestones,
    handleSaveToSlot,
    handleLoadFromSlot,
    isLoadingGame,
    prefetchContinue,
    handleDeleteSlot,
    handleStartGame,
    handlePromoteNPC,
    handleAddCustomNPC,
    handleDeleteNPCFromMemory,
    handleSend,
    handleChoice,
    pendingChoice,
    handleRetryStatus,
    handleSkipStatus,
    handleResetGame,
    isInitializing,
    getCurrentCacheNames,
    gate,
    progress,
    progressReady,
    hasContinue,
    handleContinue,
  } = useServerGame();

  // 서버가 개발자 도구를 허용하지 않는 계정이면 켜져 있던 개발자 모드도 끈다
  useEffect(() => { if (!progress.developer) setIsDevModeActive(false); }, [progress.developer]);
  const isDesktop = useIsDesktop();
  const appUpdate = useAppUpdate({
    onTitle: showTitle,            // 타이틀 화면은 잃을 것이 없음 (타이틀 중에는 설정 폼이 열리지 않음)
    quiet: !input.trim() && !isLoading && !isUpdatingStatus && !isCreatingNPC && !remoteBusy && !pass2FailedData && !showSetup,
  });

  // 상점: 크레딧 잔액은 게임 화면 상단 바에만 표시(타이틀은 깔끔하게 유지), 크레딧이 모자라면(402 CREDIT_REQUIRED) 안내와 함께 자동으로 연다, 턴이 끝날 때마다 잔액 갱신
  const { credits, reload: reloadCredits } = useCredits();
  const [shop, setShop] = useState<{ notice?: string } | null>(null);
  const [showAccount, setShowAccount] = useState(false);
  useEffect(() => {
    const open = () => setShop({ notice: t('app.credit_required') });
    window.addEventListener(CREDIT_REQUIRED_EVENT, open);
    return () => window.removeEventListener(CREDIT_REQUIRED_EVENT, open);
  }, []);
  useEffect(() => { if (!isLoading && !isUpdatingStatus) reloadCredits(); }, [isLoading, isUpdatingStatus, reloadCredits]);
  const shopLayer = shop ? <ShopScreen credits={credits} notice={shop.notice} onClose={() => setShop(null)} /> : null;

  // 사용자 API 키 등록 창: 크레딧이 소진되어 게임을 진행할 수 없을 때(402 OWN_KEY_REQUIRED)나 등록한 키에 문제가 있을 때 서버 안내와 함께 연다
  const [ownKey, setOwnKey] = useState<{ notice?: string } | null>(null);
  useEffect(() => {
    const onRequired = () => setOwnKey({ notice: t('apikey.required_notice') });
    const onProblem = (e: Event) => setOwnKey({ notice: (e as CustomEvent<string>).detail });
    window.addEventListener(OWN_KEY_REQUIRED_EVENT, onRequired);
    window.addEventListener(OWN_KEY_PROBLEM_EVENT, onProblem);
    return () => {
      window.removeEventListener(OWN_KEY_REQUIRED_EVENT, onRequired);
      window.removeEventListener(OWN_KEY_PROBLEM_EVENT, onProblem);
    };
  }, []);
  const ownKeyLayer = ownKey ? <OwnKeyModal notice={ownKey.notice} onOpenShop={() => { setOwnKey(null); setShop({}); }} onClose={() => setOwnKey(null)} /> : null;

  // 불러오기 로딩 화면: 타이틀과 게임 화면 어디서 불러와도 위에 덮인다.
  // 화면(타이틀, 게임)이 바뀌어도 로딩 화면이 사라지지 않도록 모든 화면의 같은 위치(마지막 자식)에 둔다 (화면 안쪽에 두면 전환 때 다시 만들어져 100% 연출 없이 끊긴다)
  // 불러오기, 새 게임 생성, 캐릭터 생성이 모두 같은 로딩 화면을 쓰고 종류에 따라 문구만 다르다
  const loadingKind = isCreatingNPC ? 'npc' : isInitializing ? 'create' : 'load';
  const loadingLayer = <LoadingOverlay active={isLoadingGame || isInitializing || isCreatingNPC} kind={loadingKind} />;
  const withLoading = (screen: React.ReactNode) => <>{screen}{loadingLayer}</>;

  // 시작 화면 (앱을 열 때마다 한 번, 터치하면 이어하기를 미리 준비하고 타이틀로). 종류는 서버가 해금 여부와 이용자의 선택으로 정한다
  if (showTitle && !splashDone) {
    // 어떤 시작 화면인지 알기 전에 기본 포스터를 먼저 보이면 곧바로 다른 화면으로 바뀐다: 진행 정보를 받을 때까지 같은 어두운 배경만 둔다
    if (!progressReady) return withLoading(<div className="cpsp-wait" aria-hidden="true" />);
    const onEnter = () => Promise.all([document.fonts?.ready, hasContinue ? prefetchContinue() : undefined]);
    const onDone = () => setSplashDone(true);
    const variant = progress.splashVariant;
    const indoorLabels = { tags: [progress.texts?.['splash.indoor.tag.r1a'] ?? '', progress.texts?.['splash.indoor.tag.noa'] ?? ''] as [string, string], sync: progress.texts?.['splash.indoor.sync'] ?? '' };
    return withLoading(
      variant === 'live2d' ? <Live2dSplash videoUrl="/api/game/title-video" stillUrl="/api/game/title-art?variant=live2d" onEnter={onEnter} onDone={onDone} />
        : variant === 'indoor' ? <IndoorSplash artUrl="/api/game/title-art?variant=indoor" labels={indoorLabels} onEnter={onEnter} onDone={onDone} />
          : <SplashScreen titleArt={progress.titleArt} revealLabel={progress.texts?.['splash.poster.hudReveal']} onEnter={onEnter} onDone={onDone} />
    );
  }

  // 타이틀 화면 (새 배포 배너, 동기화 안내 포함)
  if (showTitle) return withLoading(
    <>
      {shopLayer}
      {ownKeyLayer}
      {showAccount && <AccountSettings onClose={() => setShowAccount(false)} onOpenKey={() => { setShowAccount(false); setOwnKey({}); }} progress={progress} />}
      {appUpdate.available && <UpdateBanner onReload={appUpdate.reload} />}
      <TitleScreen onStart={() => { setShowSetup(true); setShowTitle(false); }} onLoad={(id) => handleLoadFromSlot(id)} onContinue={handleContinue} hasContinue={hasContinue} progress={progress} onDelete={handleDeleteSlot} onOpenAccount={() => setShowAccount(true)} />
      {syncNotice && (
        <div className="fixed top-4 inset-x-0 z-[300] flex justify-center px-4 pointer-events-none" role="status" aria-live="polite">
          <span className="orbitron text-[10px] tracking-[0.25em] text-cyan-300 bg-black/80 border border-cyan-500/40 px-4 py-2">⟳ {syncNotice}</span>
        </div>
      )}
    </>
  );


  /**
   * [3] 입력창 키 처리 (Enter 전송 규칙)
   *
   * 데스크톱: Enter 전송, Shift+Enter 줄바꿈. 터치 기기: Enter 는 줄바꿈 (전송 버튼 사용). Ctrl/Cmd+Enter 는 어디서나 전송.
   * 한/일/중 IME 조합 중에는 Enter 가 조합 확정일 뿐이므로 전송 금지.
   */
  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    if ((isDesktop && !e.shiftKey) || e.ctrlKey || e.metaKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return withLoading(
    <GateProvider gate={gate}>
    <CastProvider cast={cast}>
    <div className={`flex flex-col glitch-bg text-gray-200 overflow-hidden relative ${getEasterEggTheme(isRowanEasterEggActive ? 'ROWAN' : isEasterEggActive ? 'NOA' : 'DEFAULT')}`} style={{ height: viewportHeight }}>
      {appUpdate.available && <UpdateBanner onReload={appUpdate.reload} />}
      {shopLayer}
      {ownKeyLayer}
      {showAccount && <AccountSettings onClose={() => setShowAccount(false)} onOpenKey={() => { setShowAccount(false); setOwnKey({}); }} progress={progress} />}
      {noaMilestoneMessage && !isGameOver && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-6 bg-black/60 backdrop-blur-xl animate-fade-in">
           <div className={`w-full max-w-md bg-black border-2 p-8 rounded-lg relative overflow-hidden group ${
              milestoneSource === 'ROWAN' ? 'border-[#fcee0a] shadow-[0_0_50px_rgba(252,238,10,0.4)]' : 
              milestoneSource === 'ECHO' ? 'border-orange-500 shadow-[0_0_50px_rgba(249,115,22,0.4)]' :
              'border-[#00ff9d] shadow-[0_0_50px_rgba(0,255,157,0.4)]'}`}>
              <div className={`absolute top-0 left-0 w-full h-1 animate-scan ${
                milestoneSource === 'ROWAN' ? 'bg-[#fcee0a]' : 
                milestoneSource === 'ECHO' ? 'bg-orange-500' :
                'bg-[#00ff9d]'}`}></div>
              <div className={`orbitron text-xs mb-6 tracking-widest font-black flex items-center gap-2 ${
                milestoneSource === 'ROWAN' ? 'text-[#fcee0a]' : 
                milestoneSource === 'ECHO' ? 'text-orange-400' :
                'text-[#00ff9d]'}`}>
                 <span className={`w-2 h-2 rounded-full animate-pulse ${
                   milestoneSource === 'ROWAN' ? 'bg-[#fcee0a]' : 
                   milestoneSource === 'ECHO' ? 'bg-orange-500' :
                   'bg-[#00ff9d]'}`}></span>
                 {milestoneSource === 'ROWAN' ? t('secret.rowan.system_override_rowan') : 
                  milestoneSource === 'ECHO' ? t('secret.echo.neural_archive_unlocked_echo') :
                  t('secret.noa.critical_system_override_noa')}
              </div>
              <div className={`text-sm md:text-base font-mono leading-relaxed mb-8 ${
                milestoneSource === 'ROWAN' ? 'text-[#fcee0a]' : 
                milestoneSource === 'ECHO' ? 'text-orange-400' :
                'text-[#00ff9d]'}`}>
                 <span className="opacity-60 text-[10px] block mb-2">&gt; {
                   milestoneSource === 'ROWAN' ? t('secret.rowan.admin_message_incoming') : 
                   milestoneSource === 'ECHO' ? t('secret.echo.restore_access_granted') :
                   t('secret.noa.incoming_voice_sync')}</span>
                 {noaMilestoneMessage.split('\n\n').map((part, i) => (
                   <div key={i} className={part.startsWith('[') 
                     ? `mb-4 font-black p-3 rounded border-l-4 bg-white/5 ${
                       milestoneSource === 'ROWAN' ? 'border-[#fcee0a]' : 
                       milestoneSource === 'ECHO' ? 'border-orange-500' :
                       'border-[#00ff9d]'}` 
                     : 'italic pl-2'}>
                     {part}
                   </div>
                 ))}
              </div>
              <button onClick={() => { playSound('click'); setNoaMilestoneMessage(null); }} className={`w-full py-4 font-black orbitron text-xs tracking-[0.2em] hover:bg-white transition-all ${
                milestoneSource === 'ROWAN' ? 'bg-[#fcee0a] text-black shadow-[0_0_20px_rgba(252,238,10,0.3)]' : 
                milestoneSource === 'ECHO' ? 'bg-orange-500 text-black shadow-[0_0_20px_rgba(249,115,22,0.3)]' :
                'bg-[#00ff9d] text-black shadow-[0_0_20px_rgba(0,255,157,0.3)]'}`}>{t('app.dismiss_link_msg')}</button>
           </div>
        </div>
      )}
      {showDeathDetail && (
        <div className="fixed inset-0 z-[200] bg-black/98 p-4 md:p-8 flex flex-col items-center justify-center animate-fade-in backdrop-blur-xl" onClick={() => setShowDeathDetail(false)}>
            <div className="w-full max-w-4xl bg-red-950/20 border border-red-500/50 p-6 md:p-10 rounded shadow-[0_0_100px_rgba(255,0,0,0.3)] relative overflow-hidden flex flex-col max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
              <div className="absolute top-0 left-0 w-full h-1 bg-red-600 animate-scan"></div>
              <div className="flex justify-between items-center mb-6 border-b border-red-900 pb-4">
                <h3 className="orbitron text-red-500 font-black text-lg md:text-2xl tracking-tighter uppercase">{t('app.death_log')}</h3>
                <button onClick={() => setShowDeathDetail(false)} className="text-red-500 hover:text-white transition-colors orbitron text-[10px] font-bold border border-red-900 px-3 py-1 bg-red-950/40 tracking-widest">{t('app.k001')}</button>
              </div>
              <div className="overflow-y-auto flex-1 custom-scrollbar">
                <p className="text-gray-200 font-mono text-base md:text-2xl leading-relaxed whitespace-pre-wrap italic pb-4">"{gameOverContext}"</p>
              </div>
            </div>
        </div>
      )}
      {isGameOver && (
        <div className="fixed inset-0 z-[110] bg-black/95 flex flex-col items-center justify-center p-6 backdrop-blur-sm overflow-y-auto">
          <div className="text-center mb-6 animate-fade-in max-w-3xl w-full px-4 pt-20 pb-10">
            <h2 className="orbitron text-3xl md:text-5xl font-black text-red-600 mb-2 animate-pulse drop-shadow-[0_0_20px_rgba(255,0,0,0.5)]">{gameOverReason}</h2>
            <div className="h-px w-full bg-gradient-to-r from-transparent via-red-900 to-transparent mb-6"></div>
            {gameOverContext && (
              <div onClick={() => { playSound('click'); setShowDeathDetail(true); }} className="bg-red-950/10 border border-red-900/20 p-5 rounded mb-8 font-mono text-sm md:text-base text-gray-400 italic leading-relaxed shadow-[inset_0_0_30px_rgba(255,0,0,0.1)] relative overflow-hidden group cursor-pointer hover:bg-red-900/20 hover:border-red-500 transition-all">
                <div className="absolute top-0 left-0 w-full h-0.5 bg-red-600/30 group-hover:bg-red-500 animate-scan"></div>
                <p className="line-clamp-4">"{gameOverContext}"</p>
                <div className="text-[9px] orbitron text-red-500 mt-2 font-bold tracking-widest opacity-60">{t('app.k006')}</div>
              </div>
            )}
          </div>
          <div className="w-full max-w-4xl h-[45vh] md:h-[55vh] border border-red-900/30 rounded-lg overflow-hidden shadow-[0_0_50px_rgba(255,0,0,0.1)] bg-black/40">
            <SaveLoadScreen mode="load" onLoad={handleLoadFromSlot} onDelete={handleDeleteSlot} onClose={handleResetGame} embedded={true} />
          </div>
          <button onClick={handleResetGame} className="mt-8 mb-10 text-gray-600 hover:text-red-500 orbitron text-[10px] tracking-widest transition-colors">{t('app.k007')}</button>
        </div>
      )}
      {isHackingTransition && !isGameOver && (
          <div className={`fixed inset-0 z-[100] bg-black/95 flex flex-col items-center justify-center p-6 font-mono overflow-hidden transition-colors duration-300 ${transitionTarget ? (transitionType === 'ROWAN' ? 'text-[#fcee0a]' : 'text-[#00ff9d]') : 'text-[#ff003c]'}`}>
              <div className="absolute inset-0 opacity-20 pointer-events-none bg-[linear-gradient(rgba(0,255,157,0.2)_1px,transparent_1px)] bg-[size:100%_3px] animate-scan-lines"></div>
              <div className="text-4xl md:text-6xl font-black orbitron tracking-tighter animate-glitch-text mb-2">{transitionTarget ? t('secret.egg.system_override') : t('app.reverting_core')}</div>
              <pre className="text-[8px] md:text-[12px] leading-[1] font-mono whitespace-pre animate-pulse transition-all duration-300 transform scale-150 md:scale-[2.5] mb-12 select-none">
                  {transitionTarget ? (transitionType === 'ROWAN' ? ASCII_VANTOR : ASCII_NOA_BUNNY) : ASCII_KESTREL_TREE}
              </pre>
          </div>
      )}
      {showSetup && <PlayerSetup initialProfile={playerProfile} progress={progress} onComplete={handleStartGame} onCancel={() => { setShowSetup(false); setShowTitle(true); }} isInitial={true} />}
      {showSystemModal && (
        <SystemModal 
          liveCoreData={derivedCoreData}
          extraNpcs={extraNpcs}
          manual={manual}
          playerProfile={playerProfile} 
          npcs={currentStatus.npcs} 
          allEncounteredNPCs={currentStatus.allEncounteredNPCs}
          relationships={currentStatus.relationships} 
          npcMemory={currentStatus.npcMemory}
          isCreatingNPC={isCreatingNPC}
          onAddCustomNPC={handleAddCustomNPC} 
          onPromoteNPC={handlePromoteNPC}
          onClose={() => setShowSystemModal(false)} 
          onReset={handleResetGame} 
          onSave={handleSaveToSlot} 
          onLoad={handleLoadFromSlot} 
          onDelete={handleDeleteSlot} 
          onDeleteNPCFromMemory={handleDeleteNPCFromMemory}
          isEasterEggActive={isEasterEggActive}
          isRowanEasterEggActive={isRowanEasterEggActive}
          isNeuralSynced={isNeuralSynced}
          messages={messages}
          compressedMemories={currentStatus.compressedMemories}
          narrativeLog={currentStatus.narrativeLog}
          fullNarrativeLog={currentStatus.fullNarrativeLog}
          isDevModeActive={isDevModeActive}
          gameId={gameId}
          getCurrentCacheNames={getCurrentCacheNames}
          seenMilestones={seenMilestones}
        />
      )}
      <header className="h-16 border-b border-pink-900/30 flex items-center justify-between px-4 md:px-6 bg-black/80 backdrop-blur-md z-30 shrink-0 relative">
        <div className="flex items-center gap-3">
          {/* 로고를 누르면 상태창(프로필 포함)이 열리고 닫힌다. 화면을 깔끔하게 두려고 기본은 닫힘 */}
          <button type="button" aria-label={t('app.k009')} aria-pressed={isSidebarOpen} onClick={() => { playSound('click'); setIsSidebarOpen(!isSidebarOpen); }}
            className={`w-8 h-8 rounded flex items-center justify-center neon-border animate-pulse shrink-0 transition-all active:scale-90 ${isEasterEggActive ? 'bg-cyan-600 shadow-[0_0_10px_#00ff9d]' : isRowanEasterEggActive ? 'bg-yellow-600 shadow-[0_0_10px_#fcee0a]' : 'bg-pink-600'}`}>
            <span className="text-white font-bold text-xs">{isEasterEggActive ? t('secret.noa.rx') : isRowanEasterEggActive ? t('secret.rowan.mx') : t('app.cp')}</span>
          </button>
          {/* 큰 화면(lg~)에서는 제목을 상단 바 가운데에 한 줄로, 모바일은 두 줄로 CP 옆에 */}
          <div className="title-scan relative px-1 py-1 flex flex-col justify-center lg:absolute lg:left-1/2 lg:top-1/2 lg:-translate-x-1/2 lg:-translate-y-1/2">
            <h1 className={`title-font tracking-[0.04em] leading-[1.1] flex flex-col items-start gap-1 lg:flex-row lg:items-baseline lg:gap-4 whitespace-nowrap ${isEasterEggActive ? 'text-[#00f3ff]' : isRowanEasterEggActive ? 'text-yellow-400' : 'text-[#ff0055]'}`}>
              <span className="title-neon text-base md:text-2xl lg:text-3xl font-bold [-webkit-text-stroke:0.7px_currentColor]">{isEasterEggActive || isRowanEasterEggActive
                ? <>
                    {/* 넓은 화면(lg~)은 풀어 쓴 이름, 좁은 화면은 약자 (상단 바가 밀리지 않게). 두 문구 모두 서버가 준다 */}
                    <span className="hidden lg:inline">{isEasterEggActive ? t('secret.noa.title_long') : t('secret.rowan.title_long')}</span>
                    <span className="lg:hidden">{isEasterEggActive ? t('secret.noa.title_short') : t('secret.rowan.title_short')}</span>
                  </>
                : t('app.title')}</span>
              <span onClick={handleDevModeClick} className={`${isEasterEggActive ? 'text-pink-400' : isRowanEasterEggActive ? 'text-black bg-yellow-400 px-1 rounded-sm' : 'text-white'} title-2100 text-[11px] md:text-base lg:text-xl font-bold tracking-[0.1em] cursor-pointer select-none active:scale-90 active:opacity-70 transition-all inline-block`}>2100</span>
            </h1>
          </div>
        </div>
        <div className="flex gap-2 items-center min-w-0 shrink">
            <CreditBadge credits={credits} onOpen={() => setShop({})} />
            <button onClick={() => { playSound('click'); setShowSystemModal(true); }} className="px-3 md:px-4 py-2 text-[9px] md:text-[10px] orbitron font-bold border border-cyan-900 rounded bg-cyan-950/30 text-cyan-400 hover:bg-cyan-900/50 hover:border-cyan-500 hover:text-white transition-all shadow-[0_0_100px_rgba(0,243,255,0.15)]">{t('app.system')}</button>
        </div>
      </header>
      
      {isCompressingMemory && (
          <div className="w-full bg-yellow-500/10 border-b border-yellow-500/30 text-yellow-500 text-[10px] md:text-xs font-mono py-1.5 px-4 flex items-center justify-between shrink-0 z-20">
              <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-yellow-500 rounded-full animate-ping"></div>
                  <span className="tracking-widest">{t('app.k010')}</span>
              </div>
              <div className="animate-spin text-yellow-500">⚙</div>
          </div>
      )}

      <div className="flex flex-1 overflow-hidden relative">
        {isSidebarOpen && (
          <div className="absolute inset-0 z-40 flex">
            <div className="w-80 h-full bg-black/95 p-6 border-r border-cyan-900 overflow-y-auto shadow-2xl animate-slide-right custom-scrollbar">
              <ProfileCard onOpenSettings={() => setShowAccount(true)} />
              <StatusDisplay status={currentStatus} playerProfile={playerProfile} seenMilestones={seenMilestones} liveCoreData={derivedCoreData} isRowanEasterEggActive={isRowanEasterEggActive} />
            </div>
            <div className="flex-1" onClick={() => setIsSidebarOpen(false)}></div>
          </div>
        )}
        <main className="flex-1 flex flex-col min-w-0 bg-black/20">
          <div className="flex-1 overflow-y-auto p-4 md:p-8 custom-scrollbar">
           <div className="mx-auto w-full max-w-4xl space-y-4">
            {messages.map((msg, idx) => <ChatMessage key={idx} message={msg} isRowanEasterEggActive={isRowanEasterEggActive} isDeveloperMode={isDevModeActive} gameId={gameId} />)}
            {isLoading && !pass2FailedData && (
              <div className="flex justify-start mb-6 w-full max-w-md">
                <div className="bg-gray-900/80 border-l-2 border-cyan-500 p-4 rounded-lg w-full">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex gap-1"><div className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce"></div><div className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce [animation-delay:0.1s]"></div><div className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce [animation-delay:0.2s]"></div></div>
                    <span className="text-[10px] orbitron text-cyan-500 animate-pulse">{t('app.processing_thoughts')}{loadingProgress}%</span>
                  </div>
                </div>
              </div>
            )}
            {isUpdatingStatus && !pass2FailedData && (
              <div className="flex justify-start mb-6 w-full max-w-md">
                <div className="bg-gray-900/80 border-l-2 border-yellow-500 p-4 rounded-lg w-full">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex gap-1"><div className="w-1.5 h-1.5 bg-yellow-400 rounded-full animate-bounce"></div><div className="w-1.5 h-1.5 bg-yellow-400 rounded-full animate-bounce [animation-delay:0.1s]"></div><div className="w-1.5 h-1.5 bg-yellow-400 rounded-full animate-bounce [animation-delay:0.2s]"></div></div>
                    <span className="text-[10px] orbitron text-yellow-500 animate-pulse">{t('app.updating_status_data')}</span>
                  </div>
                </div>
              </div>
            )}
            {pass2FailedData && (
              <div className="flex justify-start mb-6 w-full max-w-md">
                <div className="bg-red-900/80 border-l-2 border-red-500 p-4 rounded-lg w-full">
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-bold text-red-400">{t('app.k011')}</span>
                    <span className="text-[10px] text-red-300">{t('app.k012')}</span>
                    <div className="flex gap-2 mt-2">
                      <button 
                        onClick={handleRetryStatus}
                        disabled={isLoading || isUpdatingStatus}
                        className="flex-1 bg-red-800 hover:bg-red-700 text-white text-[10px] py-1.5 px-3 rounded transition-colors disabled:opacity-50"
                      >
                        {isUpdatingStatus ? t('app.k013') : t('app.k014')}
                      </button>
                      <button 
                        onClick={handleSkipStatus}
                        disabled={isLoading || isUpdatingStatus}
                        className="bg-gray-800 hover:bg-gray-700 text-gray-300 text-[10px] py-1.5 px-3 rounded transition-colors disabled:opacity-50"
                      >{t('app.k015')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div className="h-24 md:h-32 w-full" />
            <div ref={chatEndRef} />
           </div>
          </div>

          <div className="p-4 md:p-6 bg-black/60 border-t border-cyan-900/20 backdrop-blur-lg relative">
            {(remoteBusy || remoteTyping || syncNotice) && (
              <div className="max-w-4xl mx-auto mb-3 text-center" role="status" aria-live="polite">
                {remoteBusy ? (
                  <span className="orbitron text-[10px] tracking-[0.25em] text-yellow-500 animate-pulse">{t('app.k016')}</span>
                ) : remoteTyping ? (
                  <span className="orbitron text-[10px] tracking-[0.25em] text-gray-400">{t('app.k017')}</span>
                ) : (
                  <span className="orbitron text-[10px] tracking-[0.25em] text-cyan-400">⟳ {syncNotice}</span>
                )}
              </div>
            )}
            {pendingChoice && <ChoiceBar onChoose={handleChoice} busy={isLoading || isUpdatingStatus || remoteBusy} />}
            <div className={`max-w-4xl mx-auto flex gap-3 relative ${pendingChoice ? 'hidden' : ''}`}>
              <NoaMascot activeMode={isRowanEasterEggActive ? 'ROWAN' : isEasterEggActive ? 'NOA' : 'DEFAULT'} playerName={playerProfile.name} texts={progress.texts} />
              
              <textarea value={input} onChange={(e) => handleInputChange(e.target.value)} onCompositionStart={handleCompositionStart} onCompositionEnd={(e) => handleCompositionEnd(e.currentTarget.value)} onKeyDown={handleInputKeyDown} placeholder={isDesktop ? t('app.k018') : t('app.k019')} className={`flex-1 bg-black/80 border border-cyan-900/50 rounded-lg py-3 px-4 text-white focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all resize-none min-h-[56px] max-h-32 custom-scrollbar font-mono text-sm`} rows={1} />
              <button onClick={handleSend} disabled={isLoading || isUpdatingStatus || remoteBusy || !input.trim() || !!pass2FailedData} className={`w-14 h-14 rounded-lg border flex items-center justify-center transition-all disabled:opacity-30 disabled:cursor-not-allowed shrink-0 group ${isEasterEggActive ? 'bg-cyan-950/40 border-[#00ff9d] text-[#00ff9d] hover:bg-[#00ff9d] hover:text-black shadow-[0_0_15px_rgba(0,255,157,0.3)]' : isRowanEasterEggActive ? 'bg-yellow-950/40 border-[#fcee0a] text-[#fcee0a] hover:bg-[#fcee0a] hover:text-black shadow-[0_0_15px_rgba(252,238,10,0.3)]' : 'bg-[#ff003c]/20 border-[#ff003c] text-[#ff003c] hover:bg-[#ff003c] hover:text-black shadow-[0_0_10px_rgba(255,0,60,0.3)]'}`}>
                {isEasterEggActive ? (
                  <svg viewBox="0 0 100 100" className="w-10 h-10 transform group-hover:scale-110" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M30 40 C30 10, 45 10, 45 40" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round"/>
                    <path d="M70 40 C70 10, 55 10, 55 40" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round"/>
                    <circle cx="50" cy="62" r="22" stroke="currentColor" strokeWidth="4" fill="none"/>
                    <circle cx="42" cy="58" r="4" fill="#ff66cc"/>
                    <circle cx="58" cy="58" r="4" fill="#ff66cc"/>
                    <path d="M48 68 L52 72 M52 68 L48 72" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                ) : isRowanEasterEggActive ? (
                  <svg viewBox="0 0 100 100" className="w-10 h-10 transform group-hover:scale-110" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect width="100" height="100" fill="currentColor" opacity="0.1"/>
                    <path d="M25 75 L25 50 L40 75 L60 75 L75 50 L75 75" fill="currentColor" stroke="currentColor" strokeWidth="5" strokeLinejoin="round"/>
                    <path d="M35 35 L50 60 L65 35 Z" fill="currentColor"/>
                  </svg>
                ) : (
                  <svg viewBox="0 0 100 100" className="w-8 h-8 transform group-hover:scale-110" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M50 85 L50 40 M50 65 L30 50 M50 65 L70 50 M50 45 L35 35 M50 45 L65 35" stroke="currentColor" strokeWidth="6" strokeLinecap="round"/>
                    <circle cx="50" cy="30" r="8" fill="currentColor" />
                    <circle cx="30" cy="50" r="8" fill="currentColor" />
                    <circle cx="70" cy="50" r="8" fill="currentColor" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </main>
      </div>
      <style>{`
        @keyframes slide-right { from { transform: translateX(-100%); } to { transform: translateX(0); } }
        .animate-slide-right { animation: slide-right 0.3s ease-out forwards; }
        @keyframes scan-lines { from { background-position: 0 0; } to { background-position: 0 100%; } }
        .animate-scan-lines { animation: scan-lines 0.2s infinite linear; }
        @keyframes glitch-text { 0% { transform: translate(0); text-shadow: 2px 0 red, -2px 0 blue; } 20% { transform: translate(-2px, 2px); } 40% { transform: translate(2px, -2px); text-shadow: -2px 0 red, 2px 0 blue; } 100% { transform: translate(0); } }
        .animate-glitch-text { animation: glitch-text 0.15s infinite linear; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fade-in { animation: fadeIn 0.8s ease-out forwards; }
        @keyframes scan { 0% { left: -100%; } 100% { left: 100%; } }
        .animate-scan { animation: scan 1s linear infinite; }
        @keyframes loading {
          0% { transform: translateX(-100%); }
          50% { transform: translateX(0); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
    </CastProvider>
    </GateProvider>
  );
};

export default App;
