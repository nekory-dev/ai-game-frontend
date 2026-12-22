import { api } from './client';

/** 계정 프로필과 약관 API. 값의 검증과 저장은 모두 서버가 하고 화면은 입력과 표시만 한다. */

export interface Profile { nickname: string; tag: string; birthDate: string | null; language: string | null }
/** 언어 선택 항목: 코드와 그 언어 자신의 이름 (서버가 내려줌) */
export interface LanguageOption { code: string; name: string }
export interface Terms { version: string; title: string; body: string; required: boolean }

/** 서버가 이스터에그 연도(2099, 2100)로 거절할 때의 오류 코드 */
export const BIRTH_EASTER_EGG = 'BIRTH_EASTER_EGG';

export const profileApi = {
  get: () => api<Profile>('GET', '/api/auth/profile'),
  save: (nickname: string, birthDate: string | null) => api<Profile>('PUT', '/api/auth/profile', { nickname, birthDate }),
  languages: () => api<LanguageOption[]>('GET', '/api/ui/languages'),
  saveLanguage: (language: string) => api<Profile>('PUT', '/api/auth/profile/language', { language }),
  terms: () => api<Terms>('GET', '/api/legal/terms'),
};
