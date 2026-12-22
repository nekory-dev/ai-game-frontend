import { createContext, useContext } from 'react';

/** 로그인한 사용자 정보와 동작. 화면에는 이메일 대신 닉네임#식별 번호를 보여준다. */
export interface AuthContextValue {
  email: string;
  nickname: string;
  tag: string;
  /** 프로필을 저장한 뒤 표시 이름을 갱신 */
  setDisplay: (nickname: string, tag: string) => void;
  logout: () => Promise<void>;
}

/** 로그인 상태 컨텍스트. AuthGate 밖에서는 null */
export const AuthContext = createContext<AuthContextValue | null>(null);
/** [1] 현재 로그인 컨텍스트 조회 */
export const useAuth = () => useContext(AuthContext);
