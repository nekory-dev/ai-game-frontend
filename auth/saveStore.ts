import { api } from '../api/client';

/**
 * 세이브 슬롯용 localStorage 호출 대체 저장소.
 * 읽기는 동기 (메모리에서 응답, 로그인 후 서버에서 채움).
 * 쓰기는 메모리에 즉시 반영하고 서버에는 키별 순서대로 저장.
 */
const STORAGE_PREFIX = 'aigame_save_slot_';
const AUTOSAVE_KEY = 'aigame_autosave_temp';

/** [1] 저장 키 -> 슬롯 번호 변환 (자동 저장은 -1, 해당 없으면 null) */
const slotOf = (key: string): number | null => {
  if (key === AUTOSAVE_KEY) return -1;
  if (key.startsWith(STORAGE_PREFIX)) {
    const n = Number(key.slice(STORAGE_PREFIX.length));
    if (Number.isInteger(n)) return n;
  }
  return null;
};

// 메모리 캐시 (키 -> 직렬화된 세이브)
const mem = new Map<string, string>();
// 키별 서버 저장 직렬화 큐
const queues = new Map<string, Promise<unknown>>();

/**
 * [2] 서버 저장 작업을 키별 큐에 순서대로 연결
 *
 * 앞선 작업 실패와 무관하게 이어서 실행. 실패 시 1회 재시도, 최종 실패는 로그만 남김.
 */
const persist = (key: string, op: () => Promise<unknown>) => {
  const run = (queues.get(key) ?? Promise.resolve())
    .catch(() => {})
    .then(() => op().catch(() => op())) // one retry
    .catch((e) => console.error('Save sync failed', key, e));
  queues.set(key, run);
  return run;
};

/** localStorage 와 같은 형태의 세이브 저장소 */
export const saveStore = {
  get length() { return mem.size; },
  key(i: number): string | null { return Array.from(mem.keys())[i] ?? null; },
  getItem(key: string): string | null { return mem.get(key) ?? null; },
  /** [3] 저장: 슬롯 키만 허용, 메모리 반영 후 서버 PUT */
  setItem(key: string, value: string): void {
    const slot = slotOf(key);
    if (slot === null) return;
    mem.set(key, value);
    persist(key, () => api('PUT', `/api/saves/${slot}`, { data: value }));
  },
  /** [4] 삭제: 슬롯 키만 허용, 메모리 반영 후 서버 DELETE */
  removeItem(key: string): void {
    const slot = slotOf(key);
    if (slot === null) return;
    mem.delete(key);
    persist(key, () => api('DELETE', `/api/saves/${slot}`));
  },
  /** [5] 로그인 후 서버 저장 데이터로 메모리 재구성 */
  async hydrate(): Promise<void> {
    mem.clear();
    const { saves } = await api<{ saves: { slot: number; data: string }[] }>('GET', '/api/saves');
    for (const s of saves) mem.set(s.slot === -1 ? AUTOSAVE_KEY : `${STORAGE_PREFIX}${s.slot}`, s.data);
  },
  /** [6] 대기 중인 서버 저장 작업 전부 완료까지 대기 */
  async flush(): Promise<void> { await Promise.all(Array.from(queues.values())); },
  clear(): void { mem.clear(); queues.clear(); },
};
