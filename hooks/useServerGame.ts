import { setTextLayer, t } from '../ui/textStore';
import { useState, useEffect, useRef, useMemo } from 'react';
import { Message, GameStatus, PlayerProfile, Relationship, CoreDataEntry } from '../types';
import { useCatalog, isPresetName } from '../catalog/useCatalog';
import { useDeviceSync, SyncEvent } from '../sync/useDeviceSync';
import { CLIENT_ID, PROGRESS_CHANGED_EVENT } from '../api/client';
import { bumpSlots } from '../sync/slotsTick';
import { ApiError } from '../api/client';
import { announceOwnKeyProblem } from '../api/userKeyApi';
import {
  gameApi, GameView, GameViewBase, TurnDelta, ServerMessage, Popup, GameEvent, GateFlags, LOCKED_GATE, Progress, maskTokens,
} from '../api/gameApi';
import { playSound } from '../audio';
import { soundDelayAfter } from '../ui/loadingTiming';

// view 수신 전 기본 상태
const EMPTY_STATUS: GameStatus = {
  tier: 15, vitality: 100, neuralStability: 85, injuries: '', threatLevel: '', survivalChance: 0,
  npcs: [], allEncounteredNPCs: [], relationships: [], narrativeLog: [], compressedMemories: [], npcMemory: {},
};

/** 시작 화면을 보여 주기 전에 계정 진행 정보를 기다리는 최대 시간 (ms) */
const PROGRESS_WAIT_MS = 2500;

const NO_PROGRESS: Progress = { highestNoaAffinity: 0, isEasterEggUnlocked: false, isRowanEasterEggUnlocked: false, hasSavedGame: false };

/** [1] 오류 객체에서 표시용 메시지 추출 (Error 가 아니면 'Unknown') */
/** 크레딧 부족(402 CREDIT_REQUIRED) 또는 사용자 키 필요(402 OWN_KEY_REQUIRED) 여부: 상점이나 키 등록 창이 안내 문구와 함께 열리므로 별도 오류 알림을 만들지 않는다 */
/** 응답 생성 중 거절(409 SESSION_BUSY): 서버가 모드별로 고른 문구를 반환, 해당 없으면 null */
const busyNotice = (error: unknown): string | null =>
  error instanceof ApiError && error.status === 409 && error.code === 'SESSION_BUSY' ? error.message : null;

const isCreditRequired = (error: unknown) => error instanceof ApiError && error.status === 402 && (error.code === 'CREDIT_REQUIRED' || error.code === 'OWN_KEY_REQUIRED');

/** 요청이 끊겼거나(시간 초과, 네트워크 오류) 다른 요청과 겹친(409) 경우: 서버는 이미 끝냈을 수 있어 서버 상태를 다시 확인해야 한다 */
const isInterrupted = (error: unknown) =>
  (error instanceof ApiError && (error.code === 'TIMEOUT' || error.status === 409)) || error instanceof TypeError;

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Unknown');

/**
 * [2] 서버 메시지 -> 화면 메시지 변환
 *
 * 서사 본문(content)은 토큰 유지 (채팅이 글리치 효과로 표시). thinking/status 는 마스킹.
 */
const toMessage = (m: ServerMessage): Message => ({
  ...m,
  thinking: m.thinking === undefined ? undefined : maskTokens(m.thinking),
  statusThinking: m.statusThinking === undefined ? undefined : maskTokens(m.statusThinking),
  status: m.status === undefined ? undefined : maskTokens(m.status),
});

/**
 * [3] 신규 서버 메시지 병합
 *
 * 낙관적 메시지(__optimistic)는 제거. 서버 번호(seq)가 같으면 최신 버전으로 교체, 없으면 뒤에 추가.
 */
const mergeMessages = (current: Message[], appended: ServerMessage[]): Message[] => {
  const next = current.filter(m => !(m as any).__optimistic);
  const index = new Map<number, number>();
  next.forEach((m, i) => { if ((m as ServerMessage).seq !== undefined) index.set((m as ServerMessage).seq, i); });
  for (const m of appended) {
    const at = index.get(m.seq);
    if (at !== undefined) next[at] = toMessage(m);
    else { index.set(m.seq, next.length); next.push(toMessage(m)); }
  }
  return next;
};

// 프리셋도 view 도 없을 때의 빈 프로필
const EMPTY_PROFILE: PlayerProfile = { name: '', age: '', gender: '', tier: '', cyberware: '', background: '' };

/**
 * [4] 서버 관리 게임 상태 훅
 *
 * 화면 상태는 전부 서버가 준 view 에서 파생. 반환 형태는 이전 훅과 동일하게 유지 (화면 코드 변경 최소화).
 * SSE(useDeviceSync)로 다른 기기의 진행/입력 초안을 동기화.
 *
 * @returns 화면 상태, 파생 값, 핸들러 묶음
 */
export const useServerGame = () => {
  const catalog = useCatalog();
  // ---- 게임 상태 (전부 서버 기준)
  const [view, setView] = useState<GameViewBase | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [flagsOverride, setFlagsOverride] = useState<GameViewBase['flags'] | null>(null);
  const [progress, setProgress] = useState<Progress>(NO_PROGRESS);
  /** 계정 진행 정보를 처음 받았거나(실패 포함) 기다리는 한계가 지났는지. 그 전에는 어떤 시작 화면을 보여 줄지 몰라 시작 화면을 그리지 않는다 */
  const [progressReady, setProgressReady] = useState(false);
  const [hasContinue, setHasContinue] = useState(false);

  // ---- 화면 상태
  const [input, setInput] = useState('');
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [viewportHeight, setViewportHeight] = useState('100dvh');
  const [showTitle, setShowTitle] = useState(true);
  const [showSetup, setShowSetup] = useState(true);
  const [showSystemModal, setShowSystemModal] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  /** 저장본 불러오기나 이어하기 요청이 진행 중 (로딩 화면 표시, 중복 요청 방지) */
  const [isLoadingGame, setIsLoadingGame] = useState(false);
  const loadingGame = useRef(false);
  /** 진입 화면에서 미리 받아 둔 현재 게임 (30초 안에 이어하기를 누르면 바로 연다, 다른 기기가 바꾸면 버린다) */
  const continuePrefetch = useRef<{ at: number; view: GameView } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isCreatingNPC, setIsCreatingNPC] = useState(false);
  const [showDeathDetail, setShowDeathDetail] = useState(false);
  const [popupQueue, setPopupQueue] = useState<Popup[]>([]);
  const [isHackingTransition, setIsHackingTransition] = useState(false);
  const [transitionTarget, setTransitionTarget] = useState(false);
  const [transitionType, setTransitionType] = useState<'NOA' | 'ROWAN'>('NOA');

  const chatEndRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  // 다른 기기 변경 동기화용 상태
  const [remoteBusyFlag, setRemoteBusy] = useState(false);     // 다른 기기가 게임 처리 중 (이벤트 기준)
  const [pendingStale, setPendingStale] = useState(false);     // 대기 중인 상태 패스가 너무 오래 방치됨
  const [syncNotice, setSyncNotice] = useState('');
  const viewRef = useRef<GameViewBase | null>(null);
  const screenRef = useRef({ gameStarted: false, isLoading: false, isUpdatingStatus: false });
  const [remoteTyping, setRemoteTyping] = useState(false);
  const inputRef = useRef('');
  const messageCountRef = useRef(0);
  const lastLocalEditAt = useRef(0);
  const lastRemoteDraft = useRef('');   // 다른 기기에서 받아 입력창에 넣은 텍스트
  const pushedDraft = useRef('');       // 이 기기가 마지막으로 다른 기기에 전달한 텍스트
  const composing = useRef(false);      // IME(한글 등) 조합 중
  const draftTimer = useRef<number | undefined>(undefined);
  const typingTimer = useRef<number | undefined>(undefined);
  const syncing = useRef(false);        // resync 진행 중 (중복 실행 방지)
  const resyncAgain = useRef(false);
  const gameOverAnnounced = useRef(false);

  // 렌더마다 최신 값을 ref 에 복사 (이벤트 콜백이 오래된 값을 보지 않도록)
  const sessionId = view?.sessionId ?? '';
  viewRef.current = view;
  inputRef.current = input;
  messageCountRef.current = messages.length;
  screenRef.current = { gameStarted, isLoading, isUpdatingStatus };
  const flags = flagsOverride ?? view?.flags ?? null;
  const gate: GateFlags = view?.gate ?? LOCKED_GATE;
  const playerProfile: PlayerProfile = view?.profile ?? catalog.presets[0] ?? EMPTY_PROFILE;
  const currentStatus: GameStatus = view?.status ?? EMPTY_STATUS;
  const derivedCoreData: CoreDataEntry[] = view?.coreData ?? [];

  const isEasterEggActive = flags?.isEasterEggActive ?? false;
  const isRowanEasterEggActive = flags?.isRowanEasterEggActive ?? false;
  const isEasterEggUnlocked = (flags?.isEasterEggUnlocked ?? false) || progress.isEasterEggUnlocked;
  const isRowanEasterEggUnlocked = (flags?.isRowanEasterEggUnlocked ?? false) || progress.isRowanEasterEggUnlocked;

  // 서사는 나왔지만 상태 패스를 아직 시도하지 않은 경우: 다른 기기가 처리 중일 가능성이 높음.
  // 실패가 아니므로 재시도 버튼을 띄우지 않는다. 일정 시간 변화가 없을 때(그 기기가 닫힘)만 실패로 취급.
  const pass2Pending = !!flags?.pass2Failed && !!flags?.pass2Pending;
  const statusPendingElsewhere = pass2Pending && !pendingStale && !isLoading && !isUpdatingStatus;
  const remoteBusy = remoteBusyFlag || statusPendingElsewhere;

  // 현재 턴에서 서버가 아직 끝내지 못한 작업 (서사는 받았고 상태 패스가 실패한 상태). 재시도/건너뛰기 UI 표시 조건
  const pass2FailedData = flags?.pass2Failed && (!flags.pass2Pending || pendingStale) && !isLoading && !isUpdatingStatus && !remoteBusyFlag
    ? { message: flags.pass2FailedMessage ?? '', narrativeText: '', thinkingText: '' } : null;
  // 상태 패스 대기가 30초 넘게 이어지면 방치된 것으로 판단
  useEffect(() => {
    setPendingStale(false);
    if (!pass2Pending) return;
    const timer = window.setTimeout(() => setPendingStale(true), 30_000);
    return () => window.clearTimeout(timer);
  }, [pass2Pending, view?.sessionId, messages.length]);

  const isGameOver = !!view?.gameOver;
  const gameOverReason = view?.gameOver?.reason ?? '';
  const gameOverContext = view?.gameOver?.context ?? '';

  // 구 화면이 읽던 마일스톤 목록 형태로 게이트 플래그에서 파생
  const seenMilestones = useMemo(() => {
    const m: string[] = [];
    if (gate.noaName) m.push('noaName');
    if (gate.victorDeceased) m.push('victorDeceased');
    if (gate.echoVisible) m.push('echoVisible');
    if (gate.echoRevealed) m.push('echoRevealed');
    return m;
  }, [gate]);

  /** [5] 계정 진행 정보와 이어하기 가능 여부 재조회 (실패 시 없음으로 처리) */
  const refreshProgress = async () => {
    try { const p = await gameApi.progress(); setTextLayer('progress', p.texts); setProgress(p); } catch { /* 비로그인/오프라인: 타이틀 화면은 진행 정보를 표시하지 않음 */ }
    setProgressReady(true);
    try { await gameApi.current(); setHasContinue(true); } catch { setHasContinue(false); }
  };

  useEffect(() => { refreshProgress(); }, []);
  // 서버가 느리거나 끊겨도 시작 화면을 무한정 기다리지 않는다 (기본 포스터로 진행)
  useEffect(() => {
    const id = window.setTimeout(() => setProgressReady(true), PROGRESS_WAIT_MS);
    return () => window.clearTimeout(id);
  }, []);

  /** [5-1] 계정 설정 창에서 타이틀 테마를 바꾸면 진행 정보를 다시 조회 */
  useEffect(() => {
    const onChanged = () => { refreshProgress(); };
    window.addEventListener(PROGRESS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(PROGRESS_CHANGED_EVENT, onChanged);
  }, []);

  // ------------------------------------------------------------------ 서버 응답 반영

  /** [6] view 공통 부분 반영 (토큰 마스킹, 게임 오버 시 효과음은 1회만) */
  const applyBase = (raw: GameViewBase) => {
    const v = maskTokens(raw);
    setTextLayer('session', raw.texts);   // 화면을 갱신하기 전에 조건부 문구부터 반영
    setView(v);
    setFlagsOverride(null);
    if (v.gameOver && !gameOverAnnounced.current) { gameOverAnnounced.current = true; playSound('error'); }
    if (!v.gameOver) gameOverAnnounced.current = false;
  };

  /**
   * [7] 모드 전환 연출 시작
   *
   * 1.5초 뒤 after 콜백 실행 후 연출 종료.
   *
   * @param target 전환 대상 모드
   * @param after 연출 종료 시점에 실행할 반영 작업
   */
  const startTransition = (target: 'ROWAN' | 'NOA', after: () => void) => {
    setTransitionType(target);
    setTransitionTarget(true);
    setIsHackingTransition(true);
    playSound('jack-in');
    setTimeout(() => { after(); setIsHackingTransition(false); }, 1500);
  };

  /**
   * [8] 턴 결과 반영 (새 메시지, 새 상태, 팝업, 이스터에그 전환)
   *
   * 모드 전환 이벤트가 있으면 연출이 끝난 뒤에 flags 를 교체. 게이트가 바뀌면 전체 메시지 재조회.
   */
  const applyDelta = async (delta: TurnDelta) => {
    setMessages(prev => mergeMessages(prev, delta.appended));
    const transition = delta.events.find((e: GameEvent) => e.type === 'TRANSITION');
    if (transition) {
      // 연출을 먼저 재생하고 모드(flags)는 연출 종료 후 전환
      const oldFlags = view?.flags;
      // 전환 경로는 applyBase 를 거치지 않으므로 조건부 문구(secret.*)를 먼저 반영
      setTextLayer('session', delta.texts);
      setView({ ...maskTokens(delta), flags: oldFlags ?? delta.flags });
      startTransition(transition.target, () => setView(v => (v ? { ...v, flags: delta.flags } : v)));
    } else {
      applyBase(delta);
    }
    if (delta.events.some((e: GameEvent) => e.type === 'DEACTIVATED')) playSound('hacking-success');
    if (delta.popups.length > 0) {
      setPopupQueue(q => [...q, ...delta.popups]);
      playSound(delta.popups[0].source === 'NOA' ? 'jack-in' : 'notification');
    }
    if (delta.gateChanged) {
      // 해금으로 이전 메시지 표기가 바뀜 (숨겨진 이름이 실명으로): 게임 전체 재조회
      try { setMessages((await gameApi.get(delta.sessionId)).messages.map(toMessage)); } catch { /* 다음 조회에서 반영 */ }
    }
  };

  /** [9] 게임 전체 view 반영 (메시지 교체, 팝업 큐 비움) */
  const applyView = (v: GameView) => {
    applyBase(v);
    setMessages(v.messages.map(toMessage));
    setPopupQueue([]);
  };

  // ------------------------------------------------------------------ 시작, 불러오기, 저장

  /**
   * [10] 새 게임 시작
   *
   * 프리셋이 아닌 커스텀 캐릭터면 캐릭터 DB 생성 화면 표시. 실패 시 경고창.
   *
   * @param profile 플레이어 프로필
   * @param customRelationships 커스텀 캐릭터의 시작 호감도
   */
  const handleStartGame = async (profile: PlayerProfile, customRelationships?: Relationship[]) => {
    const isPreset = catalog.presets.some(p => p.name === profile.name && p.background === profile.background);
    setIsInitializing(true);
    if (!isPreset) setIsCreatingNPC(true);
    try {
      applyView(await gameApi.create(profile, customRelationships));
      setShowSetup(false);
      setGameStarted(true);
    } catch (error) {
      if (isCreditRequired(error)) return;   // 상점 안내가 대신 표시됨
      const busy = busyNotice(error);
      if (busy) { playSound('error'); window.alert(busy); return; }   // 진행 게임이 응답 생성 중: 서버 문구 그대로 표시
      console.error('Critical: Failed to initialize the game', error);
      window.alert(t('app.init_failed', { error: errorText(error) }));
    } finally {
      setIsCreatingNPC(false);
      setIsInitializing(false);
    }
  };

  /** [11] 게임 화면 진입 (view 반영, 타이틀/설정 화면 닫기, 채팅 하단 스크롤) */
  /**
   * [11-1] 게임 화면 열기
   *
   * @param startedAt 불러오기를 시작한 시각 (performance.now()). 로딩 화면이 보인 경우 100% 에 닿은 뒤에 접속 효과음을 낸다
   */
  const openGame = (v: GameView, startedAt?: number) => {
    applyView(v);
    setGameStarted(true);
    setShowTitle(false);
    setShowSetup(false);
    window.setTimeout(() => playSound('jack-in'), startedAt === undefined ? 0 : soundDelayAfter(startedAt));
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 300);
  };

  /**
   * [12] 슬롯 불러오기
   *
   * 슬롯 -1 은 자동 저장 (마지막 턴 이전 상태). 실패 시 슬롯 목록 갱신 (다른 기기에서 삭제됐을 수 있음).
   *
   * @param slot 슬롯 번호
   */
  const handleLoadFromSlot = async (slot: number) => {
    if (loadingGame.current) return;
    loadingGame.current = true;
    setIsLoadingGame(true);
    const startedAt = performance.now();
    try {
      openGame(await gameApi.loadSlot(slot), startedAt);
      refreshProgress();
    } catch (error) {
      playSound('error');
      const busy = busyNotice(error);
      if (busy) {   // 진행 게임이 응답 생성 중: 채팅이 있으면 시스템 말풍선, 없으면 알림
        if (sessionId && messages.length > 0) setMessages(prev => [...prev, { role: 'model', content: busy, status: currentStatus }]);
        else window.alert(busy);
        return;
      }
      console.error('Could not load the slot', error);
      // 시간 초과나 네트워크 오류는 서버가 이미 끝냈을 수 있어 자동으로 열지 않고, 이어하기로 확인하도록 안내한다
      if (isInterrupted(error)) window.alert(t('loading.failed'));
      bumpSlots();       // 다른 기기에서 삭제됐을 수 있음: 목록을 현재 상태로 다시 표시
    } finally {
      loadingGame.current = false;
      setIsLoadingGame(false);
    }
  };

  /** [12-1] 이어하기를 미리 준비 (진입 화면 터치 뒤, 읽기만 한다). 실패하면 아무것도 하지 않는다 */
  const prefetchContinue = async () => {
    try { continuePrefetch.current = { at: Date.now(), view: await gameApi.current() }; } catch { continuePrefetch.current = null; }
  };

  /** [13] 마지막으로 플레이한 게임을 중단 지점부터 이어하기 */
  const handleContinue = async () => {
    if (loadingGame.current) return;
    const prefetched = continuePrefetch.current;
    continuePrefetch.current = null;
    if (prefetched && Date.now() - prefetched.at < 30_000) {   // 진입 화면에서 이미 받아 둔 현재 게임: 요청 없이 바로 연다
      openGame(prefetched.view);
      return;
    }
    loadingGame.current = true;
    setIsLoadingGame(true);
    const startedAt = performance.now();
    try {
      openGame(await gameApi.current(), startedAt);
    } catch (error) {
      playSound('error');
      console.error('Nothing to continue', error);
      if (isInterrupted(error)) window.alert(t('loading.failed'));
    } finally {
      loadingGame.current = false;
      setIsLoadingGame(false);
    }
  };

  /**
   * [14] 현재 게임을 슬롯에 저장
   *
   * 게임이 없거나 메시지가 없으면 무시. 실패 시 오류 메시지를 채팅에 추가.
   *
   * @param slot 슬롯 번호
   */
  const handleSaveToSlot = async (slot: number) => {
    if (!sessionId || messages.length === 0) return;
    try {
      const delta = await gameApi.saveSlot(slot, sessionId);
      setMessages(prev => mergeMessages(prev, delta.appended));
      refreshProgress();
    } catch (error) {
      setMessages(prev => [...prev, { role: 'model', content: t('app.save_failed', { error: errorText(error) }), status: currentStatus }]);
      playSound('error');
    }
  };

  /** [15] 슬롯 삭제 후 진행 정보 갱신 (삭제 실패해도 갱신) */
  const handleDeleteSlot = async (slot: number) => {
    try { await gameApi.deleteSlot(slot); } catch (error) { console.error('Could not delete the slot', error); }
    refreshProgress();
  };

  /** [16] 이 화면만 타이틀로 복귀 (게임 종료는 다른 기기 또는 handleResetGame 에서 처리) */
  const leaveGame = () => {
    setIsLoading(false); setIsUpdatingStatus(false); setIsCreatingNPC(false);
    setMessages([]); setInput('');
    setView(null); setFlagsOverride(null); setPopupQueue([]); setTextLayer('session');
    setShowSystemModal(false); setIsSidebarOpen(false); setGameStarted(false);
    setShowDeathDetail(false);
    setShowSetup(true); setShowTitle(true);
    setIsHackingTransition(false);
    setRemoteBusy(false);
    gameOverAnnounced.current = false;
    refreshProgress();
  };

  /**
   * [17] 타이틀로 복귀
   *
   * 진행 중인 게임은 서버에 그대로 두어 타이틀의 CONTINUE 로 이어갈 수 있게 한다 (새 게임을 만들면 서버가 이전 진행 게임을 정리).
   * 게임 오버된 게임만 종료해 죽은 게임을 이어하기로 열지 않게 한다.
   */
  const handleResetGame = () => {
    if (sessionId && isGameOver) gameApi.end(sessionId).catch(() => undefined);
    leaveGame();
  };

  // ------------------------------------------------------------------ 다른 기기와 동기화

  /** [18] 동기화 안내 문구 표시 (5초 후 자동 삭제, 그 사이 다른 문구로 바뀌었으면 유지) */
  const showSyncNotice = (text: string) => {
    setSyncNotice(text);
    window.setTimeout(() => setSyncNotice(current => (current === text ? '' : current)), 5000);
  };

  /**
   * [19] 계정의 현재 게임을 조회해 변경분 반영
   *
   * 이 탭이 응답을 기다리는 중에는 실행 금지 (그 응답이 최신 상태). 실행 중 재요청이 오면 끝난 뒤 한 번 더 반복.
   * 게임이 없어졌으면 타이틀로, 다른 게임이면 그 게임으로 전환, 같은 게임이면 변경 감지 시 view 교체.
   */
  const resync = async () => {
    if (syncing.current) { resyncAgain.current = true; return; }
    syncing.current = true;
    try {
      do {
        resyncAgain.current = false;
        const screen = screenRef.current;
        if (busy.current || screen.isLoading || screen.isUpdatingStatus) break;   // 그 응답이 최신 상태가 된다
        const mine = viewRef.current;
        if (!mine || !screen.gameStarted) { refreshProgress(); break; }           // 타이틀 화면의 이어하기는 계정 기준으로 갱신
        let current: GameView | null;
        try {
          current = await gameApi.current();
        } catch (error) {
          if (error instanceof ApiError && error.status === 404) current = null; else break;
        }
        if (!current) {
          leaveGame();
          showSyncNotice(t('app.sync_ended'));
        } else if (current.sessionId !== mine.sessionId) {
          openGame(current);
          showSyncNotice(t('app.sync_switched'));
        } else if ((current.pendingChoice ?? null) !== (mine.pendingChoice ?? null) || current.turnNo !== mine.turnNo || current.flags.pass2Failed !== mine.flags.pass2Failed || !!current.flags.pass2Pending !== !!mine.flags.pass2Pending || current.messages.length !== messageCountRef.current) {
          applyView(current);
          showSyncNotice(t('app.sync_applied'));
        }
      } while (resyncAgain.current);
    } finally {
      syncing.current = false;
    }
  };

  /**
   * [19-1] 요청이 끊긴 뒤 서버의 실제 상태로 화면 맞춤
   *
   * 응답을 못 받았어도 서버는 턴(또는 상태 패스)을 끝냈을 수 있다. 이 탭이 일으킨 변경의 이벤트는 무시하므로 직접 조회한다.
   *
   * @returns 서버 상태가 달라서 화면을 교체했으면 true
   */
  const recoverFromServer = async (): Promise<boolean> => {
    const mine = viewRef.current;
    if (!mine) return false;
    try {
      const current = await gameApi.current();
      if (current.sessionId !== mine.sessionId) return false;
      const changed = current.turnNo !== mine.turnNo || current.flags.pass2Failed !== mine.flags.pass2Failed
        || !!current.flags.pass2Pending !== !!mine.flags.pass2Pending || (current.pendingChoice ?? null) !== (mine.pendingChoice ?? null);
      if (!changed) return false;
      applyView(current);
      return true;
    } catch {
      return false;
    }
  };

  /** [20] 입력 초안을 서버에 전달 (같은 텍스트이거나 다른 기기에서 받은 텍스트면 생략) */
  const pushDraft = (text: string) => {
    const id = viewRef.current?.sessionId;
    if (!id || text === pushedDraft.current || text === lastRemoteDraft.current) return;
    pushedDraft.current = text;
    gameApi.saveDraft(id, text).catch(() => undefined);   // 실패해도 무방: 초안이 이어지지 않을 뿐
  };

  /** [21] 마지막 입력 500ms 뒤 초안 전달 예약 (IME 조합 중에는 예약하지 않음) */
  const scheduleDraft = (text: string) => {
    window.clearTimeout(draftTimer.current);
    if (composing.current) return;
    draftTimer.current = window.setTimeout(() => pushDraft(text), 500);
  };

  /** [22] 입력 변경 반영 (마지막 편집 시각 기록, 초안 전달 예약) */
  const handleInputChange = (value: string) => {
    setInput(value);
    lastLocalEditAt.current = Date.now();
    scheduleDraft(value);
  };

  /** [23] IME 조합 시작 표시 */
  const handleCompositionStart = () => { composing.current = true; };
  /** [24] IME 조합 종료 표시 및 초안 전달 예약 */
  const handleCompositionEnd = (value: string) => { composing.current = false; scheduleDraft(value); };

  /**
   * [25] 다른 기기의 입력 초안을 입력창에 반영
   *
   * 이 기기에서 입력 중이면 덮어쓰지 않고 '다른 기기에서 입력 중' 표시만 4초간 노출.
   */
  const adoptDraft = (text: string) => {
    const mine = inputRef.current;
    const untouched = mine === '' || mine === lastRemoteDraft.current || (Date.now() - lastLocalEditAt.current > 8000 && mine === pushedDraft.current);
    if (untouched) {
      setInput(text);
      lastRemoteDraft.current = text;
      pushedDraft.current = text;
      setRemoteTyping(false);
    } else if (text !== '') {
      setRemoteTyping(true);
      window.clearTimeout(typingTimer.current);
      typingTimer.current = window.setTimeout(() => setRemoteTyping(false), 4000);
    }
  };

  // 서버 이벤트 처리 (draft: 초안, busy/idle: 다른 기기 처리 중 여부, changed: 변경 알림, hello: 재연결)
  useDeviceSync((event: SyncEvent) => {
    if (event.origin && event.origin === CLIENT_ID) return;      // 이 탭이 일으킨 변경: 응답으로 이미 화면 갱신됨
    const mine = viewRef.current;
    switch (event.type) {
      case 'draft':
        if (mine && event.sessionId === mine.sessionId) adoptDraft(event.text ?? '');
        break;
      case 'busy':
        if (mine && event.sessionId === mine.sessionId) setRemoteBusy(true);
        break;
      case 'idle':
        setRemoteBusy(false);
        break;
      case 'changed':
        continuePrefetch.current = null;   // 다른 기기가 게임을 바꿨으니 미리 받아 둔 것은 버린다
        bumpSlots();      // 저장이 생성/삭제됐을 수 있음
        setRemoteBusy(false);
        setRemoteTyping(false);
        // 다른 기기에서 받은 초안은 그쪽에서 전송 완료: 이쪽에서는 더 이상 초안이 아님
        if (lastRemoteDraft.current && inputRef.current === lastRemoteDraft.current) setInput('');
        lastRemoteDraft.current = '';
        pushedDraft.current = '';
        void resync();
        break;
      case 'hello':   // (재)연결: 이 화면이 뒤처진 경우에만 조회
        bumpSlots();
        if (mine && screenRef.current.gameStarted && (event.sessionId !== mine.sessionId || (event.turnNo ?? 0) !== mine.turnNo)) void resync();
        else if (mine && event.draft && event.sessionId === mine.sessionId && inputRef.current === '') adoptDraft(event.draft);
        break;
    }
  });

  // `idle` 유실로 화면이 영구히 막히지 않도록 3분 뒤 해제
  useEffect(() => {
    if (!remoteBusy) return;
    const timer = window.setTimeout(() => setRemoteBusy(false), 3 * 60_000);
    return () => window.clearTimeout(timer);
  }, [remoteBusy]);

  // ------------------------------------------------------------------ 플레이

  /** [26] 턴 통신 실패 처리 (낙관적 메시지 제거, 오류 메시지 추가, 입력 복원) */
  const failTurn = (text: string, reason: string) => {
    playSound('error');
    setMessages(prev => {
      const next = prev.filter(m => !(m as any).__optimistic);
      return [...next,
        { role: 'user', content: text, isError: true },
        { role: 'model', content: t('error.turn_failed', { error: reason }), status: currentStatus, isError: true }];
    });
    setInput(text);   // 입력한 내용을 남겨 다시 전송할 수 있게 함
  };

  /**
   * [27] 입력 전송 및 턴 진행
   *
   * 처리 중, 상태 패스 실패 대기, 다른 기기 처리 중이면 무시. 서사를 먼저 받아 표시하고 상태 패스는 이어서 요청.
   * 서사 단계 오류면 입력 복원. 401 은 상위로 재던짐, 그 외 통신 오류는 failTurn 처리.
   */
  const handleSend = async () => {
    const text = input;
    if (!text.trim() || isLoading || isUpdatingStatus || pass2FailedData || busy.current || remoteBusy || !sessionId || view?.pendingChoice) return;
    busy.current = true;

    const optimistic = { role: 'user', content: text, timestamp: Date.now(), __optimistic: true } as Message;
    setMessages(prev => [...prev, optimistic]);
    setInput('');
    window.clearTimeout(draftTimer.current);
    pushedDraft.current = '';
    lastRemoteDraft.current = '';
    setIsLoading(true);

    try {
      // 서사 먼저: 턴의 상태 패스가 진행되는 동안 서사를 읽을 수 있게 함
      let story: TurnDelta;
      try {
        story = await gameApi.turn(sessionId, text, 'narrative');
      } catch (error) {
        if (isInterrupted(error) && await recoverFromServer()) return;   // 응답은 끊겼어도 서버가 턴을 진행했으면 그 상태를 보여 준다
        throw error;
      }
      if (story.turnError) {
        announceOwnKeyProblem(story.turnError);   // 등록한 키 문제면 키 등록 창을 연다
        setMessages(prev => mergeMessages(prev, story.appended));
        playSound('error');
        setInput(text);
        return;
      }
      await applyDelta(story);
      setIsLoading(false);

      if (story.flags.pass2Failed) {
        setIsUpdatingStatus(true);
        try {
          const done = await gameApi.completeStatus(sessionId);
          await applyDelta(done);
        } catch (error) {
          // 응답이 끊겨도 서버는 상태 패스를 끝냈을 수 있다: 서버 상태로 맞춘다 (아직이면 대기 표시가 이어지다 재시도 버튼이 뜬다)
          if (!isInterrupted(error)) throw error;
          await recoverFromServer();
        }
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) throw error;
      if (isCreditRequired(error)) {
        // 크레딧 부족: 오류 메시지 대신 낙관적 메시지만 지우고 입력을 되돌린다 (상점이 안내와 함께 열림)
        setMessages(prev => prev.filter(m => !(m as any).__optimistic));
        setInput(text);
      } else {
        failTurn(text, errorText(error));
      }
    } finally {
      setIsLoading(false);
      setIsUpdatingStatus(false);
      busy.current = false;
    }
  };

  /**
   * [27-1] Noa의 부탁 선택 전송 (수락, 거절)
   *
   * 선택 값은 서버가 받아 판정하고, 결과 장면 1턴이 응답으로 온다 (크레딧 차감 없음). 처리 중에는 중복 전송을 막는다.
   */
  const handleChoice = async (value: 'ACCEPT' | 'DECLINE') => {
    if (isLoading || isUpdatingStatus || busy.current || remoteBusy || !sessionId || !view?.pendingChoice) return;
    busy.current = true;
    setIsLoading(true);
    try {
      await applyDelta(await gameApi.choose(sessionId, value));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) throw error;
      playSound('error');
      try { applyView(await gameApi.get(sessionId)); } catch { /* 다음 조회에서 반영 */ }   // 다른 기기에서 이미 선택했을 수 있어 서버 상태로 맞춤
    } finally {
      setIsLoading(false);
      busy.current = false;
    }
  };

  /** [28] 실패한 상태 패스 재시도 */
  const handleRetryStatus = async () => {
    if (!pass2FailedData || isUpdatingStatus || !sessionId) return;
    setIsUpdatingStatus(true);
    try {
      await applyDelta(await gameApi.retryStatus(sessionId));
    } catch (error) {
      if (isCreditRequired(error)) return;   // 상점 안내가 대신 표시됨
      if (isInterrupted(error) && await recoverFromServer()) return;   // 서버가 이미 끝냈으면 그 상태를 보여 준다
      playSound('error');
      setMessages(prev => [...prev, { role: 'model', content: `[ CRITICAL ERROR: NEURAL LINK DISCONNECTED ]\n(Error: ${errorText(error)})`, status: currentStatus, isError: true }]);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  /** [29] 상태 패스 건너뛰기 (성공/실패와 무관하게 로딩 표시 해제) */
  const handleSkipStatus = async () => {
    if (!sessionId) return;
    try { await applyDelta(await gameApi.skipStatus(sessionId)); } catch (error) { console.error('Could not skip the status', error); }
    setIsUpdatingStatus(false);
    setIsLoading(false);
  };

  // ------------------------------------------------------------------ 캐릭터

  /** [30] NPC 를 정식 캐릭터로 승격 (성공 시 시스템 모달 닫기) */
  const handlePromoteNPC = async (npcName: string) => {
    if (!sessionId) return;
    setIsCreatingNPC(true);
    try {
      await applyDelta(await gameApi.promoteNpc(sessionId, npcName));
      setShowSystemModal(false);
      playSound('notification');
    } catch (error) {
      console.error('Failed to promote NPC:', error);
      playSound('error');
    } finally {
      setIsCreatingNPC(false);
    }
  };

  /** [31] 커스텀 NPC 추가 (성공 시 시스템 모달 닫기) */
  const handleAddCustomNPC = async (profile: PlayerProfile) => {
    if (!sessionId) return;
    setIsCreatingNPC(true);
    try {
      await applyDelta(await gameApi.addNpc(sessionId, profile));
      setShowSystemModal(false);
    } catch (error) {
      console.error('Failed to create NPC', error);
      playSound('error');
    } finally {
      setIsCreatingNPC(false);
    }
  };

  /** [32] NPC 를 기억에서 삭제 (삭제 불가 캐릭터는 경고만 남김) */
  const handleDeleteNPCFromMemory = async (npcName: string) => {
    if (!sessionId) return;
    playSound('error');
    try { await applyDelta(await gameApi.forgetNpc(sessionId, npcName)); } catch (error) { console.warn('That character cannot be deleted:', errorText(error)); }
  };

  // ------------------------------------------------------------------ 화면 효과

  // 모바일 키보드 등으로 viewport 높이가 바뀌면 높이 갱신, 입력 중이면 채팅 하단으로 스크롤
  useEffect(() => {
    if (!window.visualViewport) return;
    const handleResize = () => {
      const height = window.visualViewport?.height || window.innerHeight;
      setViewportHeight(`${height}px`);
      if (document.activeElement?.tagName === 'TEXTAREA') setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    };
    window.visualViewport.addEventListener('resize', handleResize);
    return () => window.visualViewport?.removeEventListener('resize', handleResize);
  }, []);

  // 로딩 진행률 연출: 99% 까지 점진 증가, 로딩 종료 시 100%
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isLoading || isCreatingNPC) {
      setLoadingProgress(0);
      interval = setInterval(() => {
        setLoadingProgress(prev => (prev >= 99 ? prev : Math.min(99, prev + Math.ceil((100 - prev) * 0.05) + Math.floor(Math.random() * 2))));
      }, 150);
    } else setLoadingProgress(100);
    return () => clearInterval(interval);
  }, [isLoading, isCreatingNPC]);

  // 이스터에그 모드에 따라 문서 제목 변경
  useEffect(() => {
    document.title = isEasterEggActive ? '💖 NEURAL_LOVE_SYNC :: NOA' : t('auth.brand.title');
  }, [isEasterEggActive]);

  const isCustomProfile = view ? !view.flags.presetProfile : !isPresetName(catalog, playerProfile);
  const isNeuralSynced = !isCustomProfile || messages.length > 2;
  const popup = popupQueue[0];   // 팝업은 큐 순서대로 하나씩 표시

  return {
    messages,
    input,
    setInput,
    isLoading,
    isUpdatingStatus,
    isCreatingNPC,
    remoteBusy,
    remoteTyping,
    syncNotice,
    handleInputChange,
    handleCompositionStart,
    handleCompositionEnd,
    loadingProgress,
    currentStatus,
    isSidebarOpen,
    setIsSidebarOpen,
    isCompressingMemory: false,
    playerProfile,
    gameId: sessionId,
    viewportHeight,
    liveCoreData: derivedCoreData,
    showTitle,
    setShowTitle,
    showSetup,
    setShowSetup,
    showSystemModal,
    setShowSystemModal,
    gameStarted,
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
    noaMilestoneMessage: popup ? popup.text : null,
    setNoaMilestoneMessage: (v: string | null) => { if (v === null) setPopupQueue(q => q.slice(1)); },
    milestoneSource: (popup ? popup.source : 'NOA') as 'NOA' | 'ROWAN' | 'ECHO',
    seenMilestones,
    tierOverrides: {} as Record<string, string>,
    chatEndRef,
    derivedCoreData,
    extraNpcs: view?.extraNpcs ?? [],
    manual: view?.manual ?? null,
    cast: { coreIds: view?.coreIds ?? [], nameToId: view?.nameToId ?? {}, extraIds: (view?.extraNpcs ?? []).map(e => e.id), selfIsHidden: flags?.selfIsHidden ?? false, rowanEvaluations: view?.rowanEvaluations ?? {}, rowanInsults: view?.rowanInsults ?? { npc: {}, lore: {} } },
    isCustomProfile,
    isNeuralSynced,
    gate,
    progress,
    progressReady,
    hasContinue,
    handleSaveToSlot,
    handleLoadFromSlot,
    handleContinue,
    handleDeleteSlot,
    handleStartGame,
    handlePromoteNPC,
    handleAddCustomNPC,
    handleDeleteNPCFromMemory,
    handleSend,
    handleChoice,
    pendingChoice: view?.pendingChoice ?? null,
    handleRetryStatus,
    handleSkipStatus,
    handleResetGame,
    isInitializing,
    isLoadingGame,
    prefetchContinue,
    getCurrentCacheNames: () => ({ narrative: null as string | null, status: null as string | null }),
  };
};
