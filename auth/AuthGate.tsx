import { clearTextLayers } from '../ui/textStore';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, AUTH_EXPIRED_EVENT, INVITE_REQUIRED_EVENT } from '../api/client';
import { saveStore } from './saveStore';
import { importLegacyBrowserData } from './legacyMigration';
import { AuthContext } from './AuthContext';
import AuthScreen from './AuthScreen';
import InviteScreen from './InviteScreen';
import { useAccountLanguageSync } from './useAccountLanguageSync';

/** 인증 단계: 확인 중 / 비로그인 / 초대 코드 입력 필요 / 준비 완료 */
/** 화면에 보이는 사용자 정보 (이메일은 코드 요청 안내에만 쓰고 게임 화면에는 닉네임#번호를 보여준다) */
interface Who { email: string; nickname: string; tag: string }

type Phase = { name: 'checking' } | { name: 'anonymous' } | { name: 'invite'; who: Who } | { name: 'ready'; who: Who };

/** [0] 서버 응답의 사용자 정보를 화면용으로 변환 (닉네임이 없으면 기본값) */
const whoOf = (u: { email: string; nickname?: string; tag?: string }): Who => ({ email: u.email, nickname: u.nickname ?? 'NOMAD', tag: u.tag ?? '0000' });

/**
 * [1] 로그인 게이트 컴포넌트
 *
 * 로그인 + 저장 데이터 로드가 끝난 사용자에게만 children 렌더링. 초대 코드를 입력하지 않은 계정은 코드 입력 화면에서 멈춘다.
 */
const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [phase, setPhase] = useState<Phase>({ name: 'checking' });
  useAccountLanguageSync(phase.name === 'ready');

  /** [2] 입장 처리: 저장 데이터 로드, 레거시 데이터 이전 후 ready 전환 */
  const enter = useCallback(async (who: Who) => {
    await saveStore.hydrate();
    await importLegacyBrowserData();
    setPhase({ name: 'ready', who });
  }, []);

  /** [3] 로그아웃: 대기 중인 저장 반영 후 서버 로그아웃, 로컬 저장소 비움 */
  const logout = useCallback(async () => {
    await saveStore.flush();
    await api('POST', '/api/auth/logout').catch(() => {});
    saveStore.clear();
    clearTextLayers();
    setPhase({ name: 'anonymous' });
  }, []);

  /** [4] 코드 입력 화면에서 로그아웃 (저장 데이터를 아직 불러오지 않았으므로 저장 반영 없이 세션만 종료) */
  const leaveInvite = useCallback(async () => {
    await api('POST', '/api/auth/logout').catch(() => {});
    clearTextLayers();
    setPhase({ name: 'anonymous' });
  }, []);

  // 마운트 시 기존 세션 확인 (쿠키 유효하면 바로 입장, 코드가 필요하면 코드 입력 화면)
  useEffect(() => {
    api('GET', '/api/auth/me')
      .then(({ user, needsInvite }) => (needsInvite ? setPhase({ name: 'invite', who: whoOf(user) }) : enter(whoOf(user))))
      .catch(() => setPhase({ name: 'anonymous' }));
  }, [enter]);

  // 이용 중에 서버가 코드 입력을 요구하면(설정이 켜진 경우 등) 코드 입력 화면으로 전환
  useEffect(() => {
    const onInvite = () => setPhase((p) => (p.name === 'ready' ? { name: 'invite', who: p.who } : p));
    window.addEventListener(INVITE_REQUIRED_EVENT, onInvite);
    return () => window.removeEventListener(INVITE_REQUIRED_EVENT, onInvite);
  }, []);

  // 세션 만료 이벤트 수신 시 로그인 화면으로 복귀
  useEffect(() => {
    const onExpired = () => { saveStore.clear(); setPhase({ name: 'anonymous' }); };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  /** [5] 프로필 저장 후 표시 이름 갱신 */
  const setDisplay = useCallback((nickname: string, tag: string) => {
    setPhase((p) => (p.name === 'ready' ? { name: 'ready', who: { ...p.who, nickname, tag } } : p));
  }, []);

  const value = useMemo(() => (phase.name === 'ready' ? { email: phase.who.email, nickname: phase.who.nickname, tag: phase.who.tag, setDisplay, logout } : null), [phase, logout, setDisplay]);

  if (phase.name === 'checking') return <div className="h-full w-full bg-black" />;
  if (phase.name === 'anonymous') return <AuthScreen onAuthenticated={(u) => (u.needsInvite ? setPhase({ name: 'invite', who: whoOf(u) }) : enter(whoOf(u)))} />;
  if (phase.name === 'invite') return <InviteScreen email={phase.who.email} onRedeemed={() => enter(phase.who)} onLogout={leaveInvite} />;
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthGate;
