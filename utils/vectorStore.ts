import { api } from '../api/client';

/**
 * 계정별 벡터 기억 (RAG). 구 IndexedDB 버전과 같은 공개 API 유지.
 * 저장과 검색은 백엔드에서 수행 (양자화, 코사인 점수 계산도 백엔드 몫).
 */
export interface VectorRecord {
  id: string;
  gameId: string;
  content: string;
  role: 'user' | 'model' | 'turn';
  embedding: number[] | Int8Array;
  scale?: number;
  timestamp: number;
}

/** [1] gameId 쿼리스트링 생성 (없으면 빈 문자열) */
const q = (gameId?: string) => (gameId ? `?gameId=${encodeURIComponent(gameId)}` : '');

/** [2] 벡터 기록 저장 (임베딩은 일반 배열로 변환해 전송) */
export async function saveVectorRecord(record: VectorRecord) {
  await api('POST', '/api/vectors', {
    id: record.id, gameId: record.gameId, role: record.role, content: record.content,
    embedding: Array.from(record.embedding), timestamp: record.timestamp,
  });
}

/**
 * [3] 유사 기억 검색
 *
 * @param queryEmbedding 질의 임베딩
 * @param gameId 대상 게임
 * @param limit 최대 반환 개수
 * @param threshold 최소 유사도
 * @param margin 서버 검색 여유값 (선택)
 */
export async function findRelevantMemories(queryEmbedding: number[], gameId: string, limit: number = 3, threshold: number = 0.7, margin?: number): Promise<VectorRecord[]> {
  const { records } = await api('POST', '/api/vectors/search', { embedding: queryEmbedding, gameId, limit, threshold, margin });
  return records;
}

/** [4] 벡터 기록 삭제 (gameId 지정 시 해당 게임만, 생략 시 계정 전체) */
export async function clearVectorStore(gameId?: string) {
  await api('DELETE', `/api/vectors${q(gameId)}`);
}

/** [5] 벡터 저장소 통계 조회 */
export async function getVectorStoreStats(gameId?: string) {
  return api('GET', `/api/vectors/stats${q(gameId)}`);
}

/** [6] 벡터 기록 목록 조회 */
export async function getAllVectorRecords(gameId?: string): Promise<VectorRecord[]> {
  const { records } = await api('GET', `/api/vectors${q(gameId)}`);
  return records;
}

/** [7] 벡터 기록 단건 삭제 */
export async function deleteVectorRecord(gameId: string, id: string) {
  await api('DELETE', `/api/vectors/${encodeURIComponent(gameId)}/${encodeURIComponent(id)}`);
}

/** [8] 벡터 기록의 gameId 일괄 변경 */
export async function renameGameIdVectors(oldGameId: string, newGameId: string) {
  await api('POST', '/api/vectors/rename', { oldGameId, newGameId });
}

/** [9] 이전 API 호환용 no-op. 백엔드가 항상 양자화 저장하므로 이전할 것 없음 (항상 0 반환) */
export async function migrateToQuantized() {
  return 0;
}

/** [10] 임시 게임 벡터 정리 (현재 임시 id 는 제외) */
export async function purgeTemporaryVectors(currentTempId?: string) {
  await api('POST', '/api/vectors/purge-temp', { currentTempId });
}
