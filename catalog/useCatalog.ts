import { useEffect, useSyncExternalStore } from 'react';
import { PlayerProfile } from '../types';
import { gameApi, Catalog } from '../api/gameApi';

/**
 * 게임 정적 데이터(선택 캐릭터, 공개 로어, 모델명)는 서버 소유. 브라우저에는 한 벌만 보관.
 * 계정별로 내용이 달라지므로(히든 캐릭터 프리셋이 단계별 공개) 필요한 화면이 열릴 때마다 다시 로드.
 * 서버 응답 전 기본값 (ready: false)
 */
export const EMPTY_CATALOG: Catalog = {
  ready: false,
  models: { narrative: '', status: '' },
  presets: [],
  cast: [],
  lore: { worldInfo: { title: '', content: '' }, characters: [] },
  orphanage: { title: '', content: '' },
};

// 모듈 단위 단일 캐시와 구독자 목록 (useSyncExternalStore 용)
let current: Catalog = EMPTY_CATALOG;
const listeners = new Set<() => void>();

/** [1] 카탈로그 교체 후 구독자 전체 통지 */
const publish = (next: Catalog) => {
  current = next;
  listeners.forEach(l => l());
};

/** [2] 서버에서 카탈로그 재로드 (실패 시 기존 값 유지) */
export const reloadCatalog = async (): Promise<void> => {
  try {
    publish({ ...(await gameApi.catalog()), ready: true });
  } catch { /* 비로그인/오프라인: 화면은 기존 값 유지 */ }
};

/**
 * [3] 카탈로그 구독 훅
 *
 * @param reload true 면 마운트 시 서버에서 다시 로드
 */
export const useCatalog = (reload = true): Catalog => {
  useEffect(() => { if (reload) void reloadCatalog(); }, [reload]);
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => current,
  );
};

/** [4] 이름 기준 프리셋 여부 판별 (플레이어가 고를 수 있는 캐릭터인지) */
export const isPresetName = (catalog: Catalog, profile: Pick<PlayerProfile, 'name'>) =>
  catalog.presets.some(p => p.name === profile.name);
