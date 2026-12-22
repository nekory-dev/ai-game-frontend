import { useSyncExternalStore } from 'react';

/**
 * 화면 글자 저장소. 화면 코드에는 글자가 없고, 서버(/api/ui/strings)가 키 기준으로 내려준 문구만 t(키) 로 표시한다.
 * 받은 문구는 브라우저에 보관(편의용)해 다음 접속에서 바로 그리고, 뒤에서 서버와 맞춘다. 서버도 보관본도 없으면 오류 상태가 된다.
 */

export type Strings = Record<string, string>;
export type TextStatus = 'loading' | 'ready' | 'error';

interface State {
  status: TextStatus;
  strings: Strings;
  version: string;
  /** 오류 상태일 때 화면에 보여줄 코드 (HTTP 상태 또는 NET) */
  errorCode: string;
  /** 지금 문구가 속한 언어 (서버가 확정한 값, 아직 모르면 빈 문자열) */
  lang: string;
}

interface Cached { lang: string; version: string; strings: Strings }

const CACHE_KEY = 'cp-ui-text';
const LANG_KEY = 'cp-lang';
const PLACEHOLDER = /\{([a-zA-Z][a-zA-Z0-9]*)\}/g;

/**
 * 조건부 문구 층: 진행 응답(progress, 계정 단위)과 게임 화면 응답(session, 게임 단위)이 실어 보낸 문구.
 * 조건을 만족한 사용자에게만 서버가 내려주므로 공개 번들(strings) 에는 없다. 화면 갱신 직전에 서버 응답과 함께 교체한다.
 */
const layers: { progress: Strings; session: Strings } = { progress: {}, session: {} };

/** 조건부 문구 키 접두어: 서버가 내려주지 않으면 키 대신 빈 문자열을 표시 (해금 전에 키 이름이 노출되지 않게) */
const CONDITIONAL_KEY = /^(secret|dev)\./;

/** [0] 조건부 문구 층 교체 (없으면 비움). 서버 응답을 화면 상태에 반영하기 전에 호출 */
export function setTextLayer(layer: 'progress' | 'session', texts?: Strings): void {
  layers[layer] = texts ?? {};
}

/** [0-1] 조건부 문구 전부 비움 (로그아웃할 때 이전 계정의 문구가 남지 않게) */
export function clearTextLayers(): void {
  layers.progress = {};
  layers.session = {};
}

let state: State = { status: 'loading', strings: {}, version: '', errorCode: '', lang: '' };
const listeners = new Set<() => void>();

const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};

/** [1] 사용할 언어 코드: 사용자가 고른 값, 없으면 브라우저 언어 (서버가 지원 언어로 정리한다) */
export const currentLang = (): string => {
  let chosen: string | null = null;
  try { chosen = localStorage.getItem(LANG_KEY); } catch { /* 저장소를 못 읽어도 동작 */ }
  return (chosen || navigator.language || '').split('-')[0];
};

/** [1-1] 이용자가 직접 고른 언어 (없으면 null) */
const chosenLang = (): string | null => {
  try { return localStorage.getItem(LANG_KEY); } catch { return null; }
};

/**
 * [1-2] 지원 언어 코드 중 지금 쓸 언어 (고른 언어나 브라우저 언어가 목록에 있으면 그것, 없으면 첫 번째 = 기본 언어)
 *
 * @param codes 서버가 알려준 지원 언어 코드 (기본 언어가 첫 번째)
 */
export const resolveLang = (codes: string[]): string => {
  const wanted = currentLang();
  return codes.includes(wanted) ? wanted : codes[0] ?? wanted;
};

/** [1-3] 언어 선택 저장 (화면 문구와 게임 화면 문구가 모두 바뀌므로 호출한 쪽이 새로고침해야 한다) */
export const setLang = (code: string): void => {
  try { localStorage.setItem(LANG_KEY, code); } catch { /* 저장소를 못 써도 이번 접속은 동작 */ }
};

const readCache = (): Cached | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed.version !== 'string' || !parsed.strings || typeof parsed.strings !== 'object') return null;
    const chosen = chosenLang();
    if (chosen && parsed.lang !== chosen) return null;   // 고른 언어와 다른 보관본은 쓰지 않는다 (이전 언어가 잠깐 보이는 것 방지)
    return parsed;
  } catch { return null; }
};

const writeCache = (c: Cached) => {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch { /* 저장 실패는 무시 */ }
};

/**
 * [1-4] 문서 언어 표시 갱신 (브라우저가 한자 글꼴과 줄바꿈, 맞춤법 규칙을 고르는 기준)
 *
 * 한국어 고정으로 두면 일본어의 한자가 한국식 글자꼴로 그려지므로 문구 언어를 따라간다.
 */
const applyDocumentLang = (lang: string): void => {
  if (lang && typeof document !== 'undefined') document.documentElement.lang = lang;
};

/**
 * [2] 문구 불러오기
 *
 * 보관본이 있으면 먼저 그것으로 준비 상태가 되고, 서버에서 받은 값이 다르면 교체한다 (서버가 안 돼도 보관본으로 계속 동작).
 * 보관본이 없는데 서버도 안 되면 오류 상태와 코드를 남긴다.
 */
/** 서버와 맞추기에 실패했을 때 다시 시도하는 간격(ms). 서버가 아직 켜지는 중이면 보관본의 옛 문구가 계속 보이므로 몇 번 더 시도한다 */
const RETRY_DELAYS = [2000, 6000, 15000];
let retryCount = 0;

export async function loadTexts(): Promise<void> {
  const cached = readCache();
  if (cached && state.status !== 'ready') { set({ status: 'ready', strings: cached.strings, version: cached.version, errorCode: '', lang: cached.lang ?? '' }); applyDocumentLang(cached.lang ?? ''); }
  else if (!cached) set({ status: 'loading', errorCode: '' });
  try {
    const res = await fetch(`/api/ui/strings?lang=${encodeURIComponent(currentLang())}`, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(String(res.status));
    const body = await res.json();
    if (!body || typeof body.version !== 'string' || typeof body.strings !== 'object') throw new Error('BAD');
    if (body.version !== state.version || state.status !== 'ready') {
      writeCache({ lang: body.lang, version: body.version, strings: body.strings });
      set({ status: 'ready', strings: body.strings, version: body.version, errorCode: '', lang: body.lang ?? state.lang });
      applyDocumentLang(body.lang ?? state.lang);
    }
    retryCount = 0;
  } catch (e) {
    if (retryCount < RETRY_DELAYS.length) setTimeout(() => { loadTexts(); }, RETRY_DELAYS[retryCount++]);
    if (state.status !== 'ready') {
      const code = e instanceof Error && /^\d{3}$/.test(e.message) ? e.message : e instanceof Error && e.message === 'BAD' ? 'BAD' : 'NET';
      set({ status: 'error', errorCode: code });
    }
  }
}

/**
 * [3] 키에 해당하는 문구 (자리표시자 {이름} 를 값으로 바꿈)
 *
 * 문구가 없으면 키를 그대로 돌려준다 (개발 중 빠진 키를 알아보는 용도). 조건부 키(secret., dev.)는 빈 문자열.
 */
export function t(key: string, params?: Record<string, string | number>): string {
  const raw = state.strings[key] ?? layers.session[key] ?? layers.progress[key];
  if (raw === undefined) return CONDITIONAL_KEY.test(key) ? '' : key;
  return params ? raw.replace(PLACEHOLDER, (m, name) => (name in params ? String(params[name]) : m)) : raw;
}

/**
 * [3-0] 날짜와 숫자 표기용 로케일 (서버가 확정한 문구 언어 기준, 아직 모르면 선택한 언어)
 *
 * 한국어는 ko-KR, 그 외는 언어 코드 그대로 (영어는 en 이면 브라우저가 en-US 로 정리).
 */
export const uiLocale = (): string => {
  const lang = state.lang || currentLang();
  return lang === 'ko' ? 'ko-KR' : lang === 'en' ? 'en-US' : lang || 'ko-KR';
};

/** [3-1] 공개 번들에서 접두어 뒤가 번호인 키를 번호순으로 모아 반환 (예: mascot.kestrel.msg.1, .2, ...) */
export function numberedTexts(prefix: string): string[] {
  return Object.keys(state.strings)
    .filter((k) => k.startsWith(prefix))
    .sort((a, b) => Number(a.slice(prefix.length)) - Number(b.slice(prefix.length)))
    .map((k) => state.strings[k]);
}

/**
 * [3-2] 접두어 뒤가 번호인 키를 번호와 함께 번호순으로 반환 (번호로 짝이 되는 다른 문구를 찾을 때 사용)
 *
 * @returns [번호, 문구] 목록
 */
export function numberedEntries(prefix: string): [number, string][] {
  return Object.keys(state.strings)
    .filter((k) => k.startsWith(prefix) && /^\d+$/.test(k.slice(prefix.length)))
    .map((k): [number, string] => [Number(k.slice(prefix.length)), state.strings[k]])
    .sort((a, b) => a[0] - b[0]);
}

/**
 * [3-3] 있을 때만 쓰는 문구 조회 (없으면 빈 문자열, 키 이름이 화면에 나오지 않음)
 */
export function optionalText(key: string): string {
  return state.strings[key] ?? '';
}

/** [4] 문구 훅: 문구가 바뀌면 화면을 다시 그린다 */
export function useText() {
  const snapshot = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => state,
  );
  return { t, status: snapshot.status, errorCode: snapshot.errorCode };
}
