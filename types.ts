
/** 선택 가능한 캐릭터 기본 정보 */
export interface Character {
  name: string;
  role: string;
  age: number;
  description: string;
  equipment?: string;
}

/** 플레이어 캐릭터 프로필 */
export interface PlayerProfile {
  name: string;
  /** 영문 이름 (선택, 영문자만). 화면 보조 표기에만 쓰이고 AI 에는 전달되지 않는다 */
  englishName?: string;
  age: string;
  gender: string;
  tier: string;
  cyberware: string;
  background: string;
  initialTier?: number; 
}

/** 대상 캐릭터와의 관계 (호감도) */
export interface Relationship {
  targetId: string;
  targetName: string;
  affinity: number; // 범위 -1000 ~ 1000
  locked?: boolean; // 히든 캐릭터의 상세가 아직 잠긴 동안 서버가 설정
  hiddenChar?: boolean; // 히든 캐릭터 여부 (해금 단계 무관)
}

/** 게임 중 등장한 NPC */
export interface NPC {
  name: string;
  age: string;
  gender: string;
  tier: string;
  specialty: string;
  status: string;
  dead?: boolean; // 사망 여부 (서버가 상태 문자열을 해석해 내려줌)
  action: string;
  id?: string;
  isNameKnown?: boolean; // 플레이어/타인이 실명을 아는지 여부
  locked?: boolean; // 히든 캐릭터의 상세가 아직 잠긴 동안 서버가 설정
  hiddenChar?: boolean; // 히든 캐릭터 여부 (해금 단계 무관)
}

/** 서버가 내려주는 플레이어 상태 (체력, 신경 안정도, NPC, 관계, 서사 로그) */
export interface GameStatus {
  tier: number;
  vitality: number;
  neuralStability: number;
  injuries: string;
  threatLevel: string;
  survivalChance: number;
  npcs: NPC[];
  allEncounteredNPCs?: NPC[]; // 지금까지 만난 모든 NPC
  relationships: Relationship[];
  cyberware?: string;
  npcMemory?: Record<string, string>; // 인물 도감 데이터 저장 (이름: 정보)
  liveCoreData?: CoreDataEntry[];
  narrativeLog?: string[]; // 서사적 사건 로그 (중요 사건 기록)
  fullNarrativeLog?: string[]; // 요약 압축 전의 전체 원본 로그 보관용
  compressedMemories?: string[]; // 장기 기억 압축용 배열
  pendingNarrativeInjection?: string; // 다음 턴 서사 생성 시 주입할 강제 로그
}

/** 응답 근거 출처 */
export interface GroundingSource {
  title: string;
  uri: string;
}

/** 채팅 메시지 (서버 메시지는 seq 포함) */
/** 서버가 본문 끝의 상태 블록을 구조화해 내려준 값 */
export interface StatusBlock {
  registry: { name: string; age: string; gender: string; tier: string; specialty: string }[];
  relationships?: { name: string; affinity: number; from?: number; to?: number; rowanSecret: boolean }[];   // 본문에 구역이 없으면 생략
  unparsed?: string[];   // 서버가 구조화하지 못한 줄 (평문으로 표시)
  neuralLink?: { tier?: string; vitality?: string; neuralStability?: string; cyberware?: string; injuries?: string; threat?: string; survival?: string };
}

/** 한 패스의 토큰 사용량과 서버가 계산한 추정 비용 */
export interface PassUsage {
  input: number;
  output: number;
  thought?: number;
  cached?: number; // 이 패스의 캐시 적중 토큰 (이전 기록에는 없음)
  model?: string;   // 호출한 모델 (이전 기록에는 없음)
  costUsd?: number; // 서버가 단가표로 계산한 추정 비용
  costKrw?: number;
  cacheSavedKrw?: number; // 캐시 적중으로 아낀 비용
}

export interface Message {
  /** 서버 메시지 번호 (서버가 내려준 메시지에만 있음) */
  seq?: number;
  role: 'user' | 'model';
  content: string;
  statusBlock?: StatusBlock; // 서버가 구조화한 상태 블록 (본문에는 포함되지 않음)
  status?: GameStatus;
  sources?: GroundingSource[];
  cacheName?: string | { narrative: string | null, status: string | null } | null;
  cacheHash?: string | { narrative: string | null, status: string | null } | null;
  thinking?: string;
  statusThinking?: string;
  timestamp?: number;
  isError?: boolean;
  usage?: {
    promptTokens: number;
    candidatesTokens: number;
    totalTokens: number;
    cacheUsed: boolean;
    vectorUsed: boolean;
    relevantMemoriesCount: number;
    /** 이번 턴에 주입된 장기 기억별 점수와 미리보기 (이전 기록에는 없음) */
    memoryHits?: { id: string; score: number; chars: number; preview: string }[];
    /** 주입된 압축 기억 건수 (이전 기록에는 없음) */
    compressedMemoriesCount?: number;
    cachedTokens?: number;
    thoughtTokens?: number; // 사고(thinking) 토큰 수
    prunedNpcsCount?: number;
    totalNpcsCount?: number;
    pass1?: PassUsage;
    pass2?: PassUsage;
    /** 임베딩(검색 질의와 저장) 토큰 추정치와 서버가 계산한 비용 (이전 기록에는 없음) */
    embedding?: { model: string; queryTokens: number; saveTokens: number; costUsd: number; costKrw: number };
    /** 서버가 패스별 비용을 합산한 값 (이전 기록에는 없음) */
    totalCostKrw?: number;
    totalCostUsd?: number;
    totalCacheSavedKrw?: number;
  };
}

/** 코어 캐릭터 DB 항목 */
export interface CoreDataEntry {
  id: string;
  name: string;
  /** 영문 이름 (보조 표기, 서버가 공개 조건을 판정해 보낸 경우에만) */
  englishName?: string;
  /** 화면에 보일 이름 (한국어가 아닌 게임 언어일 때 서버가 보냄, name 은 식별자라 판정과 전송에 계속 쓴다) */
  displayName?: string;
  /** 한자 이름 (일본어 인물 도감에만 서버가 내려준다, 이름 옆 보조 표기) */
  kanjiName?: string;
  /** 나이 비고 (예: 14세에 사망 처리됨, 서버가 보낸 경우에만) */
  ageNote?: string;
  title: string;
  age: string;
  gender: string;
  tier: string;
  origin: string;
  job: string;
  relation: string;
  callSign?: string; // 호칭 (별도 분리)
  appearance: string;
  gear: string;
  personality: string;
  background: string;
  locked?: boolean; // 히든 캐릭터의 상세가 아직 잠긴 동안 서버가 설정
  hiddenChar?: boolean; // 히든 캐릭터 여부 (해금 단계 무관)
}

/** 세이브 슬롯에 저장되는 게임 스냅샷 */
export interface SaveData {
  gameId: string;
  profile: PlayerProfile;
  messages: Message[];
  status: GameStatus;
  timestamp: number;
  liveCoreData: CoreDataEntry[];
  tierOverrides?: Record<string, string>;
  seenMilestones?: string[];
  isEasterEggActive?: boolean;
  isRowanEasterEggActive?: boolean;
  pass2FailedData?: { message: string; narrativeText: string; thinkingText: string; } | null;
}

/** 추가 NPC 정의 */
export interface ExtraNPC {
  id: string;
  name: string;
  age: string;
  gender: string;
  tier: string;
  job: string;
  appearance: string;
  cyberware: string;
  background: string;
  hiddenBackground?: string;
  imageUrl?: string;
}

/** 게임 모드 */
export enum GameMode {
  NEON_NERVE = 'Neon & Nerve',
  CRITICAL_BREACH = 'Critical Breach'
}

