import { currentLang } from '../ui/textStore';
import { api } from './client';
import { CoreDataEntry, GameStatus, Message, PlayerProfile, Relationship } from '../types';

/**
 * 게임 상태는 서버가 관리한다. 브라우저는 플레이어 행동만 전달하고, 플레이어가 아는 범위로 가려진 view 만 받는다.
 * 해금 기준값/비밀 정보는 이 파일에 두지 않는다. 화면 노출 여부는 서버가 내려주는 플래그로만 판단.
 */

/** 화면 노출 허용 플래그. 잠긴 캐릭터 관련 판단은 전부 서버 몫. */
export interface GateFlags {
  noaName: boolean;
  noaStats: boolean;
  noaTier: boolean;
  noaPersonality: boolean;
  noaPortrait: boolean;
  noaJobGear: boolean;
  noaOrigin: boolean;
  noaFull: boolean;
  rowanPromoted: boolean;
  victorDeceased: boolean;
  echoVisible: boolean;
  echoRevealed: boolean;
}

/** 모든 항목이 잠긴 초기 게이트 (view 수신 전 기본값) */
export const LOCKED_GATE: GateFlags = {
  noaName: false, noaStats: false, noaTier: false, noaPersonality: false, noaPortrait: false, noaJobGear: false,
  noaOrigin: false, noaFull: false, rowanPromoted: false, victorDeceased: false, echoVisible: false, echoRevealed: false,
};

/** 모드 활성/해금, 상태 패스(pass2) 실패 여부 등 게임 진행 플래그 */
export interface GameFlags {
  isEasterEggActive: boolean;
  isRowanEasterEggActive: boolean;
  isEasterEggUnlocked: boolean;
  isRowanEasterEggUnlocked: boolean;
  pass2Failed: boolean;
  /** pass2Failed 와 함께일 때: 상태 패스를 아직 시도하지 않은 것 (다른 기기에서 진행 중일 수 있음). 실패 아님. */
  pass2Pending?: boolean;
  pass2FailedMessage?: string;
  /** 플레이어 캐릭터가 히든 캐릭터인지 여부 */
  selfIsHidden: boolean;
  /** 플레이어 이름이 시작 시 제공된 프리셋 캐릭터 중 하나인지 여부 (아니면 커스텀 캐릭터) */
  presetProfile: boolean;
}

/** 게임 오버 사유와 상황 설명 */
export interface GameOver {
  reason: string;
  context: string;
}

/** 모든 응답이 공통으로 담는 view 부분 */
export interface GameViewBase {
  sessionId: string;
  turnNo: number;
  profile: PlayerProfile;
  /** 코어 캐릭터 DB (이스터에그 변경 반영, 잠긴 필드는 가림) */
  coreData: CoreDataEntry[];
  /** 추가 캐릭터 (Victor, Dana, 만난 뒤에는 Echo). 각자 플레이어가 읽을 수 있는 범위만 포함 */
  extraNpcs: ExtraNpcView[];
  /** 고정 캐스트의 id (이 view 기준). 승격/커스텀 캐릭터는 제외. nameToId 는 이름 -> id 매핑 */
  coreIds: string[];
  /** 현재 모드의 시스템 매뉴얼 */
  manual: ManualView;
  /** 캐릭터별 Rowan의 평가 (이 view 기준 id, 현재 적용되는 것만) */
  rowanEvaluations: Record<string, string>;
  /** Rowan의 욕설 (Rowan 모드일 때만): 캐릭터 id/이름 기준, 로어 캐릭터 이름 기준 */
  rowanInsults: { npc: Record<string, string>; lore: Record<string, string> };
  nameToId: Record<string, string>;
  status: GameStatus;
  flags: GameFlags;
  gate: GateFlags;
  /** 조건을 만족한 경우에만 서버가 싣는 조건부 문구 (이스터에그, 숨은 인물, 비밀 메일) */
  texts?: Record<string, string>;
  /** 서버가 선택 대기 중일 때만 있음: 입력창 대신 선택 버튼을 보여준다 (문구는 texts 의 choice.*) */
  pendingChoice?: string;
  gameOver?: GameOver;
}

/** 게임 전체 view (생성, 불러오기, 조회) */
export interface GameView extends GameViewBase {
  messages: ServerMessage[];
}

/** 추가 캐릭터 view */
export interface ExtraNpcView {
  id: string;
  name: string;
  /** 영문 이름 (보조 표기) */
  englishName?: string;
  /** 화면에 보일 이름 (한국어가 아닌 게임 언어일 때 서버가 보냄, name 은 식별자라 판정과 전송에 계속 쓴다) */
  displayName?: string;
  /** 나이 비고 (예: 14세에 사망 처리됨) */
  ageNote?: string;
  age: string;
  gender: string;
  tier: string;
  job: string;
  appearance: string;
  cyberware: string;
  /** 플레이어가 아는 범위에 맞춰 서버가 가공한 텍스트 */
  background: string;
  imageUrl?: string;
  displayJob: string;
  displayTier: string;
  deceased: boolean;
  echo?: { unlocked: boolean; hesitation: string | null };
}

/** 선택 가능한 프리셋 캐릭터 */
export interface CatalogPreset extends PlayerProfile {
  /** 히든 캐릭터 프리셋. 계정이 해금한 범위까지만 노출 */
  hiddenChar?: boolean;
  /** 화면에 보일 이름 (한국어가 아닌 게임 언어일 때만, Noa는 잠금 중 없음) */
  displayName?: string;
}

/** 서버가 내려주는 정적 데이터 (프리셋, 로어, 모델명) */
export interface Catalog {
  /** 서버 첫 응답 전까지 false */
  ready: boolean;
  models: { narrative: string; status: string };
  presets: CatalogPreset[];
  /** 커스텀 캐릭터 설정에서 시작 호감도를 지정할 대상 목록 */
  cast: { id: string; name: string; displayName?: string; hiddenChar?: boolean }[];
  lore: { worldInfo: { title: string; content: string }; characters: LoreCharacter[] };
  orphanage: { title: string; content: string };
}

/** 공개 로어 캐릭터 */
export interface LoreCharacter {
  name: string;
  status: string;
  dead?: boolean; // 사망 여부 (서버가 상태 문자열을 해석해 내려줌)
  age: string;
  gender: string;
  tier: string;
  isSpecial?: boolean;
  background: string;
  [key: string]: unknown;
}

/** 갤러리 항목 코멘트 풀 */
export interface GalleryComment { author: string; variants: string[]; color: string }

/** 갤러리 항목 */
export interface GalleryItem {
  id: string;
  /** 존재만 보이고 열 수 없는 타일. 내용 없음 */
  locked?: boolean;
  topCategory: 'PERSON' | 'PLACE' | 'OBJECT';
  categories: string[];
  title?: string;
  /** 열었을 때의 제목 (서버가 진행 결과를 반영, 예: 사망 표시) */
  detailTitle?: string;
  description?: string;
  imageUrl?: string;
  /** 목록(미리보기 카드)에 보일 작은 사진 주소. 없으면 imageUrl 을 쓴다 */
  thumbUrl?: string;
  /** 여러 장의 일러스트 중 공개된 것 (no = 번호, 서버가 공개 조건을 판정해 공개된 것만 보낸다). imageUrl 은 가장 최근에 공개된 것 */
  images?: { no: number; url: string; /** 화면에 글자로 보일 이름 (실제 주소는 이미지 요청에만 쓴다) */ label?: string }[];
  /** 보호된(시크릿) 그림일 때 화면에 글자로 보일 이름. 실제 주소에는 세션 ID 와 토큰이 있어 글자로 보이면 안 된다 */
  imageLabel?: string;
  characterId?: string;
  /** 인물의 외형 (키, 몸무게, 머리색, 눈색, 기타). 서버가 공개 조건을 판정해 보낸 칸만 있다. 키 이름이 곧 화면에 보일 항목 이름 */
  look?: Record<string, string>;
  commentPools?: GalleryComment[];
}

/** 갤러리 분류 체계와 항목 목록 */
export interface GalleryView {
  categories: {
    top: { id: string; title: string; icon: string; description: string }[];
    sub: Record<string, { id: string; title: string; description: string }[]>;
  };
  items: GalleryItem[];
}

/** 매뉴얼 본문 조각 (b: 굵게, s: 취소선) */
export interface ManualSegment { t: string; b?: boolean; s?: boolean }

/** 시스템 매뉴얼 view */
export interface ManualView {
  variant: 'ROWAN' | 'NOA' | 'DEFAULT';
  title: string;
  credits: string[];
  intro: string;
  items: { title: string; body: ManualSegment[] }[];
  outro: ManualSegment[];
}

/** 마일스톤 팝업 (발신 캐릭터, 본문) */
export interface Popup {
  source: 'ROWAN' | 'NOA' | 'ECHO';
  text: string;
}

/** 턴 중 발생한 모드 전환/비활성화 이벤트 */
export interface GameEvent {
  type: 'TRANSITION' | 'DEACTIVATED';
  target: 'ROWAN' | 'NOA';
}

/** 턴 처리 실패 정보 */
export interface TurnError {
  message: string;
  code?: string;
}

/** 턴 결과 (새로 생긴 것만). gateChanged 면 이전 메시지 표기가 달라지므로 view 를 다시 로드할 것. */
export interface TurnDelta extends GameViewBase {
  appended: ServerMessage[];
  gateChanged: boolean;
  popups: Popup[];
  events: GameEvent[];
  turnError?: TurnError;
}

/** 개발자 모드: 모델 요청 구성 요소 하나 (같은 그룹이 이어진 것은 하나로 합쳐 내려온다) */
export interface PromptItem { group: string; entries: number; chars: number; text: string; tokens: number | null }

/** 개발자 모드: 인물 한 명의 공개 설정과 AI 전용 비밀 설정 */
export interface DevCharacter {
  id: string;
  name: string;
  [field: string]: unknown;
  look?: Record<string, string>;
  ageNote?: string;
  secretNote: string | null;
  secretInPrompt: boolean;
}

/** 개발자 모드: 모델 호출 1건의 입력 원문과 토큰 비교 */
export interface PromptPass {
  pass: number;
  model: string;
  cacheUsed: boolean;
  items: PromptItem[];
  chars: number;
  countedTokens: number | null;
  billedTokens: number | null;
  billedCachedTokens: number;
  verdict: 'OK' | 'WARN' | 'UNKNOWN';
  diffPercent: number | null;
}

/** 서버 번호(seq)가 붙은 메시지 */
export interface ServerMessage extends Message {
  seq: number;
}

/** 불러오기 화면에 보이는 슬롯 미리보기. slot -1 은 자동 저장 (마지막 턴 이전 상태). */
export interface SlotPreview {
  slot: number;
  sessionId: string;
  timestamp: number;
  profile: PlayerProfile;
  status: { tier: number; vitality: number; neuralStability: number };
  messages: { role: string; content: string }[];
  isEasterEggActive: boolean;
  isRowanEasterEggActive: boolean;
}

/** 계정 단위 진행 정보 (이스터에그 해금, 저장 게임 유무) */
export interface Progress {
  highestNoaAffinity: number;
  isEasterEggUnlocked: boolean;
  isRowanEasterEggUnlocked: boolean;
  hasSavedGame: boolean;
  /** 타이틀 화면 테마 (서버가 선택값, 마지막 발동 순서, 기본 중에서 하나로 판정) */
  titleTheme?: 'DEFAULT' | 'NOA' | 'ROWAN';
  /** 선택할 수 있는 테마 (해금한 것만, 기본은 항상 포함) */
  themes?: string[];
  /** 모자이크 없는 타이틀 포스터 주소 (Noa 외모가 공개된 계정에만 서버가 실어 보낸다) */
  titleArt?: string;
  /** 지금 고를 수 있는 시작 화면 종류(해금 순서)와 적용 중인 종류. 잠긴 종류는 내려오지 않는다 */
  splashVariants?: string[];
  splashVariant?: string;
  /** 개발자 도구 사용 허용 여부 (서버가 계정 권한으로 판정) */
  developer?: boolean;
  /** 해금된 모드의 타이틀 문구 (서버가 해금된 것만 실어 보낸다) */
  texts?: Record<string, string>;
}

/**
 * 서버는 아직 잠긴 자유 텍스트를 {{NOA_NAME}} 같은 토큰으로 치환해 보낸다. 채팅과 캐릭터 매뉴얼은 토큰을 붉은 노이즈(GlitchText)로
 * 그리고, 그 외 화면은 "???" 로 표시. 데이터 수신 지점에서 적용.
 * 캐릭터 데이터(코어/추가)는 매뉴얼 표시를 위해 토큰 유지. 다른 화면은 해당 필드를 평문으로 노출하지 않는다.
 */
const KEEP_TOKENS_IN = new Set(['coreData', 'liveCoreData', 'extraNpcs']);

/**
 * [1] 값 재귀 순회 후 토큰 치환
 *
 * KEEP_TOKENS_IN 키 아래는 토큰 유지. 나머지 문자열의 {{...}} 는 "???" 로 치환.
 *
 * @param keep true 면 치환 생략
 */
const maskIn = (value: unknown, keep: boolean): unknown => {
  if (typeof value === 'string') return keep ? value : value.replace(/\{\{[A-Z_]+\}\}/g, '???');
  if (Array.isArray(value)) return value.map(v => maskIn(v, keep));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = maskIn(v, keep || KEEP_TOKENS_IN.has(k));
    return out;
  }
  return value;
};

/** [2] 수신 데이터 전체의 잠금 토큰 마스킹 */
export const maskTokens = <T>(value: T): T => maskIn(value, false) as T;

/** 캐릭터 관계 텍스트의 숨겨진 부분 자리표시. 매뉴얼에서 글리치 효과로 표시 */
export const RELATION_TOKEN = '{{NOA_RELATION}}';

/** 수동 저장 슬롯 수 */
export const SLOT_COUNT = 10;
/** 자동 저장 슬롯 번호 */
export const AUTOSAVE_SLOT = -1;

/** 서버 게임 API 호출 모음 (/api/game 하위) */
/** 서사 단계는 보통 20~30초: 모바일에서 연결이 조용히 끊긴 요청이 영구히 대기하지 않도록 넉넉한 상한을 둔다 */
const TURN_TIMEOUT_MS = 150_000;
/** 상태 단계는 보통 3~4초 */
const STATUS_TIMEOUT_MS = 60_000;
/** 저장본 불러오기는 기록이 길면 10초 안팎: 끊긴 요청이 영구히 대기하지 않도록 넉넉한 상한을 둔다 */
const SLOT_LOAD_TIMEOUT_MS = 120_000;
/** 게임 조회 */
const CURRENT_TIMEOUT_MS = 60_000;

export const gameApi = {
  catalog: () => api<Omit<Catalog, 'ready'>>('GET', `/api/game/catalog?lang=${encodeURIComponent(currentLang())}`),
  /**
   * [3] 텍스트 내보내기용 채팅 조회
   *
   * 각 메시지는 해당 턴 종료 시점 기준으로 마스킹된 상태.
   */
  exportMessages: async (id: string) => maskTokens(await api<{ messages: { role: string; content: string }[] }>('GET', `/api/game/sessions/${id}/export`)).messages,
  /** 이 기기 입력창 텍스트를 계정의 다른 기기에 전달 (빈 텍스트는 삭제) */
  saveDraft: (id: string, text: string) => api<void>('PUT', `/api/game/sessions/${id}/draft`, { text }),
  /** [4] 갤러리 조회 (잠금 토큰 마스킹 적용) */
  gallery: async (id: string) => maskTokens(await api<GalleryView>('GET', `/api/game/sessions/${id}/gallery`)),
  create: (profile: PlayerProfile, relationships?: Relationship[]) =>
    api<GameView>('POST', '/api/game/sessions', { profile, relationships }),
  get: (id: string) => api<GameView>('GET', `/api/game/sessions/${id}`),
  /** 마지막으로 플레이한 게임 조회. 없으면 404 ApiError 로 reject */
  current: () => api<GameView>('GET', '/api/game/current', undefined, { timeoutMs: CURRENT_TIMEOUT_MS }),
  end: (id: string) => api<{ ok: boolean }>('DELETE', `/api/game/sessions/${id}`),

  /** stage 가 "narrative" 면 서사 패스까지만 진행. 이후 completeStatus 호출 필요 */
  turn: (id: string, message: string, stage?: 'narrative') => api<TurnDelta>('POST', `/api/game/sessions/${id}/turn`, { message, stage }, { timeoutMs: TURN_TIMEOUT_MS }),
  completeStatus: (id: string) => api<TurnDelta>('POST', `/api/game/sessions/${id}/status`, undefined, { timeoutMs: STATUS_TIMEOUT_MS }),
  choose: (id: string, value: 'ACCEPT' | 'DECLINE') => api<TurnDelta>('POST', `/api/game/sessions/${id}/choice`, { value }),
  retryStatus: (id: string) => api<TurnDelta>('POST', `/api/game/sessions/${id}/retry-status`, undefined, { timeoutMs: STATUS_TIMEOUT_MS }),
  skipStatus: (id: string) => api<TurnDelta>('POST', `/api/game/sessions/${id}/skip-status`),

  /** 개발자 모드: 해당 메시지 턴에 모델로 보낸 텍스트 (관리자 전용, 기록이 없으면 404 ApiError 로 reject) */
  prompts: (id: string, seq: number) => api<{ seq: number; passes: PromptPass[] }>('GET', `/api/game/sessions/${id}/messages/${seq}/prompts`),

  /** 개발자 모드: 인물별 공개 설정과 AI 전용 비밀 설정 (관리자 전용, 아니면 404) */
  devCharacters: (id: string) => api<{ characters: DevCharacter[] }>('GET', `/api/game/sessions/${id}/dev/characters`),

  slots: () => api<SlotPreview[]>('GET', '/api/game/slots'),
  saveSlot: (slot: number, sessionId: string) => api<TurnDelta>('PUT', `/api/game/slots/${slot}`, { sessionId }),
  loadSlot: (slot: number) => api<GameView>('POST', `/api/game/slots/${slot}/load`, undefined, { timeoutMs: SLOT_LOAD_TIMEOUT_MS }),
  deleteSlot: (slot: number) => api<{ ok: boolean }>('DELETE', `/api/game/slots/${slot}`),
  progress: () => api<Progress>('GET', `/api/game/progress?lang=${encodeURIComponent(currentLang())}`),
  setSplashVariant: (variant: string) => api<Progress>('PUT', `/api/game/progress/splash?lang=${encodeURIComponent(currentLang())}`, { variant }),
  setTitleTheme: (theme: string) => api<Progress>('PUT', `/api/game/progress/theme?lang=${encodeURIComponent(currentLang())}`, { theme }),

  promoteNpc: (id: string, npcName: string) => api<TurnDelta>('POST', `/api/game/sessions/${id}/npcs/promote`, { npcName }),
  addNpc: (id: string, profile: PlayerProfile) => api<TurnDelta>('POST', `/api/game/sessions/${id}/npcs`, { profile }),
  forgetNpc: (id: string, name: string) => api<TurnDelta>('DELETE', `/api/game/sessions/${id}/npcs?name=${encodeURIComponent(name)}`),
};
