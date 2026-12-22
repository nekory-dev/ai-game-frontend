import { get, keys } from 'idb-keyval';
import { api } from '../api/client';
import { saveStore } from './saveStore';

// 이전 완료 표시용 localStorage 키
const FLAG = 'aigame_legacy_imported';
const LEGACY_PREFIXES = ['aigame_save_slot_', 'aigame_autosave_temp'];

/**
 * [1] 구 브라우저 단독 버전 데이터의 계정 이전 (1회, 실패해도 진행)
 *
 * localStorage 세이브 슬롯 + IndexedDB 벡터 기억 대상. 로컬 데이터는 삭제하지 않는다.
 * 계정에 저장 데이터가 이미 있거나 완료 플래그가 있으면 건너뜀.
 */
export async function importLegacyBrowserData(): Promise<void> {
  try {
    if (localStorage.getItem(FLAG) || saveStore.length > 0) return;

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      const raw = key && LEGACY_PREFIXES.some((p) => key.startsWith(p)) ? localStorage.getItem(key) : null;
      if (key && raw) saveStore.setItem(key, raw);
    }

    for (const key of await keys()) {
      if (typeof key !== 'string' || !key.startsWith('vec_')) continue;
      const rec: any = await get(key);
      if (!rec?.embedding || !rec.id || !rec.gameId || String(rec.gameId).startsWith('temp_')) continue;
      const scale = rec.embedding instanceof Int8Array ? rec.scale ?? 1 : 1;
      await api('POST', '/api/vectors', {
        id: rec.id, gameId: rec.gameId, role: rec.role, content: rec.content, timestamp: rec.timestamp,
        embedding: Array.from(rec.embedding as ArrayLike<number>, (v) => v * scale),
      }).catch(() => {});
    }

    await saveStore.flush();
    localStorage.setItem(FLAG, '1');
  } catch (e) {
    console.error('Legacy import skipped', e);
  }
}
