import { api } from "../api/client";

/** 게임 진행은 서버 소유 (api/gameApi.ts). 이 파일은 시스템 모달의 개발자 도구 조회(캐시, 벡터)만 담당 */
const apiCall = (endpoint: string, body: unknown) => api('POST', endpoint, body);

/** [1] 캐시 목록 조회 (응답에 없으면 빈 배열) */
export async function fetchCaches(): Promise<any[]> {
  const data = await apiCall('/api/gemini/caches', {});
  return data.caches || [];
}

/** [2] 벡터 저장소 통계 조회 (vectorStore 지연 로드) */
export async function fetchVectorStats(gameId?: string) {
  const { getVectorStoreStats } = await import('../utils/vectorStore');
  return await getVectorStoreStats(gameId);
}

/** [3] 전체 벡터 기록 조회 (vectorStore 지연 로드) */
export async function fetchAllVectors(gameId?: string) {
  const { getAllVectorRecords } = await import('../utils/vectorStore');
  return await getAllVectorRecords(gameId);
}

/** [4] 벡터 기록 단건 삭제 (vectorStore 지연 로드) */
export async function removeVector(gameId: string, id: string) {
  const { deleteVectorRecord } = await import('../utils/vectorStore');
  return await deleteVectorRecord(gameId, id);
}
